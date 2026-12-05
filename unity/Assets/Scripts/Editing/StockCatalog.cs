using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace BizimKedimiz.Editing
{
    public sealed class StockCatalog : ScriptableObject
    {
        [Serializable]
        public sealed class Entry
        {
            public ItemDef definition;
            public PlacedItem placement;
            public GameObject model;
            public bool introducedWithFixtures;
            public PlacedItem legacyPlacement;
            public string addIfDefault;
        }

        public Entry[] entries = Array.Empty<Entry>();

        public static StockCatalog Load() => Resources.Load<StockCatalog>("Editing/StockCatalog");
        public static bool IsProduct(string id) => id != null && id.StartsWith("stock_", StringComparison.Ordinal);
        public static PlacedItem[] FixtureDefaults() =>
            Load()?.entries.Where(entry => entry.introducedWithFixtures)
                .Select(entry => entry.placement).ToArray() ?? Array.Empty<PlacedItem>();

        public static bool SamePlacement(PlacedItem a, PlacedItem b) =>
            a != null && b != null && a.id == b.id && a.product == b.product && a.room == b.room &&
            (a.wall ?? "") == (b.wall ?? "") && Mathf.Abs(a.x - b.x) < .001f &&
            Mathf.Abs(a.z - b.z) < .001f && Mathf.Abs(Mathf.DeltaAngle(a.rotY, b.rotY)) < .01f;

        /// <summary>Replaces untouched presets and adds mirrors only over a default vanity.</summary>
        public static void UpgradePlacements(IList<PlacedItem> items)
        {
            var catalog = Load();
            if (catalog == null) return;
            var presets = catalog.entries.ToDictionary(entry => entry.placement.id);
            for (var i = 0; i < items.Count; i++)
            {
                var item = items[i];
                if (!presets.TryGetValue(item.id, out var entry) || !SamePlacement(item, entry.legacyPlacement))
                    continue;
                var replacement = LocalLayoutStore.Clone(entry.placement);
                replacement.color = item.color;
                items[i] = replacement;
            }
            foreach (var entry in catalog.entries)
            {
                if (string.IsNullOrEmpty(entry.addIfDefault) || !presets.TryGetValue(entry.addIfDefault, out var support) ||
                    items.Any(item => item.id == entry.placement.id) ||
                    !items.Any(item => SamePlacement(item, support.placement)))
                    continue;
                items.Add(LocalLayoutStore.Clone(entry.placement));
            }
        }

        public static PlacedItem[] Defaults() =>
            Load()?.entries.Select(entry => LocalLayoutStore.Clone(entry.placement)).ToArray() ?? Array.Empty<PlacedItem>();
    }
}
