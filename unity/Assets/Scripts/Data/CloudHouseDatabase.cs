using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace BizimKedimiz.Data
{
    /// <summary>
    /// Ortak ev: eski uygulamanın oda şemasını (pet, pantry, careLog, shop, gameScores, profiles, memories…)
    /// Unity projesinde <c>worlds/{kod}/home</c> altında tutar. Servisler "rooms/{kod}/…" yollarıyla çalışmaya
    /// devam eder; izleyiciler REST üzerinden birkaç saniyede bir yenilenir ve yazmadan hemen sonra tazelenir.
    /// </summary>
    internal sealed class CloudHouseDatabase : IHouseDatabase, IDisposable
    {
        private const int PollMs = 3000;
        private readonly UnityWorld world;
        private readonly string room;
        private readonly List<Watcher> watchers = new();
        private bool disposed, polling, pending;

        private sealed class Watcher
        {
            public string Path;
            public Action<JToken> Changed;
            public Action<string> Failed;
            public JToken Last;
            public bool Seen;
        }

        public CloudHouseDatabase(UnityWorld world, string room)
        {
            this.world = world;
            this.room = room;
            _ = Loop();
        }

        public string RoomId => room;

        private string Map(string path)
        {
            var prefix = "rooms/" + room;
            if (path == prefix) return $"worlds/{room}/home";
            if (path.StartsWith(prefix + "/", StringComparison.Ordinal))
                return $"worlds/{room}/home" + path.Substring(prefix.Length);
            throw new ArgumentException("Bu odaya ait olmayan yol: " + path);
        }

        public async Task<JToken> Read(string path) => await world.ReadPath(Map(path));

        public async Task Update(string path, Dictionary<string, object> values)
        {
            var patch = new JObject();
            foreach (var (key, value) in values)
                patch[key] = value == null ? JValue.CreateNull() : value as JToken ?? JToken.FromObject(value);
            await world.PatchPath(Map(path), patch);
            // Refresh watchers without waiting: a watcher reacting with its own write must not hold up this one.
            _ = Poll();
        }

        public IDisposable Watch(string path, Action<JToken> changed, Action<string> failed)
        {
            var watcher = new Watcher { Path = path, Changed = changed, Failed = failed };
            watchers.Add(watcher);
            _ = Poll();
            return new Handle(() => watchers.Remove(watcher));
        }

        private async Task Loop()
        {
            while (!disposed)
            {
                await Task.Delay(PollMs);
                if (!disposed && Application.isFocused) await Poll();
            }
        }

        private async Task Poll()
        {
            if (polling) { pending = true; return; }
            polling = true;
            try
            {
                var rounds = 0;
                do
                {
                    pending = false;
                    foreach (var group in watchers.ToArray().GroupBy(w => w.Path))
                    {
                        if (disposed) return;
                        JToken value;
                        try { value = await Read(group.Key); }
                        catch (OperationCanceledException) { return; }
                        catch (Exception error)
                        {
                            foreach (var w in group) w.Failed?.Invoke(error.Message);
                            continue;
                        }
                        foreach (var w in group)
                        {
                            if (!watchers.Contains(w) || w.Seen && JToken.DeepEquals(w.Last, value)) continue;
                            w.Seen = true;
                            w.Last = value?.DeepClone();
                            w.Changed?.Invoke(value?.DeepClone());
                        }
                    }
                } while (pending && !disposed && ++rounds < 3);
            }
            finally { polling = false; }
        }

        public void Dispose()
        {
            disposed = true;
            watchers.Clear();
        }

        private sealed class Handle : IDisposable
        {
            private Action dispose;
            public Handle(Action dispose) => this.dispose = dispose;
            public void Dispose() { dispose?.Invoke(); dispose = null; }
        }
    }
}
