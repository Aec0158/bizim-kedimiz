using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.Rendering;

namespace BizimKedimiz.Human
{
    /// <summary>
    /// Bir HumanLook'tan gerçek zamanlı insan kurar: vücut hedeflerle şekillenir, iskelet eklem küplerinden
    /// hesaplanır, saç ve kıyafetler MakeHuman bağlama verisiyle o vücuda oturtulur ve aynı iskelete bağlanır.
    /// </summary>
    public sealed class HumanAvatar : MonoBehaviour
    {
        private const float Unit = 0.1f;   // MakeHuman desimetre → metre
        private static Shader shader;

        public HumanLook Look { get; private set; }
        public Transform[] Bones { get; private set; }
        public Dictionary<string, Transform> BoneMap { get; } = new();
        public float HeightMeters { get; private set; }
        public Vector3 HeadPosition { get; private set; }   // yerel, kafa kemiğinin tepesi
        public event Action Rebuilt;

        private readonly List<GameObject> parts = new();
        private readonly List<UnityEngine.Object> owned = new();
        private readonly List<(SkinnedMeshRenderer Renderer, int Shape)> blinkShapes = new();
        private Transform skeleton;
        private float ground;
        private HumanMotion motion;

        public static HumanAvatar Create(HumanLook look, Transform parent = null, string name = "Human")
        {
            var go = new GameObject(name);
            if (parent != null) go.transform.SetParent(parent, false);
            var avatar = go.AddComponent<HumanAvatar>();
            avatar.Build(look);
            return avatar;
        }

        public void Build(HumanLook look)
        {
            Look = look.Clone();
            Clear();
            var core = HumanData.GetCore();

            var body = Morph(core.Base, Look.AllTargets());
            var blinkDelta = Morph(new Vector3[core.Base.Length],
                new[] { ("expression/units/caucasian/eye-left-closure", 1f), ("expression/units/caucasian/eye-right-closure", 1f) });
            var blink = new Vector3[body.Length];
            for (var i = 0; i < body.Length; i++) blink[i] = body[i] + blinkDelta[i];

            ground = float.MaxValue;
            for (var i = 0; i < core.Body.Source.Length; i++) ground = Mathf.Min(ground, body[core.Body.Source[i]].y);
            var top = float.MinValue;
            for (var i = 0; i < core.Body.Source.Length; i++) top = Mathf.Max(top, body[core.Body.Source[i]].y);
            HeightMeters = (top - ground) * Unit;

            BuildSkeleton(core, body);

            var equipped = Equipped().ToList();
            var hidden = new HashSet<int>();
            foreach (var (asset, _, _) in equipped)
                if (asset.Info.Slot is "top" or "bottom" or "dress" or "shoes" or "hat") hidden.UnionWith(asset.Delete);

            var (skinTexture, skinTint) = Look.SkinMaterial();
            var skin = MakeMaterial(HumanData.Texture(skinTexture), skinTint, false, 0.5f, false, true, 0.2f);
            skin.SetFloat("_Wrap", 0.6f);
            AddPart("Body", core.Body, body, blink, core.Weights, hidden, skin, true);

            // Katmanlar: üstteki giysiler (z derinliği büyük) normalleri boyunca hafifçe şişirilir ki alttakiler taşmasın.
            var layers = equipped.Where(e => e.Asset.Info.Slot is "top" or "bottom" or "dress" or "shoes")
                .OrderBy(e => e.Asset.Info.Z).Select(e => e.Asset.Id).ToList();
            foreach (var (asset, color, recolor) in equipped)
            {
                var info = asset.Info;
                var fitted = Fit(asset, body);
                var fittedBlink = info.Slot == "eyelashes" ? Fit(asset, blink) : null;
                var weights = FitWeights(asset, core.Weights);
                var texture = info.Slot == "eyes" ? HumanData.Texture("eye_" + Look.Eyes) : HumanData.Texture(info.Texture);
                var hairLike = info.Slot is "hair" or "eyebrows" or "beard" or "eyelashes";
                var cut = info.Alpha && (hairLike || info.Transparent || info.Slot == "eyes");
                var material = MakeMaterial(texture, color, recolor, info.Lum, cut, info.Cull && !hairLike,
                    hairLike ? 0.42f : info.Slot == "eyes" ? 0.85f : 0.28f);
                if (info.Slot == "hair") material.SetFloat("_Sheen", 0.35f);
                if (info.Slot is "eyebrows" or "eyelashes") material.SetFloat("_Cutoff", 0.22f);
                var rank = layers.IndexOf(asset.Id);
                AddPart(info.Slot + "_" + info.Id, asset.Mesh, fitted, fittedBlink, weights, null, material, false, rank > 0 ? rank * 0.0025f : 0);
            }

            motion = GetComponent<HumanMotion>() ?? gameObject.AddComponent<HumanMotion>();
            motion.Bind(this);
            Rebuilt?.Invoke();
        }

