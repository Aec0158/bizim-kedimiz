using System;
using System.Collections.Generic;
using BizimKedimiz.Editing;
using UnityEngine;

namespace BizimKedimiz.Data
{
    public static class HouseServices
    {
        private static LayoutRegistration layout;
        public static ILayoutStore Layout => layout ??= new LayoutRegistration();
        public static HouseSession Session { get; internal set; }
        public static CareService Care { get; internal set; }
        public static PantryStore Pantry { get; internal set; }
        public static CatProfileStore Cats => RemoteCats ?? PantryAccess.LocalCats;
        internal static CatProfileStore RemoteCats { get; set; }
        public static AlbumService Album { get; internal set; }
        public static event Action Changed;

        internal static void SetLayout(ILayoutStore remote)
        {
            _ = Layout;
            layout.Bind(remote);
        }

        internal static void Notify() => Changed?.Invoke();

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        private static void Reset()
        {
            layout = null;
            Session = null;
            Care = null;
            Pantry = null;
            Album = null;
            RemoteCats = null;
            Changed = null;
        }

        // Editors may bind before Firebase resolves membership. Keep the public store identity stable.
        private sealed class LayoutRegistration : ILayoutStore, ILayoutStoreFeedback, IStockLayoutStore, ILayoutBatchStore
        {
            private readonly ILayoutStore guest = new LocalLayoutStore();
            private ILayoutStore active;
            private IReadOnlyList<PlacedItem> defaults = Array.Empty<PlacedItem>();
            public event Action<IReadOnlyList<PlacedItem>> Changed;
            public event Action<string> Failed;
            public float RotationStep(string room) =>
                (active as ILayoutStoreFeedback)?.RotationStep(room) ?? 45f;
            public IReadOnlyList<PlacedItem> Current => active.Current;

            public LayoutRegistration()
            {
                active = guest;
                active.Changed += Forward;
            }

            public void Bind(ILayoutStore remote)
            {
                var next = remote ?? guest;
                if (active == next) return;
                active.Changed -= Forward;
                if (active is ILayoutStoreFeedback previous) previous.Failed -= ForwardFailure;
                active = next;
                if (active is IStockLayoutStore seedable) seedable.SeedStock(defaults);
                if (active is ILayoutStoreFeedback feedback) feedback.Failed += ForwardFailure;
                active.Changed += Forward;
                Forward(Current);
            }

            public void SeedStock(IReadOnlyList<PlacedItem> items)
            {
                defaults = items;
                if (active is IStockLayoutStore seedable) seedable.SeedStock(items);
            }

            private void Forward(IReadOnlyList<PlacedItem> items) => Changed?.Invoke(items);
            private void ForwardFailure(string message) => Failed?.Invoke(message);
            public void Apply(IReadOnlyDictionary<string, PlacedItem> changes)
            {
                if (active is ILayoutBatchStore batch) batch.Apply(changes);
                else foreach (var (id, item) in changes)
                {
                    if (item == null) active.Remove(id);
                    else active.Upsert(item);
                }
            }

            public void Upsert(PlacedItem item) => active.Upsert(item);
            public void Remove(string id) => active.Remove(id);
        }
    }
}
