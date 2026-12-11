using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEngine;

namespace BizimKedimiz.Editing
{
    /// <summary>Cihazda tek bir JSON dosyasında tutulan yerel eşya düzeni.</summary>
    public sealed class LocalLayoutStore : ILayoutStore, IStockLayoutStore
    {
        [Serializable] private sealed class FileData { public List<PlacedItem> items = new(); public bool stockSeeded, fixturesSeeded, mountedFixturesSeeded; }

        private readonly string path;
        private bool stockSeeded, fixturesSeeded, mountedFixturesSeeded;
        private readonly List<PlacedItem> items = new();

        public event Action<IReadOnlyList<PlacedItem>> Changed;
        public IReadOnlyList<PlacedItem> Current => items;

        public static string DefaultPath => Path.Combine(Application.persistentDataPath, "layout.json");

        public LocalLayoutStore(string path = null)
        {
            this.path = path ?? DefaultPath;
            Load();
        }

        private void Load()
        {
            items.Clear();
            try
            {
                if (File.Exists(path))
                {
                    var data = JsonUtility.FromJson<FileData>(File.ReadAllText(path));
                    stockSeeded = data?.stockSeeded ?? false;
                    fixturesSeeded = data?.fixturesSeeded ?? false;
                    mountedFixturesSeeded = data?.mountedFixturesSeeded ?? false;
                    if (data?.items != null) items.AddRange(data.items);
                }
            }
            catch (Exception error)
            {
                Debug.LogWarning($"Eşya düzeni okunamadı ({path}): {error.Message}");
            }
        }

        public void SeedStock(IReadOnlyList<PlacedItem> defaults)
        {
            if (defaults.Count == 0 || (fixturesSeeded && mountedFixturesSeeded)) return;
            if (!fixturesSeeded)
            {
                if (stockSeeded)
                {
                    var fixtures = StockCatalog.FixtureDefaults().Select(item => item.id).ToHashSet();
                    defaults = defaults.Where(item => fixtures.Contains(item.id)).ToArray();
                }
                fixturesSeeded = true;
                stockSeeded = true;
                items.AddRange(defaults.Where(item => items.All(old => old.id != item.id)).Select(Clone));
            }
            if (!mountedFixturesSeeded)
            {
                StockCatalog.UpgradePlacements(items);
                mountedFixturesSeeded = true;
            }
            Save();
        }

        public void Upsert(PlacedItem item)
        {
            if (item == null || string.IsNullOrEmpty(item.id))
                return;
            var copy = Clone(item);
            var index = items.FindIndex(i => i.id == item.id);
            if (index >= 0)
                items[index] = copy;
            else
                items.Add(copy);
            Save();
        }

        public void Remove(string id)
        {
            if (items.RemoveAll(i => i.id == id) > 0)
                Save();
        }

        private void Save()
        {
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                var temporary = path + ".tmp";
                File.WriteAllText(temporary, JsonUtility.ToJson(new FileData { stockSeeded = stockSeeded, fixturesSeeded = fixturesSeeded, mountedFixturesSeeded = mountedFixturesSeeded, items = items.Select(Clone).ToList() }));
                if (File.Exists(path)) File.Replace(temporary, path, null);
                else File.Move(temporary, path);
            }
            catch (Exception error)
            {
                Debug.LogWarning($"Eşya düzeni kaydedilemedi ({path}): {error.Message}");
            }
            Changed?.Invoke(items);
        }

        public static PlacedItem Clone(PlacedItem i) => new()
        {
            id = i.id, product = i.product, room = i.room, x = i.x, z = i.z, rotY = i.rotY, wall = i.wall, color = i.color,
            art = i.art
        };
    }
}
