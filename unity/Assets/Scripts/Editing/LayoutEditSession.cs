using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace BizimKedimiz.Editing
{
    /// <summary>
    /// Düzenleme oturumunun saf mantığı: çalışma kopyası, çakışma denetimi, geri al (10 işlem), kaydet.
    /// Sahneden bağımsızdır, EditMode testlerinde doğrudan sınanır.
    /// </summary>
    public sealed class LayoutEditSession
    {
        public const int UndoLimit = 10;

        private readonly List<PlacedItem> items;
        private readonly Dictionary<string, PlacedItem> baseline;
        private readonly Stack<List<PlacedItem>> undo = new();
        private readonly IReadOnlyList<PlacementRoom> rooms;
        private readonly IReadOnlyList<Opening> openings;

        private readonly ILayoutStoreFeedback feedback;

        public LayoutEditSession(ILayoutStore store, IReadOnlyList<PlacementRoom> rooms, IReadOnlyList<Opening> openings = null)
            : this(store.Current, rooms, openings)
        {
            feedback = store as ILayoutStoreFeedback;
        }

        public LayoutEditSession(IEnumerable<PlacedItem> source, IReadOnlyList<PlacementRoom> rooms, IReadOnlyList<Opening> openings = null)
        {
            items = source.Select(LocalLayoutStore.Clone).ToList();
            baseline = items.ToDictionary(i => i.id, LocalLayoutStore.Clone);
            this.rooms = rooms;
            this.openings = openings ?? Array.Empty<Opening>();
        }

        /// <summary>Sürüklerken kullanılan ızgara adımı (metre).</summary>
        public float Step { get; set; } = Placement.Grid;

        public IReadOnlyList<PlacedItem> Items => items;
        public IReadOnlyList<PlacementRoom> Rooms => rooms;
        public IReadOnlyList<Opening> Openings => openings;
        public int UndoDepth => undo.Count;
        public bool CanUndo => undo.Count > 0;
        public PlacedItem Get(string id) => items.FirstOrDefault(i => i.id == id);
        public PlacementRoom Room(string id) => rooms.FirstOrDefault(r => r.id == id);

        public PlacementRoom RoomAt(Vector2 point, int level) =>
            rooms.FirstOrDefault(r => r.level == level && r.Contains(point));

        public bool IsDirty => items.Count != baseline.Count || items.Any(i => !baseline.TryGetValue(i.id, out var b) || !Same(i, b));

        public PlacementIssue Check(PlacedItem item) =>
            Placement.Check(item, ItemCatalog.Get(item.product), Room(item.room), items, openings);

        public void Checkpoint()
        {
            undo.Push(items.Select(LocalLayoutStore.Clone).ToList());
            if (undo.Count > UndoLimit)
            {
                var kept = undo.Reverse().Skip(undo.Count - UndoLimit).ToList();
                undo.Clear();
                foreach (var s in kept)
                    undo.Push(s);
            }
        }

        public bool Undo()
        {
            if (undo.Count == 0)
                return false;
            items.Clear();
            items.AddRange(undo.Pop());
            return true;
        }

        public static string NewId() => "u" + Guid.NewGuid().ToString("N").Substring(0, 10);

        /// <summary>Katalogdan yeni eşya ekler: istenen noktaya en yakın boş yere yerleşir.</summary>
        public PlacementIssue TryAdd(ItemDef def, string roomId, Vector2 near, out PlacedItem result) =>
            TryAdd(def, roomId, near, out result, true);

        public PlacementIssue TryAdd(ItemDef def, string roomId, Vector2 near, out PlacedItem result, bool checkpoint,
            PlacedItem template = null)
        {
            result = null;
            var room = Room(roomId);
            if (def == null)
                return PlacementIssue.UnknownItem;
            if (room == null)
                return PlacementIssue.OutsideRoom;
            if (def.Locked)
                return PlacementIssue.Locked;
            if (!ItemCatalog.AllowedIn(def, room.id, room.outdoor))
                return PlacementIssue.WrongRoom;
            if (items.Count(i => i.room == room.id) >= Placement.MaxPerRoom)
                return PlacementIssue.RoomFull;

            var blueprint = new PlacedItem
            {
                id = NewId(), product = def.id, room = room.id,
                color = template != null ? template.color : !string.IsNullOrEmpty(def.tint) && def.colorable ? def.tint : null,
                rotY = template != null && !def.IsWall ? template.rotY : 0,
                art = template?.art
            };
            var found = def.IsWall ? FindWallSpot(def, room, near, blueprint) : FindFloorSpot(def, room, near, blueprint);
            if (found == null)
                return def.IsWall ? PlacementIssue.WallBusy : PlacementIssue.OutsideRoom;
            if (checkpoint)
                Checkpoint();
            items.Add(found);
            result = found;
            return PlacementIssue.None;
        }

        private PlacedItem FindFloorSpot(ItemDef def, PlacementRoom room, Vector2 near, PlacedItem item)
        {
            var origin = Placement.Snap(near);
            for (var ring = 0; ring <= 80; ring++)
                for (var dx = -ring; dx <= ring; dx++)
                    for (var dz = -ring; dz <= ring; dz++)
                    {
                        if (Mathf.Max(Mathf.Abs(dx), Mathf.Abs(dz)) != ring)
                            continue;
                        item.x = origin.x + dx * Placement.Grid;
                        item.z = origin.y + dz * Placement.Grid;
                        if (Placement.Check(item, def, room, items, openings) == PlacementIssue.None)
                            return item;
                    }
            return null;
        }

        private PlacedItem FindWallSpot(ItemDef def, PlacementRoom room, Vector2 near, PlacedItem item)
        {
            var candidates = new List<(float distance, WallFrame frame, float t)>();
            for (var e = 0; e < room.polygon.Length; e++)
            {
                if (!Placement.Wall(room, e, out var frame) || frame.length < def.w + .1f ||
                    (!string.IsNullOrEmpty(def.windowWall) && def.windowWall != frame.id))
                    continue;
                for (var t = def.w / 2 + .05f; t <= frame.length - def.w / 2 - .05f + 1e-4f; t += Placement.Grid)
                    candidates.Add(((frame.PointAt(t) - near).sqrMagnitude, frame, t));
            }
            foreach (var c in candidates.OrderBy(c => c.distance))
            {
                Placement.Wallize(item, c.frame, c.t, def);
                if (Placement.Check(item, def, room, items, openings) == PlacementIssue.None)
                    return item;
            }
            return null;
        }

        /// <summary>Parmak/imleç dünya noktasına göre aday konumu üretir (uygulamaz). Sorun yoksa None.</summary>
        public PlacementIssue Candidate(string id, Vector2 pointer, int level, out PlacedItem candidate)
        {
            candidate = null;
            var current = Get(id);
            var def = current == null ? null : ItemCatalog.Get(current.product);
            if (def == null)
                return PlacementIssue.UnknownItem;
            var room = RoomAt(pointer, level) ?? Room(current.room);
            if (room == null)
                return PlacementIssue.OutsideRoom;
            if (!string.IsNullOrEmpty(def.windowWall)) room = Room(current.room);
            candidate = LocalLayoutStore.Clone(current);
            candidate.room = room.id;
            if (def.IsWall)
            {
                if (room.outdoor || !Placement.SnapToWall(room, pointer, def.w, out var frame, out var t, def.windowWall, Step))
                    return PlacementIssue.NoWall;
                Placement.Wallize(candidate, frame, t, def);
            }
            else
            {
                var p = Placement.Snap(pointer, Step);
                candidate.x = p.x;
                candidate.z = p.y;
                if (current.room != candidate.room)
                {
                    var step = feedback?.RotationStep(candidate.room) ?? 45f;
                    candidate.rotY = Mathf.Repeat(Mathf.Floor(candidate.rotY / step + .5f) * step, 360f);
                }
            }
            return Check(candidate);
        }

        /// <summary>Aday geçerliyse uygular. Sürükleme sırasında sadece geçerli konumlar uygulanır.</summary>
        public void Apply(PlacedItem candidate)
        {
            var index = items.FindIndex(i => i.id == candidate.id);
            if (index >= 0)
                items[index] = LocalLayoutStore.Clone(candidate);
        }

        public PlacementIssue Move(string id, Vector2 pointer, int level, bool checkpoint = true)
        {
            var issue = Candidate(id, pointer, level, out var candidate);
            if (issue != PlacementIssue.None)
                return issue;
            if (checkpoint)
                Checkpoint();
            Apply(candidate);
            return issue;
        }

        public PlacementIssue Rotate(string id)
        {
            var item = Get(id);
            var def = item == null ? null : ItemCatalog.Get(item.product);
            if (def == null)
                return PlacementIssue.UnknownItem;
            if (def.IsWall)
                return PlacementIssue.NoWall;
            var turned = LocalLayoutStore.Clone(item);
            turned.rotY = Mathf.Repeat(item.rotY + (feedback?.RotationStep(item.room) ?? 45f), 360f);
            var issue = Check(turned);
            if (issue != PlacementIssue.None)
                return issue;
            Checkpoint();
            Apply(turned);
            return issue;
        }

        public bool SetColor(string id, string color) => SetColor(id, color, true);

        public bool SetColor(string id, string color, bool checkpoint)
        {
            var item = Get(id);
            if (item == null || item.color == color)
                return false;
            if (checkpoint)
                Checkpoint();
            item.color = color;
            return true;
        }

        /// <summary>Tablonun eserini değiştirir.</summary>
        public bool SetArt(string id, string art, bool checkpoint = true)
        {
            var item = Get(id);
            if (item == null || item.art == art)
                return false;
            if (checkpoint)
                Checkpoint();
            item.art = art;
            return true;
        }

        /// <summary>
        /// Eşyanın bir kopyasını (renk, dönüş ve tablo eseri korunarak) aynı odada en yakın boş yere koyar.
        /// </summary>
        public PlacementIssue Duplicate(string id, out PlacedItem copy)
        {
            copy = null;
            var source = Get(id);
            var def = source == null ? null : ItemCatalog.Get(source.product);
            if (def == null)
                return PlacementIssue.UnknownItem;
            var room = Room(source.room);
            if (room == null)
                return PlacementIssue.OutsideRoom;
            // Yanına koymayı dene; olmazsa en yakın boş yer aranır.
            var side = Quaternion.Euler(0, source.rotY, 0) * Vector3.right;
            var near = new Vector2(source.x, source.z) + new Vector2(side.x, side.z) * (def.w + .1f);
            return TryAdd(def, room.id, near, out copy, true, source);
        }

        /// <summary>Çalışma kopyasını verilen düzenle değiştirir (taslak kurtarma, koleksiyon). Geri alınabilir.</summary>
        public void Replace(IEnumerable<PlacedItem> next)
        {
            Checkpoint();
            items.Clear();
            items.AddRange(next.Where(i => i != null && !string.IsNullOrEmpty(i.id)).Select(LocalLayoutStore.Clone));
        }

        public bool Remove(string id)
        {
            var index = items.FindIndex(i => i.id == id);
            if (index < 0)
                return false;
            Checkpoint();
            items.RemoveAt(index);
            return true;
        }

        /// <summary>Çalışma kopyasını depoya yazar (yalnızca değişenler).</summary>
        public int Commit(ILayoutStore store)
        {
            var changes = new Dictionary<string, PlacedItem>();
            foreach (var id in baseline.Keys.Where(id => items.All(i => i.id != id)))
                changes[id] = null;
            var latest = store.Current.ToDictionary(item => item.id);
            foreach (var item in items)
            {
                if (!baseline.TryGetValue(item.id, out var before))
                    changes[item.id] = item;
                else if (latest.TryGetValue(item.id, out var remote) && !Same(item, before))
                    changes[item.id] = Merge(item, before, remote);
            }
            if (changes.Count > 0)
            {
                if (store is ILayoutBatchStore batch) batch.Apply(changes);
                else foreach (var (id, item) in changes)
                {
                    if (item == null) store.Remove(id);
                    else store.Upsert(item);
                }
            }
            baseline.Clear();
            foreach (var i in items)
                baseline[i.id] = LocalLayoutStore.Clone(i);
            undo.Clear();
            return changes.Count;
        }

        private static PlacedItem Merge(PlacedItem item, PlacedItem before, PlacedItem remote)
        {
            var merged = LocalLayoutStore.Clone(item);
            if (item.room == before.room && item.x == before.x && item.z == before.z && item.wall == before.wall)
            {
                merged.room = remote.room;
                merged.x = remote.x;
                merged.z = remote.z;
                merged.wall = remote.wall;
            }
            if (item.rotY == before.rotY && item.wall == before.wall && merged.wall == remote.wall)
                merged.rotY = remote.rotY;
            if (item.color == before.color)
                merged.color = remote.color;
            if (item.art == before.art)
                merged.art = remote.art;
            return merged;
        }

        public static bool Same(PlacedItem a, PlacedItem b) =>
            a.product == b.product && a.room == b.room && Mathf.Approximately(a.x, b.x) && Mathf.Approximately(a.z, b.z) &&
            Mathf.Approximately(a.rotY, b.rotY) && (a.wall ?? "") == (b.wall ?? "") && (a.color ?? "") == (b.color ?? "") &&
            (a.art ?? "") == (b.art ?? "");
    }
}
