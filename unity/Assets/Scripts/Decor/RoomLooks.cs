using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace BizimKedimiz.Decor
{
    /// <summary>
    /// Odaların duvar/zemin/dış fon kaydı. Eşya düzeniyle aynı yerde tutulur: <c>rooms/{oda}/roomLayouts/{alan}/look</c>
    /// (eski uygulamanın şeması). Ortak 3B ev açıkken ortak evde (<c>worlds/{kod}/home</c>), değilse cihazdaki yerel evde.
    /// Düzenleyicideki değişiklikler "Bitti" denene kadar taslak olarak kalır.
    /// </summary>
    public static class RoomLooks
    {
        public readonly struct Source
        {
            public readonly IHouseDatabase Database;
            public readonly string RoomPath, UserId;
            public readonly bool Shared;

            public Source(IHouseDatabase database, string roomPath, string userId, bool shared)
            {
                Database = database;
                RoomPath = roomPath;
                UserId = userId;
                Shared = shared;
            }
        }

        /// <summary>Ana menü (ortak ev bağlantısı) bağlar; yoksa yerel ev kullanılır.</summary>
        public static Func<Source?> Resolver { get; set; }

        private static IHouseDatabase database;
        private static string roomPath, userId;
        private static IDisposable watch;
        private static readonly Dictionary<string, RoomLook> saved = new();
        private static readonly Dictionary<string, long> revisions = new();
        private static readonly Dictionary<string, RoomLook> drafts = new();

        public static event Action Changed;
        public static bool Shared { get; private set; }
        /// <summary>Kaydın yeri (taslakların başka bir eve uygulanmaması için).</summary>
        public static string Scope => roomPath ?? "";
        public static bool HasDrafts => drafts.Count > 0;
        public static IReadOnlyDictionary<string, RoomLook> Drafts => drafts;
        public static IReadOnlyDictionary<string, RoomLook> AllSaved => saved;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        private static void Reset()
        {
            watch?.Dispose();
            watch = null;
            database = null;
            roomPath = userId = null;
            Resolver = null;
            saved.Clear();
            revisions.Clear();
            drafts.Clear();
            Changed = null;
            Shared = false;
        }

        /// <summary>Kaynağı (yerel/ortak) gerektiğinde değiştirir; her karede çağrılabilir.</summary>
        public static void Tick()
        {
            Source? resolved = null;
            try { resolved = Resolver?.Invoke(); }
            catch (Exception error) { Debug.LogWarning("Oda görünümü kaynağı bulunamadı: " + error.Message); }
            var next = resolved ?? new Source(PantryAccess.LocalDatabase, "rooms/" + LocalPantryDatabase.RoomId,
                LocalPantryDatabase.UserId, false);
            if (next.Database == null || ReferenceEquals(next.Database, database) && next.RoomPath == roomPath) return;
            watch?.Dispose();
            database = next.Database;
            roomPath = next.RoomPath;
            userId = next.UserId;
            Shared = next.Shared;
            saved.Clear();
            revisions.Clear();
            drafts.Clear();
            var path = roomPath;
            watch = database.Watch(roomPath + "/roomLayouts", value =>
            {
                if (path != roomPath) return;
                Receive(value);
            }, error => Debug.LogWarning("Oda görünümleri okunamadı: " + error));
            Changed?.Invoke();
        }

        private static void Receive(JToken value)
        {
            var next = new Dictionary<string, RoomLook>();
            revisions.Clear();
            foreach (var (room, layout) in HouseJson.Entries(value))
            {
                if (layout is not JObject obj) continue;
                revisions[room] = obj["revision"]?.Type == JTokenType.Integer ? (long)obj["revision"] : 0;
                var look = Parse(obj["look"]);
                if (look != null) next[room] = look;
            }
            if (next.Count == saved.Count && next.All(pair => saved.TryGetValue(pair.Key, out var old) && old.SameAs(pair.Value)))
                return;
            saved.Clear();
            foreach (var pair in next) saved[pair.Key] = pair.Value;
            Changed?.Invoke();
        }

        public static RoomLook Parse(JToken look) => look is JObject obj
            ? RoomLook.Sanitize((string)obj["wallpaper"], (string)obj["wall"], (string)obj["floor"], (string)obj["floorColor"], (string)obj["background"])
            : null;

        public static Dictionary<string, object> ToDatabase(RoomLook look) => new()
        {
            ["wallpaper"] = look.wallpaper, ["wall"] = look.wall, ["floor"] = look.floor,
            ["floorColor"] = look.floorColor, ["background"] = look.background
        };

        public static RoomLook Saved(string room) => room != null && saved.TryGetValue(room, out var look) ? look : null;

        /// <summary>Villada çizilecek/düzenleyicide gösterilecek değer (taslak öncelikli; ikisi de yoksa null = evin kendi kaplaması).</summary>
        public static RoomLook Current(string room) =>
            room != null && drafts.TryGetValue(room, out var draft) ? draft : Saved(room);

        public static bool IsDraft(string room) => room != null && drafts.ContainsKey(room);

        /// <summary>Taslak kaplama; null verilirse oda evin kendi kaplamasına döner.</summary>
        public static void SetDraft(string room, RoomLook look)
        {
            if (string.IsNullOrEmpty(room)) return;
            drafts[room] = look?.Clone();
            Changed?.Invoke();
        }

        public static void RestoreDrafts(IEnumerable<KeyValuePair<string, RoomLook>> values)
        {
            foreach (var (room, look) in values)
                if (!string.IsNullOrEmpty(room)) drafts[room] = look?.Clone();
            Changed?.Invoke();
        }

        public static void DiscardDrafts()
        {
            if (drafts.Count == 0) return;
            drafts.Clear();
            Changed?.Invoke();
        }

        /// <summary>Değişen taslakları tek yamada yazar. Başarısız olursa taslaklar korunur ve hata fırlar.</summary>
        public static async Task CommitDrafts()
        {
            Tick();
            if (drafts.Count == 0 || database == null) return;
            var patch = new Dictionary<string, object>();
            foreach (var (room, draft) in drafts)
            {
                var value = draft ?? DecorCatalog.ResetValue(room);
                var before = Saved(room);
                if (value == null && before == null || value != null && value.SameAs(before)) continue;
                var key = "roomLayouts/" + room;
                patch[key + "/look"] = value == null ? null : ToDatabase(value);
                patch[key + "/revision"] = (revisions.TryGetValue(room, out var revision) ? revision : 0) + 1;
                patch[key + "/uid"] = userId;
                patch[key + "/at"] = HouseJson.Timestamp;
            }
            if (patch.Count > 0) await database.Update(roomPath, patch);
            foreach (var (room, draft) in drafts.ToArray())
            {
                var value = draft ?? DecorCatalog.ResetValue(room);
                if (value == null) saved.Remove(room);
                else saved[room] = value.Clone();
            }
            drafts.Clear();
            Changed?.Invoke();
        }
    }
}
