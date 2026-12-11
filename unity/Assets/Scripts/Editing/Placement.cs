using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace BizimKedimiz.Editing
{
    public enum PlacementIssue
    {
        None, OutsideRoom, Overlap, BlocksDoor, WrongRoom, Locked, NoWall, WallBusy, RoomFull, UnknownItem
    }

    /// <summary>Sahneden bağımsız oda tanımı (HouseRoom'dan türetilir; testlerde elle kurulur).</summary>
    public sealed class PlacementRoom
    {
        public string id;
        public int level;
        public bool outdoor;
        public float floorY;
        public Vector2[] polygon;

        public bool Contains(Vector2 p) => HouseRoom.InPolygon(polygon, p);

        public static PlacementRoom From(HouseRoom room) => new()
        {
            id = room.id, level = room.level, outdoor = room.outdoor, floorY = room.transform.position.y, polygon = room.polygon
        };
    }

    /// <summary>Kapı / geçit açıklığı: eşyalar önünü kapatamaz.</summary>
    [Serializable]
    public struct Opening
    {
        public string id;
        public int level;
        public float x, z, width;
        public bool alongX;
    }

    public readonly struct WallFrame
    {
        public readonly string id;
        public readonly Vector2 a, dir, normal;
        public readonly float length;

        public WallFrame(string id, Vector2 a, Vector2 b, Vector2 normal)
        {
            this.id = id;
            this.a = a;
            length = (b - a).magnitude;
            dir = (b - a) / Mathf.Max(length, 1e-5f);
            this.normal = normal;
        }

        public Vector2 PointAt(float t) => a + dir * t;
        public float Along(Vector2 p) => Vector2.Dot(p - a, dir);
        public float Distance(Vector2 p) => Mathf.Abs(Vector2.Dot(p - a, normal));
        /// <summary>+Z ekseni oda içine bakacak biçimde Y dönüşü (derece).</summary>
        public float RotY => Mathf.Atan2(normal.x, normal.y) * Mathf.Rad2Deg;
    }

    public static class Placement
    {
        public const float Grid = .1f;
        /// <summary>"Izgaraya hizala" açıkken kullanılan kaba adım (eski düzenleyicinin çeyrek birimi gibi).</summary>
        public const float CoarseGrid = .25f;
        public const int MaxPerRoom = 32;
        public const float WallInset = .005f;
        private const float Epsilon = .004f;

        public static float Snap(float v) => Mathf.Round(v / Grid) * Grid;
        public static Vector2 Snap(Vector2 v) => new(Snap(v.x), Snap(v.y));
        public static float Snap(float v, float step) => step <= 0 ? v : Mathf.Round(v / step) * step;
        public static Vector2 Snap(Vector2 v, float step) => new(Snap(v.x, step), Snap(v.y, step));

        public static Vector2[] Corners(Vector2 center, float w, float d, float rotYDegrees)
        {
            var r = rotYDegrees * Mathf.Deg2Rad;
            var cos = Mathf.Cos(r);
            var sin = Mathf.Sin(r);
            Vector2 At(float lx, float lz) => center + new Vector2(lx * cos + lz * sin, -lx * sin + lz * cos);
            return new[] { At(-w / 2, -d / 2), At(w / 2, -d / 2), At(w / 2, d / 2), At(-w / 2, d / 2) };
        }

        public static Vector2[] Corners(PlacedItem item, ItemDef def) => Corners(new(item.x, item.z), def.w, def.d, item.rotY);

        /// <summary>İki dışbükey dörtgenin kesişimi (ayırıcı eksen teoremi); temas çakışma sayılmaz.</summary>
        public static bool Overlap(Vector2[] a, Vector2[] b)
        {
            foreach (var poly in new[] { a, b })
                for (var i = 0; i < poly.Length; i++)
                {
                    var edge = poly[(i + 1) % poly.Length] - poly[i];
                    var axis = new Vector2(-edge.y, edge.x).normalized;
                    Project(a, axis, out var minA, out var maxA);
                    Project(b, axis, out var minB, out var maxB);
                    if (maxA <= minB + Epsilon || maxB <= minA + Epsilon)
                        return false;
                }
            return true;
        }

        private static void Project(Vector2[] poly, Vector2 axis, out float min, out float max)
        {
            min = float.MaxValue;
            max = float.MinValue;
            foreach (var p in poly)
            {
                var v = Vector2.Dot(p, axis);
                min = Mathf.Min(min, v);
                max = Mathf.Max(max, v);
            }
        }

        public static bool RectInside(Vector2[] polygon, Vector2[] rect)
        {
            foreach (var c in rect)
                if (!HouseRoom.InPolygon(polygon, c))
                    return false;
            for (var i = 0; i < polygon.Length; i++)
            {
                var p = polygon[i];
                var q = polygon[(i + 1) % polygon.Length];
                for (var j = 0; j < rect.Length; j++)
                    if (SegmentsCross(p, q, rect[j], rect[(j + 1) % rect.Length]))
                        return false;
            }
            return true;
        }

        private static bool SegmentsCross(Vector2 p1, Vector2 p2, Vector2 q1, Vector2 q2)
        {
            float Side(Vector2 a, Vector2 b, Vector2 c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
            var d1 = Side(q1, q2, p1);
            var d2 = Side(q1, q2, p2);
            var d3 = Side(p1, p2, q1);
            var d4 = Side(p1, p2, q2);
            const float e = 1e-4f;
            return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e));
        }

        public static string WallId(string roomId, int edge) => roomId + "#" + edge;

        public static bool TryParseWall(string wall, out string roomId, out int edge)
        {
            roomId = null;
            edge = -1;
            var at = wall?.LastIndexOf('#') ?? -1;
            return at > 0 && int.TryParse(wall.Substring(at + 1), out edge) && (roomId = wall.Substring(0, at)) != null;
        }

        public static bool Wall(PlacementRoom room, int edge, out WallFrame frame)
        {
            frame = default;
            var poly = room.polygon;
            if (poly == null || edge < 0 || edge >= poly.Length)
                return false;
            var a = poly[edge];
            var b = poly[(edge + 1) % poly.Length];
            if ((b - a).sqrMagnitude < .01f)
                return false;
            var dir = (b - a).normalized;
            var normal = new Vector2(-dir.y, dir.x);
            if (!HouseRoom.InPolygon(poly, (a + b) * .5f + normal * .08f))
                normal = -normal;
            frame = new WallFrame(WallId(room.id, edge), a, b, normal);
            return true;
        }

        /// <summary>Verilen noktaya en yakın, eşyanın sığdığı duvarı bulur ve duvar boyunca ızgaraya oturtur.</summary>
        public static bool SnapToWall(PlacementRoom room, Vector2 point, float width, out WallFrame frame, out float along, string onlyWall = null,
            float step = Grid)
        {
            frame = default;
            along = 0;
            var best = float.MaxValue;
            for (var i = 0; i < room.polygon.Length; i++)
            {
                if (!Wall(room, i, out var candidate) || candidate.length < width + .1f ||
                    (!string.IsNullOrEmpty(onlyWall) && candidate.id != onlyWall))
                    continue;
                var t = Mathf.Clamp(candidate.Along(point), width / 2 + .05f, candidate.length - width / 2 - .05f);
                var distance = (candidate.PointAt(t) - point).sqrMagnitude;
                if (distance < best)
                {
                    best = distance;
                    frame = candidate;
                    along = t;
                }
            }
            if (best == float.MaxValue)
                return false;
            along = Mathf.Clamp(Snap(along, step), width / 2 + .05f, frame.length - width / 2 - .05f);
            return true;
        }

        public static PlacedItem Wallize(PlacedItem item, WallFrame frame, float along, ItemDef def = null)
        {
            var p = frame.PointAt(along) + frame.normal * (WallInset + (def?.wallOffset ?? 0));
            item.x = p.x;
            item.z = p.y;
            item.rotY = Mathf.Repeat(frame.RotY + (def?.wallYaw ?? 0), 360);
            item.wall = frame.id;
            return item;
        }

        private static Vector2[] OpeningZone(Opening o, float depth = 1f)
        {
            var w = o.width + .1f;
            return o.alongX
                ? new[] { new Vector2(o.x - w / 2, o.z - depth / 2), new(o.x + w / 2, o.z - depth / 2), new(o.x + w / 2, o.z + depth / 2), new(o.x - w / 2, o.z + depth / 2) }
                : new[] { new Vector2(o.x - depth / 2, o.z - w / 2), new(o.x + depth / 2, o.z - w / 2), new(o.x + depth / 2, o.z + w / 2), new(o.x - depth / 2, o.z + w / 2) };
        }

        public static PlacementIssue Check(PlacedItem item, ItemDef def, PlacementRoom room, IEnumerable<PlacedItem> others,
            IReadOnlyList<Opening> openings)
        {
            if (def == null)
                return PlacementIssue.UnknownItem;
            if (room == null)
                return PlacementIssue.OutsideRoom;
            if (!ItemCatalog.AllowedIn(def, room.id, room.outdoor))
                return PlacementIssue.WrongRoom;
            var neighbours = others.Where(o => o.id != item.id && o.room == item.room);
            return def.IsWall ? CheckWall(item, def, room, neighbours, openings) : CheckFloor(item, def, room, neighbours, openings);
        }

        private static PlacementIssue CheckFloor(PlacedItem item, ItemDef def, PlacementRoom room, IEnumerable<PlacedItem> others,
            IReadOnlyList<Opening> openings)
        {
            var rect = Corners(item, def);
            if (!RectInside(room.polygon, rect))
                return PlacementIssue.OutsideRoom;
            if (openings != null && !def.flat)
                foreach (var o in openings)
                    if (o.level == room.level && Overlap(rect, OpeningZone(o)))
                        return PlacementIssue.BlocksDoor;
            if (def.flat)
                return PlacementIssue.None;
            foreach (var other in others)
            {
                var d = ItemCatalog.Get(other.product);
                if (d == null || d.IsWall || d.flat || !string.IsNullOrEmpty(other.wall))
                    continue;
                if (Overlap(rect, Corners(other, d)))
                    return PlacementIssue.Overlap;
            }
            return PlacementIssue.None;
        }

        private static PlacementIssue CheckWall(PlacedItem item, ItemDef def, PlacementRoom room, IEnumerable<PlacedItem> others,
            IReadOnlyList<Opening> openings)
        {
            if (room.outdoor || !TryParseWall(item.wall, out var wallRoom, out var edge) || wallRoom != room.id ||
                !Wall(room, edge, out var frame) || (!string.IsNullOrEmpty(def.windowWall) && def.windowWall != item.wall) || def.w > frame.length - .1f)
                return PlacementIssue.NoWall;
            var t = frame.Along(new Vector2(item.x, item.z));
            if (t < def.w / 2 - Epsilon || t > frame.length - def.w / 2 + Epsilon)
                return PlacementIssue.NoWall;
            var low = def.mountY;
            var high = def.mountY + def.h;
            // Window fabric can slide past glazing and sliding doors without blocking the passage.
            if (openings != null && low < 2.1f && string.IsNullOrEmpty(def.windowWall))
                foreach (var o in openings)
                {
                    if (o.level != room.level || frame.Distance(new Vector2(o.x, o.z)) > .35f ||
                        o.alongX != Mathf.Abs(frame.dir.x) > .7f)
                        continue;
                    if (Mathf.Abs(frame.Along(new Vector2(o.x, o.z)) - t) < o.width / 2 + def.w / 2 - Epsilon)
                        return PlacementIssue.BlocksDoor;
                }
            foreach (var other in others)
            {
                var d = ItemCatalog.Get(other.product);
                if (d == null || !d.IsWall || other.wall != item.wall)
                    continue;
                var ot = frame.Along(new Vector2(other.x, other.z));
                if (Mathf.Abs(ot - t) < (d.w + def.w) / 2 - Epsilon && low < d.mountY + d.h && d.mountY < high)
                    return PlacementIssue.WallBusy;
            }
            return PlacementIssue.None;
        }

        public static string Describe(PlacementIssue issue) => issue switch
        {
            PlacementIssue.OutsideRoom => "Oda dışına çıkamaz",
            PlacementIssue.Overlap => "Başka bir eşyayla çakışıyor",
            PlacementIssue.BlocksDoor => "Kapıyı kapatıyor",
            PlacementIssue.WrongRoom => "Bu eşya bu odaya uymuyor",
            PlacementIssue.Locked => "Bu eşya mağazada kilitli",
            PlacementIssue.NoWall => "Duvara sığmıyor",
            PlacementIssue.WallBusy => "Duvarda yer yok",
            PlacementIssue.RoomFull => "Odada daha fazla yer yok (en çok " + MaxPerRoom + " eşya)",
            PlacementIssue.UnknownItem => "Bilinmeyen eşya",
            _ => ""
        };
    }
}
