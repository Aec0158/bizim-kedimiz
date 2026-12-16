using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using BizimKedimiz.Decor;
using UnityEngine;

namespace BizimKedimiz.Editing
{
    /// <summary>
    /// Kaydedilmeden kalan düzenleme taslağı (eski uygulamanın keepDraft/readDraft karşılığı). Yalnız eşya düzeni ve
    /// oda kaplamaları tutulur; hesap veya kimlik bilgisi tutulmaz. 30 gün sonra geçersiz olur.
    /// </summary>
    [Serializable]
    public sealed class LayoutDraft
    {
        public const long MaxAgeMs = 30L * 24 * 60 * 60 * 1000;

        [Serializable]
        public sealed class LookEntry
        {
            public string room;
            /// <summary>true = oda evin kendi kaplamasına dönecek (look kullanılmaz).</summary>
            public bool reset;
            public RoomLook look;
        }

        public long at;
        /// <summary>Taslağın ait olduğu ev (yerel/ortak ve oda kodu); başka bir eve uygulanmaz.</summary>
        public string scope;
        /// <summary>Taslak başlarken kayıtlı düzenin özeti. Değiştiyse taslak kendiliğinden uygulanmaz.</summary>
        public string baseHash;
        public List<PlacedItem> items = new();
        public List<LookEntry> looks = new();

        public bool Expired(long now) => at <= 0 || now - at > MaxAgeMs || at - now > 60_000;

        public IEnumerable<KeyValuePair<string, RoomLook>> Looks =>
            looks.Where(l => !string.IsNullOrEmpty(l.room))
                .Select(l => new KeyValuePair<string, RoomLook>(l.room, l.reset ? null : l.look));

        public static LayoutDraft Create(long now, string scope, string baseHash, IEnumerable<PlacedItem> items,
            IEnumerable<KeyValuePair<string, RoomLook>> looks) => new()
        {
            at = now,
            scope = scope,
            baseHash = baseHash,
            items = items.Select(LocalLayoutStore.Clone).ToList(),
            looks = looks.Select(pair => new LookEntry { room = pair.Key, reset = pair.Value == null, look = pair.Value?.Clone() }).ToList()
        };

        /// <summary>Düzenin ve kaplamaların sıradan bağımsız, kararlı özeti (FNV-1a).</summary>
        public static string Hash(IEnumerable<PlacedItem> items, IEnumerable<KeyValuePair<string, RoomLook>> looks)
        {
            var text = new StringBuilder();
            foreach (var i in items.Where(i => i != null).OrderBy(i => i.id, StringComparer.Ordinal))
                text.Append(i.id).Append('|').Append(i.product).Append('|').Append(i.room).Append('|')
                    .Append(Math.Round(i.x, 3).ToString(CultureInfo.InvariantCulture)).Append('|')
                    .Append(Math.Round(i.z, 3).ToString(CultureInfo.InvariantCulture)).Append('|')
                    .Append(Math.Round(i.rotY, 1).ToString(CultureInfo.InvariantCulture)).Append('|')
                    .Append(i.wall).Append('|').Append(i.color).Append('|').Append(i.art).Append('\n');
            foreach (var (room, look) in looks.Where(l => l.Value != null).OrderBy(l => l.Key, StringComparer.Ordinal))
                text.Append(room).Append(':').Append(look.wallpaper).Append(look.wall).Append(look.floor)
                    .Append(look.floorColor).Append(look.background).Append('\n');
            unchecked
            {
                ulong hash = 14695981039346656037;
                foreach (var c in text.ToString())
                    hash = (hash ^ c) * 1099511628211;
                return hash.ToString("x16");
            }
        }
    }

    /// <summary>Taslağı cihazda (PlayerPrefs) saklar.</summary>
    public static class LayoutDraftStore
    {
        private const string Key = "bizim-layout-draft-v1";

        public static long Now => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

        public static void Save(LayoutDraft draft)
        {
            try
            {
                PlayerPrefs.SetString(Key, JsonUtility.ToJson(draft));
                PlayerPrefs.Save();
            }
            catch (Exception error) { Debug.LogWarning("Düzen taslağı saklanamadı: " + error.Message); }
        }

        /// <summary>Geçerli taslak (yoksa ya da 30 günü geçtiyse null; süresi geçen silinir).</summary>
        public static LayoutDraft Load(long now)
        {
            try
            {
                var json = PlayerPrefs.GetString(Key, "");
                if (string.IsNullOrEmpty(json)) return null;
                var draft = JsonUtility.FromJson<LayoutDraft>(json);
                if (draft == null || draft.items == null || draft.Expired(now))
                {
                    Clear();
                    return null;
                }
                return draft;
            }
            catch (ArgumentException)
            {
                Clear();
                return null;
            }
        }

        public static void Clear()
        {
            if (!PlayerPrefs.HasKey(Key)) return;
            PlayerPrefs.DeleteKey(Key);
            PlayerPrefs.Save();
        }
    }
}
