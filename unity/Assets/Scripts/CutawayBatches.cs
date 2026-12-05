using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.Rendering;

namespace BizimKedimiz
{
    /// <summary>Combines opaque wall sections that share a material and lightmap in the current cutaway.</summary>
    internal sealed class CutawayBatches : IDisposable
    {
        private readonly Transform root;
        private readonly MeshRenderer[] sources;
        private readonly (Material material, int atlas, Vector4 uv, ShadowCastingMode shadows)[] states;
        private readonly List<MeshRenderer> batches = new();

        public CutawayBatches(Transform parent, IEnumerable<Renderer> walls)
        {
            sources = walls.OfType<MeshRenderer>().Where(renderer => renderer.sharedMaterials.Length == 1 &&
                renderer.sharedMaterial != null && renderer.sharedMaterial.renderQueue < 3000 &&
                renderer.GetComponent<MeshFilter>()?.sharedMesh?.isReadable == true).Distinct().ToArray();
            states = new (Material, int, Vector4, ShadowCastingMode)[sources.Length];
            root = new GameObject("Birleşik kesit yüzeyleri").transform;
            root.SetParent(parent, false);
            foreach (var source in sources) source.enabled = false;
        }

        public void Refresh()
        {
            var changed = false;
            for (int i = 0; i < sources.Length; i++)
            {
                var source = sources[i];
                var material = source.forceRenderingOff ? null : source.sharedMaterial;
                var atlas = material != null && material.HasProperty("_Smoothness") &&
                    source.lightmapIndex is >= 0 and < 65534 ? source.lightmapIndex : -1;
                var state = (material, atlas, atlas >= 0 ? source.lightmapScaleOffset : default, source.shadowCastingMode);
                if (states[i] == state) continue;
                states[i] = state;
                changed = true;
            }
            if (!changed) return;

            var groups = new Dictionary<(Material material, int atlas, ShadowCastingMode shadows), List<CombineInstance>>();
            for (var i = 0; i < sources.Length; i++)
            {
                var state = states[i];
                if (state.material == null) continue;
                var key = (state.material, state.atlas, state.shadows);
                if (!groups.TryGetValue(key, out var group)) groups.Add(key, group = new());
                var source = sources[i];
                group.Add(new CombineInstance
                {
                    mesh = source.GetComponent<MeshFilter>().sharedMesh,
                    transform = root.worldToLocalMatrix * source.localToWorldMatrix,
                    lightmapScaleOffset = state.uv
                });
            }

            var index = 0;
            foreach (var (key, pieces) in groups)
            {
                var renderer = index < batches.Count ? batches[index] : CreateBatch();
                var mesh = renderer.GetComponent<MeshFilter>().sharedMesh;
                mesh.Clear();
                mesh.indexFormat = pieces.Sum(piece => piece.mesh.vertexCount) < ushort.MaxValue
                    ? IndexFormat.UInt16 : IndexFormat.UInt32;
                mesh.CombineMeshes(pieces.ToArray(), true, true, key.atlas >= 0);
                renderer.sharedMaterial = key.material;
                renderer.shadowCastingMode = key.shadows;
                renderer.lightmapIndex = key.atlas;
                renderer.lightmapScaleOffset = new Vector4(1, 1, 0, 0);
                renderer.enabled = true;
                index++;
            }
            for (; index < batches.Count; index++) batches[index].enabled = false;
        }

        private MeshRenderer CreateBatch()
        {
            var go = new GameObject("Kesit yüzeyi");
            go.transform.SetParent(root, false);
            go.AddComponent<MeshFilter>().sharedMesh = new Mesh { indexFormat = IndexFormat.UInt32 };
            var renderer = go.AddComponent<MeshRenderer>();
            batches.Add(renderer);
            return renderer;
        }

        public void Dispose()
        {
            foreach (var source in sources)
                if (source != null) source.enabled = true;
            foreach (var batch in batches)
                if (batch != null) UnityEngine.Object.Destroy(batch.GetComponent<MeshFilter>().sharedMesh);
            if (root != null) UnityEngine.Object.Destroy(root.gameObject);
        }
    }
}
