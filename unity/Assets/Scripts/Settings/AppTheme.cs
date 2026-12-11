using System;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    /// <summary>
    /// Menü temaları (eski uygulamanın src/themes.js'i). Tema bu cihaza özeldir, partnerin görünümünü değiştirmez.
    /// Kök öğeye <c>theme-&lt;id&gt;</c> sınıfı eklenir; renkler Resources/MenuThemes.uss'teki sınıf bazlı
    /// geçersiz kılmalardan gelir (unity/Tools/make_menu_themes.py ile üretilir).
    /// </summary>
    public static class AppTheme
    {
        public const string Default = "pamuk";
        private const string Key = "unity-theme";
        public const string ReduceMotionClass = "reduce-motion";

        public sealed class Theme
        {
            public readonly string Id, Name, Page, Card, Text, Accent, Ink;

            public Theme(string id, string name, string page, string card, string text, string accent, string ink)
            {
                Id = id;
                Name = name;
                Page = page;
                Card = card;
                Text = text;
                Accent = accent;
                Ink = ink;
            }
        }

        public static readonly Theme[] All =
        {
            new("pamuk", "Pamuk", "#f8f1ea", "#fffaf6", "#5b4537", "#c46a74", "#94434e"),
            new("bahce", "Bahçe", "#eef3e6", "#fcfff8", "#284634", "#5f9472", "#386447"),
            new("gece", "Gece Masalı", "#1e2440", "#2c3459", "#e9e4f7", "#f6d77a", "#f6d77a"),
            new("seftali", "Şeftali Gün Batımı", "#ffe2c7", "#fff6ef", "#58362d", "#e0704f", "#933e29"),
            new("lavanta", "Lavanta Bulut", "#f1edfa", "#fdfaff", "#49375d", "#8a6fd1", "#7051b2"),
        };

        public static event Action Changed;

        /// <summary>Bilinmeyen kimlikleri varsayılana, eski adları (rose/sage/blue) yeni temalara çevirir.</summary>
        public static string Normalize(string id)
        {
            foreach (var theme in All)
                if (theme.Id == id) return id;
            return id switch { "rose" => "pamuk", "sage" => "bahce", "blue" => "lavanta", _ => Default };
        }

        public static string Current => Normalize(PlayerPrefs.GetString(Key, Default));

        public static Theme Find(string id)
        {
            id = Normalize(id);
            foreach (var theme in All)
                if (theme.Id == id) return theme;
            return All[0];
        }

        public static void Set(string id)
        {
            id = Normalize(id);
            if (id == Current) return;
            PlayerPrefs.SetString(Key, id);
            PlayerPrefs.Save();
            Changed?.Invoke();
        }

        /// <summary>Kök öğenin tema ve hareket sınıflarını güncel tercihe göre ayarlar.</summary>
        public static void Apply(VisualElement root)
        {
            if (root == null) return;
            var current = Current;
            foreach (var theme in All)
                root.EnableInClassList("theme-" + theme.Id, theme.Id == current);
            root.EnableInClassList(ReduceMotionClass, MotionSettings.Reduced);
        }

        public static Color Parse(string hex) => ColorUtility.TryParseHtmlString(hex, out var colour) ? colour : Color.magenta;
    }
}
