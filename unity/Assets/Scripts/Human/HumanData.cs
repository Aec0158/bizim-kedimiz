using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace BizimKedimiz.Human
{
    /// <summary>
    /// Tools/Human/pack_human.py'nin ürettiği MakeHuman verisi. Koordinatlar MakeHuman uzayında (desimetre,
    /// y yukarı, karakter +z'ye bakar); Unity'ye çevirme HumanBuilder'da yapılır.
    /// </summary>
    public static class HumanData
    {
        public sealed class Mesh
        {
            public int[] Source;      // her render köşesinin kaynak köşesi
            public Vector2[] Uv;
            public int[] Triangles;
        }

        public sealed class Bone
        {
            public string Name;
            public int Parent;
            public int[] Head, Tail;
        }

        public sealed class Core
        {
            public Vector3[] Base;
            public Mesh Body;
            public Bone[] Bones;
            public (int Bone, float Weight)[][] Weights;
        }

        public sealed class Target
        {
            public ushort[] Index;
            public Vector3[] Delta;
        }

        public sealed class Asset
        {
            public string Id;
            public int[] RefA, RefB, RefC;
            public Vector3[] RefWeight, Offset;
            public (int A, int B, float Dist)[] Scale;  // x, y, z
            public Mesh Mesh;
            public HashSet<int> Delete;
            public Item Info;
        }

        public sealed class Item
        {
            public string Id, Slot, Name, Texture;
            public bool Alpha, Cull, Transparent;
            public float Lum;
            public int Z;
        }

        public sealed class Slider
        {
            public string Id, Name, Group, Minus, Plus;
        }

        private static Core core;
        private static Dictionary<string, Target> targets;
        private static readonly Dictionary<string, Asset> assets = new();
        private static JObject catalog;
        private static List<Item> items;
        private static List<Slider> sliders;

        public static JObject Catalog => catalog ??= JObject.Parse(Resources.Load<TextAsset>("Human/catalog").text);

        public static List<Item> Items => items ??= Catalog["items"]!.Select(i => new Item
        {
            Id = (string)i["id"], Slot = (string)i["slot"], Name = (string)i["name"], Texture = (string)i["tex"],
            Alpha = (bool)i["alpha"], Transparent = (bool?)i["transparent"] ?? false, Cull = (bool)i["cull"], Lum = (float)i["lum"], Z = (int?)i["z"] ?? 50
        }).ToList();

        public static List<Slider> Sliders => sliders ??= Catalog["sliders"]!.Select(s =>
        {
            var parts = ((string)s["targets"]).Split('|');
            return new Slider { Id = (string)s["id"], Name = (string)s["name"], Group = (string)s["group"], Minus = parts[0], Plus = parts[1] };
        }).ToList();

        public static IEnumerable<Item> Slot(string slot) => Items.Where(i => i.Slot == slot);
        public static Item Find(string id) => string.IsNullOrEmpty(id) ? null : Items.FirstOrDefault(i => i.Id == id);

        private static readonly Dictionary<string, byte[]> rawCache = new();

        private static byte[] Raw(string name)
        {
            lock (rawCache)
                if (rawCache.Remove(name, out var ready)) return ready;
            var asset = Resources.Load<TextAsset>("Human/" + name);
            if (asset == null) throw new FileNotFoundException("Human/" + name);
            var bytes = asset.bytes;
            Resources.UnloadAsset(asset);
            return bytes;
        }

        private static BinaryReader Open(string name) => Reader(Raw(name));

        private static BinaryReader Reader(byte[] compressed)
        {
            var memory = new MemoryStream();
            using (var gzip = new GZipStream(new MemoryStream(compressed), CompressionMode.Decompress)) gzip.CopyTo(memory);
            memory.Position = 0;
            return new BinaryReader(memory);
        }

        private static System.Threading.Tasks.Task warming;

        /// <summary>
        /// Vücut ve hedef verisini arka planda açar; ilk karakter kurulurken ana iş parçacığı donmaz.
        /// Dosyalar ana iş parçacığında okunur, açma ve ayrıştırma başka iş parçacığında yapılır.
        /// </summary>
        public static System.Threading.Tasks.Task WarmAsync()
        {
            if (warming != null) return warming;
            if (core != null && targetIndex != null) return warming = System.Threading.Tasks.Task.CompletedTask;
            var coreBytes = Raw("core");
            var targetBytesRaw = Raw("targets");
            _ = Catalog;
            return warming = System.Threading.Tasks.Task.Run(() =>
            {
                lock (rawCache)
                {
                    rawCache["core"] = coreBytes;
                    rawCache["targets"] = targetBytesRaw;
                }
                lock (rawCache) { }
                GetCore();
                GetTarget("macrodetails/universal-female-young-averagemuscle-averageweight");
            });
        }

        private static string Str(BinaryReader r) => System.Text.Encoding.UTF8.GetString(r.ReadBytes(r.ReadInt32()));

        private static int[] Ints(BinaryReader r)
        {
            var n = r.ReadInt32();
            var bytes = r.ReadBytes(n * 4);
            var result = new int[n];
            Buffer.BlockCopy(bytes, 0, result, 0, bytes.Length);
            return result;
        }

        private static Mesh ReadMesh(BinaryReader r)
        {
            var n = r.ReadInt32();
            var mesh = new Mesh { Source = new int[n], Uv = new Vector2[n] };
            for (var i = 0; i < n; i++)
            {
                mesh.Source[i] = r.ReadInt32();
                mesh.Uv[i] = new Vector2(r.ReadSingle(), r.ReadSingle());
            }
            mesh.Triangles = Ints(r);
            return mesh;
        }

        public static Core GetCore()
        {
            if (core != null) return core;
            using var r = Open("core");
            if (Str(r) != "BKH1") throw new InvalidDataException("core");
            var c = new Core();
            var n = r.ReadInt32();
            c.Base = new Vector3[n];
            for (var i = 0; i < n; i++) c.Base[i] = new Vector3(r.ReadSingle(), r.ReadSingle(), r.ReadSingle());
            c.Body = ReadMesh(r);
            c.Bones = new Bone[r.ReadInt32()];
            for (var b = 0; b < c.Bones.Length; b++)
                c.Bones[b] = new Bone { Name = Str(r), Parent = r.ReadInt32(), Head = Ints(r), Tail = Ints(r) };
            c.Weights = new (int, float)[n][];
            for (var i = 0; i < n; i++)
            {
                var k = r.ReadInt32();
                var list = new (int, float)[k];
                for (var j = 0; j < k; j++) list[j] = (r.ReadInt32(), r.ReadSingle());
                c.Weights[i] = list;
            }
            return core = c;
        }

        private static byte[] targetBytes;
        private static Dictionary<string, (int Offset, int Count)> targetIndex;

        /// <summary>Hedefler tek blokta durur; yalnız istenen hedef çözülür ve saklanır.</summary>
        public static Target GetTarget(string name)
        {
            if (targetIndex == null)
            {
                targets = new Dictionary<string, Target>();
                targetIndex = new Dictionary<string, (int, int)>();
                using var r = Open("targets");
                targetBytes = ((MemoryStream)r.BaseStream).ToArray();
                if (Str(r) != "BKT1") throw new InvalidDataException("targets");
                var count = r.ReadInt32();
                for (var t = 0; t < count; t++)
                {
                    var key = Str(r);
                    var n = r.ReadInt32();
                    targetIndex[key] = ((int)r.BaseStream.Position, n);
                    r.BaseStream.Position += n * 8L;
                }
            }
            if (targets.TryGetValue(name, out var found)) return found;
            if (!targetIndex.TryGetValue(name, out var at)) return null;
            var target = new Target { Index = new ushort[at.Count], Delta = new Vector3[at.Count] };
            var b = targetBytes;
            for (int i = 0, o = at.Offset; i < at.Count; i++, o += 8)
            {
                target.Index[i] = (ushort)(b[o] | b[o + 1] << 8);
                target.Delta[i] = new Vector3((short)(b[o + 2] | b[o + 3] << 8), (short)(b[o + 4] | b[o + 5] << 8), (short)(b[o + 6] | b[o + 7] << 8)) * 0.001f;
            }
            return targets[name] = target;
        }

        /// <summary>Verileri arka planda önceden yükler (ilk karakter açılışını hızlandırır).</summary>
        public static void Warm()
        {
            GetCore();
            GetTarget("macrodetails/universal-female-young-averagemuscle-averageweight");
        }

        public static Asset GetAsset(string id)
        {
            if (string.IsNullOrEmpty(id)) return null;
            if (assets.TryGetValue(id, out var cached)) return cached;
            var info = Find(id);
            if (info == null) return null;
            using var r = Open("A_" + id);
            if (Str(r) != "BKA1") throw new InvalidDataException(id);
            var n = r.ReadInt32();
            var a = new Asset
            {
                Id = id, Info = info, RefA = new int[n], RefB = new int[n], RefC = new int[n],
                RefWeight = new Vector3[n], Offset = new Vector3[n], Scale = new (int, int, float)[3]
            };
            for (var i = 0; i < n; i++)
            {
                a.RefA[i] = r.ReadInt32(); a.RefB[i] = r.ReadInt32(); a.RefC[i] = r.ReadInt32();
                a.RefWeight[i] = new Vector3(r.ReadSingle(), r.ReadSingle(), r.ReadSingle());
                a.Offset[i] = new Vector3(r.ReadSingle(), r.ReadSingle(), r.ReadSingle());
            }
            for (var s = 0; s < 3; s++) a.Scale[s] = (r.ReadInt32(), r.ReadInt32(), r.ReadSingle());
            a.Mesh = ReadMesh(r);
            a.Delete = new HashSet<int>(Ints(r));
            return assets[id] = a;
        }

        /// <summary>Editör önizlemesi için (ASTC bu bilgisayarın GL sürücüsünde bozuk görünüyor).</summary>
        public static Func<string, Texture2D> TextureOverride;

        public static Texture2D Texture(string name) => string.IsNullOrEmpty(name) ? null :
            TextureOverride?.Invoke(name) ?? Resources.Load<Texture2D>("Human/Tex/" + name);
        public static Texture2D Thumb(string id) => Resources.Load<Texture2D>("Human/Thumb/" + id);
    }
}
