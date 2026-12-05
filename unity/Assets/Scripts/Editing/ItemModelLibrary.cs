using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace BizimKedimiz.Editing
{
    /// <summary>Modelleri (BlenderKitV2) çalışma zamanında bulabilmek için Resources'ta duran liste.</summary>
    public sealed class ItemModelLibrary : ScriptableObject
    {
        [Serializable] public sealed class Entry { public string key; public GameObject prefab; }
        public List<Entry> entries = new();

        private Dictionary<string, GameObject> map;

        public GameObject Find(string key)
        {
            map ??= entries.Where(e => e.prefab != null).GroupBy(e => e.key).ToDictionary(g => g.Key, g => g.First().prefab);
            return key != null && map.TryGetValue(key, out var prefab) ? prefab : null;
        }
    }
}