        private IEnumerable<(HumanData.Asset Asset, Color Color, bool Recolor)> Equipped()
        {
            var hair = HumanLook.ParseColor(Look.HairColor, new Color(0.3f, 0.2f, 0.15f));
            var brow = HumanLook.ParseColor(string.IsNullOrEmpty(Look.BrowColor) ? Look.HairColor : Look.BrowColor, hair) * 0.8f;
            (HumanData.Asset, Color, bool) Item(string id, Color color, bool recolor) => (HumanData.GetAsset(id), color, recolor);
            (HumanData.Asset, Color, bool) Cloth(string id, string hex) =>
                Item(id, HumanLook.ParseColor(hex, Color.white), !string.IsNullOrEmpty(hex));

            var list = new List<(HumanData.Asset, Color, bool)>
            {
                Item("high_poly", Color.white, false), Item("teeth_base", Color.white, false), Item("tongue01", Color.white, false),
                Item(Look.Brows, brow, true), Item(Look.Lashes, Color.white, false),
                Item(Look.Hair, hair, true), Item(Look.Male ? Look.Beard : "", hair, true),
                Cloth(Look.Shoes, Look.ShoesColor), Cloth(Look.Hat, Look.HatColor), Item(Look.Glasses, Color.white, false),
            };
            if (!string.IsNullOrEmpty(Look.Dress)) list.Add(Cloth(Look.Dress, Look.DressColor));
            else
            {
                list.Add(Cloth(Look.Bottom, Look.BottomColor));
                list.Add(Cloth(Look.Top, Look.TopColor));
            }
            return list.Where(x => x.Item1 != null);
        }

        // ---------- Şekil ----------

        private static Vector3[] Morph(Vector3[] basePositions, IEnumerable<(string Name, float Weight)> stack)
        {
            var result = (Vector3[])basePositions.Clone();
            foreach (var (name, weight) in stack)
            {
                if (Mathf.Abs(weight) < 0.0001f) continue;
                var target = HumanData.GetTarget(name);
                if (target == null) continue;
                for (var i = 0; i < target.Index.Length; i++) result[target.Index[i]] += target.Delta[i] * weight;
            }
            return result;
        }

        private static Vector3[] Fit(HumanData.Asset asset, Vector3[] body)
        {
            var scale = Vector3.one;
            for (var axis = 0; axis < 3; axis++)
            {
                var (a, b, dist) = asset.Scale[axis];
                if (a < 0 || b < 0 || a >= body.Length || b >= body.Length || dist <= 0) continue;
                scale[axis] = Mathf.Abs(body[a][axis] - body[b][axis]) / dist;
            }
            var n = asset.RefA.Length;
            var result = new Vector3[n];
            for (var i = 0; i < n; i++)
            {
                var w = asset.RefWeight[i];
                result[i] = body[asset.RefA[i]] * w.x + body[asset.RefB[i]] * w.y + body[asset.RefC[i]] * w.z + Vector3.Scale(asset.Offset[i], scale);
            }
            return result;
        }

        private static readonly Dictionary<string, (int Bone, float Weight)[][]> fittedWeights = new();
        private static readonly Dictionary<HumanData.Mesh, BoneWeight[]> boneWeightCache = new();

        // Ağırlıklar vücut şeklinden bağımsızdır: varlık başına bir kez hesaplanır.
        private static (int Bone, float Weight)[][] FitWeights(HumanData.Asset asset, (int Bone, float Weight)[][] body)
        {
            if (fittedWeights.TryGetValue(asset.Id, out var cached)) return cached;
            var n = asset.RefA.Length;
            var result = new (int, float)[n][];
            var sum = new Dictionary<int, float>();
            for (var i = 0; i < n; i++)
            {
                sum.Clear();
                var w = asset.RefWeight[i];
                void Add(int vertex, float share)
                {
                    if (share <= 0) return;
                    foreach (var (bone, weight) in body[vertex]) sum[bone] = sum.GetValueOrDefault(bone) + weight * share;
                }
                Add(asset.RefA[i], w.x); Add(asset.RefB[i], w.y); Add(asset.RefC[i], w.z);
                result[i] = sum.OrderByDescending(p => p.Value).Take(4).Select(p => (p.Key, p.Value)).ToArray();
            }
            return fittedWeights[asset.Id] = result;
        }

