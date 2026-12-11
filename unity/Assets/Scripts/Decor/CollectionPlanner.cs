using System.Collections.Generic;
using System.Linq;
using BizimKedimiz.Editing;

namespace BizimKedimiz.Decor
{
    /// <summary>
    /// Oda koleksiyonunu bir odaya uygular (homeExperience.js collectionLayout): kumaşlar ve bitkiler koleksiyon
    /// rengini, tablolar koleksiyonun eserini alır; eksik öneri eşyaları ayrıca listelenir. Saf mantık; yerleştirme
    /// düzenleme oturumunda yapılır.
    /// </summary>
    public static class CollectionPlanner
    {
        public static List<PlacedItem> Restyle(IEnumerable<PlacedItem> items, string room, RoomCollection collection, int roomIndex)
        {
            var art = collection.ArtFor?.Invoke(room, roomIndex);
            var result = new List<PlacedItem>();
            foreach (var source in items)
            {
                var item = LocalLayoutStore.Clone(source);
                if (item.room == room)
                {
                    var def = ItemCatalog.Get(item.product);
                    var baseId = def?.baseId ?? item.product;
                    if (DecorCatalog.FabricProducts.Contains(item.product) || DecorCatalog.FabricProducts.Contains(baseId))
                        item.color = collection.Fabric;
                    else if (DecorCatalog.PlantProducts.Contains(item.product) || DecorCatalog.PlantProducts.Contains(baseId))
                        item.color = collection.Plant;
                    else if (art != null && (item.product == "painting" || baseId == "painting"))
                        item.art = art;
                }
                result.Add(item);
            }
            return result;
        }

        /// <summary>Odada henüz olmayan öneri ürünleri (koleksiyon tablosu dahil).</summary>
        public static List<string> MissingExtras(IEnumerable<PlacedItem> items, string room, RoomCollection collection)
        {
            var present = new HashSet<string>(items.Where(i => i.room == room).Select(i => i.product));
            var missing = collection.Extras.Where(p => !present.Contains(p)).ToList();
            if (collection.ArtFor != null && !present.Contains("painting"))
                missing.Add("painting");
            return missing;
        }

        /// <summary>Öneri eşyası için şablon: kumaş rengi ve (tabloysa) eser.</summary>
        public static PlacedItem Template(string product, string room, RoomCollection collection, int roomIndex) => new()
        {
            color = DecorCatalog.FabricProducts.Contains(product) || product is "basket" ? collection.Fabric :
                DecorCatalog.PlantProducts.Contains(product) ? collection.Plant : null,
            art = product == "painting" ? collection.ArtFor?.Invoke(room, roomIndex) : null
        };
    }
}
