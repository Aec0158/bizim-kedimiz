#if UNITY_EDITOR
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace BizimKedimiz.Editing
{
    /// <summary>Düzenleyicinin Resources varlıklarını üretir: model listesi ve kapı/geçit açıklıkları.</summary>
    public static class EditingAuthoring
    {
        private const string Resources = "Assets/Scripts/Editing/Resources/Editing";

        [System.Serializable] private sealed class PlanOpening { public string id; public float[] center; public float width; public string wallAxis; public int level; }
        [System.Serializable] private sealed class Plan { public PlanOpening[] doors; public PlanOpening[] openings; }
        [System.Serializable] private sealed class OpeningFile { public List<Opening> items = new(); }

        [MenuItem("Bizim Kedimiz/Düzenleyici varlıklarını üret")]
        public static string Build()
        {
            Directory.CreateDirectory(Resources);
            var library = AssetDatabase.LoadAssetAtPath<ItemModelLibrary>(Resources + "/ItemModels.asset");
            if (library == null)
            {
                library = ScriptableObject.CreateInstance<ItemModelLibrary>();
                AssetDatabase.CreateAsset(library, Resources + "/ItemModels.asset");
            }
            library.entries.Clear();
            var missing = new List<string>();
            foreach (var key in ItemCatalog.All.Where(d => d.HasModel && !StockCatalog.IsProduct(d.id)).Select(d => d.model).Distinct())
            {
                var folder = key.StartsWith("bk:") ? "Assets/Art/BlenderKit" : "Assets/Private";
                var prefab = AssetDatabase.LoadAssetAtPath<GameObject>($"{folder}/{key.Substring(3)}.glb");
                if (prefab == null)
                    missing.Add(key);
                else
                    library.entries.Add(new ItemModelLibrary.Entry { key = key, prefab = prefab });
            }
            EditorUtility.SetDirty(library);

            var planPath = Path.GetFullPath(Path.Combine(Application.dataPath, "../../docs/house-plan.json"));
            var count = 0;
            if (File.Exists(planPath))
            {
                var plan = JsonUtility.FromJson<Plan>(File.ReadAllText(planPath));
                var file = new OpeningFile();
                foreach (var o in (plan.doors ?? new PlanOpening[0]).Concat(plan.openings ?? new PlanOpening[0]))
                    file.items.Add(new Opening { id = o.id, level = o.level, x = o.center[0], z = o.center[1], width = o.width, alongX = o.wallAxis == "H" });
                File.WriteAllText(Resources + "/Openings.json", JsonUtility.ToJson(file, true));
                count = file.items.Count;
            }
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            return $"modeller: {library.entries.Count}, eksik: [{string.Join(", ", missing)}], açıklık: {count}";
        }
    }
}
#endif