        private static BoneWeight[] BoneWeights(HumanData.Mesh data, (int Bone, float Weight)[][] weights)
        {
            if (boneWeightCache.TryGetValue(data, out var cached)) return cached;
            var n = data.Source.Length;
            var boneWeights = new BoneWeight[n];
            for (var i = 0; i < n; i++)
            {
                var list = weights[data.Source[i]];
                var total = 0f;
                foreach (var (_, w) in list) total += w;
                if (total <= 0) { boneWeights[i] = new BoneWeight { boneIndex0 = 0, weight0 = 1 }; continue; }
                var bw = new BoneWeight();
                for (var k = 0; k < list.Length && k < 4; k++)
                {
                    var (bone, w) = list[k];
                    w /= total;
                    switch (k)
                    {
                        case 0: bw.boneIndex0 = bone; bw.weight0 = w; break;
                        case 1: bw.boneIndex1 = bone; bw.weight1 = w; break;
                        case 2: bw.boneIndex2 = bone; bw.weight2 = w; break;
                        default: bw.boneIndex3 = bone; bw.weight3 = w; break;
                    }
                }
                boneWeights[i] = bw;
            }
            return boneWeightCache[data] = boneWeights;
        }

        private Vector3 ToUnity(Vector3 p) => new Vector3(-p.x, p.y - ground, p.z) * Unit;

        // ---------- İskelet ----------

        private Vector3[] bindHeads;

        private void BuildSkeleton(HumanData.Core core, Vector3[] body)
        {
            skeleton = new GameObject("Skeleton").transform;
            skeleton.SetParent(transform, false);
            owned.Add(skeleton.gameObject);
            Bones = new Transform[core.Bones.Length];
            bindHeads = new Vector3[core.Bones.Length];
            BoneMap.Clear();
            Vector3 Mean(int[] ids)
            {
                var s = Vector3.zero;
                foreach (var i in ids) s += body[i];
                return ToUnity(s / Mathf.Max(1, ids.Length));
            }
            for (var b = 0; b < core.Bones.Length; b++)
            {
                var bone = core.Bones[b];
                var t = new GameObject(bone.Name).transform;
                var head = Mean(bone.Head);
                bindHeads[b] = head;
                t.SetParent(bone.Parent >= 0 ? Bones[bone.Parent] : skeleton, false);
                t.localPosition = head - (bone.Parent >= 0 ? bindHeads[bone.Parent] : Vector3.zero);
                var tail = new GameObject("tail").transform;
                tail.SetParent(t, false);
                tail.localPosition = Mean(bone.Tail) - head;
                Bones[b] = t;
                BoneMap[bone.Name] = t;
            }
            if (BoneMap.TryGetValue("head", out var headBone))
                HeadPosition = bindHeads[Array.IndexOf(Bones, headBone)] + headBone.Find("tail").localPosition;
        }

        public Vector3 BindHead(string bone) => BoneMap.TryGetValue(bone, out var t) ? bindHeads[Array.IndexOf(Bones, t)] : Vector3.zero;
        public Vector3 BindTail(string bone) => BoneMap.TryGetValue(bone, out var t) ? BindHead(bone) + t.Find("tail").localPosition : Vector3.zero;

        // ---------- Örgü ----------

