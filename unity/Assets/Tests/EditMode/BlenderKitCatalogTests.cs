using System.Linq;
using BizimKedimiz.Editing;
using NUnit.Framework;
using UnityEditor;
using UnityEngine;

namespace BizimKedimiz.Tests
{
    public sealed class BlenderKitCatalogTests
    {
        private const string Library = "Assets/Scripts/Editing/Resources/Editing/ItemModels.asset";
        private const string Stock = "Assets/Scripts/Editing/Resources/Editing/StockCatalog.asset";

        [Test]
        public void CatalogAndSceneResolveWithoutPrivateAssets()
        {
            foreach (var path in AssetDatabase.GetDependencies(new[] { Library, Stock, "Assets/Scenes/Room.unity" }))
                Assert.That(path, Does.Not.StartWith("Assets/Private/"));

            var library = AssetDatabase.LoadAssetAtPath<ItemModelLibrary>(Library);
            Assert.That(library.entries.All(entry => entry.prefab != null), "Bütün model GUID'leri çözülmeli.");
            var stock = StockCatalog.Load().entries.ToDictionary(entry => entry.definition.id, entry => entry.model);
            foreach (var item in ItemCatalog.All)
            {
                var model = stock.TryGetValue(item.id, out var placed) ? placed : library.Find(item.model);
                Assert.That(model, Is.Not.Null, item.id);
            }
        }

        [Test]
        public void TintChangesOnlyTheFabricSubmesh()
        {
            var root = new GameObject("Tint test");
            try
            {
                var visual = root.AddComponent<ItemVisual>();
                var sofa = AssetDatabase.LoadAssetAtPath<ItemModelLibrary>(Library).Find("sofa");
                visual.Build(ItemCatalog.Get("sofa"), sofa, null);
                visual.Place(new PlacedItem { color = "#3A825C" }, 0);
                var block = new MaterialPropertyBlock();
                var fabricSlots = 0;
                foreach (var renderer in visual.Renderers)
                for (var i = 0; i < renderer.sharedMaterials.Length; i++)
                {
                    renderer.GetPropertyBlock(block, i);
                    var fabric = renderer.sharedMaterials[i].name.EndsWith("_Fabric");
                    if (fabric)
                    {
                        fabricSlots++;
                        Assert.That(ColorUtility.ToHtmlStringRGB(block.GetColor("_BaseColor")), Is.EqualTo("3A825C"));
                    }
                    else
                        Assert.That(block.isEmpty);
                }
                Assert.That(fabricSlots, Is.GreaterThan(0));
            }
            finally
            {
                Object.DestroyImmediate(root);
            }
        }
    }
}