        private void AddPart(string name, HumanData.Mesh data, Vector3[] positions, Vector3[] blink,
            (int Bone, float Weight)[][] weights, HashSet<int> hidden, Material material, bool isBody, float inflate = 0)
        {
            var n = data.Source.Length;
            var vertices = new Vector3[n];
            for (var i = 0; i < n; i++) vertices[i] = ToUnity(positions[data.Source[i]]);

            var tris = new List<int>(data.Triangles.Length);
            for (var t = 0; t < data.Triangles.Length; t += 3)
            {
                int a = data.Triangles[t], b = data.Triangles[t + 1], c = data.Triangles[t + 2];
                if (hidden != null && hidden.Count > 0 &&
                    (hidden.Contains(data.Source[a]) || hidden.Contains(data.Source[b]) || hidden.Contains(data.Source[c]))) continue;
                tris.Add(a); tris.Add(c); tris.Add(b);   // x ekseni çevrildi: sarım ters
            }

            // Normaller kaynak köşelerde birleştirilir; UV dikişlerinde iz kalmaz.
            var maxSource = 0;
            for (var i = 0; i < n; i++) if (data.Source[i] > maxSource) maxSource = data.Source[i];
            var sourceNormal = new Vector3[maxSource + 1];
            var src = data.Source;
            var all = data.Triangles;
            for (var t = 0; t < all.Length; t += 3)
            {
                int a = all[t], b = all[t + 1], c = all[t + 2];
                var face = Vector3.Cross(vertices[c] - vertices[a], vertices[b] - vertices[a]);
                sourceNormal[src[a]] += face; sourceNormal[src[b]] += face; sourceNormal[src[c]] += face;
            }
            var normals = new Vector3[n];
            for (var i = 0; i < n; i++) normals[i] = sourceNormal[src[i]].normalized;
            if (inflate > 0) for (var i = 0; i < n; i++) vertices[i] += normals[i] * inflate;
            var boneWeights = BoneWeights(data, weights);

            var mesh = new Mesh { name = name, indexFormat = n > 65000 ? IndexFormat.UInt32 : IndexFormat.UInt16 };
            mesh.vertices = vertices;
            mesh.normals = normals;
            mesh.uv = data.Uv;
            mesh.SetTriangles(tris, 0);
            mesh.boneWeights = boneWeights;
            mesh.bindposes = bindHeads.Select(h => Matrix4x4.Translate(-h)).ToArray();
            if (blink != null)
            {
                var deltas = new Vector3[n];
                var any = false;
                for (var i = 0; i < n; i++)
                {
                    deltas[i] = ToUnity(blink[data.Source[i]]) - vertices[i];
                    any |= deltas[i].sqrMagnitude > 1e-10f;
                }
                if (any) mesh.AddBlendShapeFrame("blink", 100, deltas, null, null);
            }
            mesh.RecalculateBounds();
            owned.Add(mesh);

            var go = new GameObject(name);
            go.transform.SetParent(transform, false);
            var renderer = go.AddComponent<SkinnedMeshRenderer>();
            renderer.sharedMesh = mesh;
            renderer.bones = Bones;
            renderer.rootBone = Bones[0];
            renderer.sharedMaterial = material;
            renderer.updateWhenOffscreen = false;
            renderer.localBounds = new Bounds(new Vector3(0, 0.9f, 0), new Vector3(1.6f, 2.2f, 1.2f));
            renderer.shadowCastingMode = isBody || material.GetFloat("_Cutoff") <= 0 ? ShadowCastingMode.On : ShadowCastingMode.On;
            parts.Add(go);
            if (mesh.blendShapeCount > 0) blinkShapes.Add((renderer, mesh.GetBlendShapeIndex("blink")));
        }

        private Material MakeMaterial(Texture2D texture, Color tint, bool recolor, float lum, bool alpha, bool cull, float smoothness)
        {
            shader ??= Resources.Load<Shader>("Human/HumanLit");
            var m = new Material(shader) { name = "Human" };
            if (texture != null) m.SetTexture("_BaseMap", texture);
            m.SetColor("_Tint", tint);
            m.SetFloat("_Recolor", recolor ? 1 : 0);
            m.SetFloat("_LumMean", Mathf.Max(0.02f, lum));
            m.SetFloat("_Cutoff", alpha ? 0.4f : 0);
            m.SetFloat("_Cull", cull ? (float)CullMode.Back : (float)CullMode.Off);
            m.SetFloat("_Smoothness", smoothness);
            if (alpha) m.renderQueue = (int)RenderQueue.AlphaTest;
            owned.Add(m);
            return m;
        }

        public void SetBlink(float weight)
        {
            foreach (var (renderer, shape) in blinkShapes)
                if (renderer != null && shape >= 0) renderer.SetBlendShapeWeight(shape, weight * 100);
        }

        public void SetLayer(int layer)
        {
            foreach (var t in GetComponentsInChildren<Transform>(true)) t.gameObject.layer = layer;
        }

        private void Clear()
        {
            foreach (var p in parts) Kill(p);
            parts.Clear();
            blinkShapes.Clear();
            foreach (var o in owned) Kill(o);
            owned.Clear();
        }

        private static void Kill(UnityEngine.Object o)
        {
            if (o == null) return;
            if (Application.isPlaying) Destroy(o); else DestroyImmediate(o);
        }

        private void OnDestroy() => Clear();
    }
}
