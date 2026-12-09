using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    // Shared building blocks that recreate the original app's look: pill tabs, icon rows, chips and back headers.
    internal sealed partial class GameMenus
    {
        private static readonly Dictionary<string, Texture2D> Icons = new();

        internal static Texture2D IconTexture(string name)
        {
            if (!Icons.TryGetValue(name, out var texture))
            {
                texture = Resources.Load<Texture2D>("MenuIcons/" + name);
                if (texture == null) Debug.LogWarning($"Menü simgesi bulunamadı: {name}");
                Icons[name] = texture;
            }
            return texture;
        }

        /// <summary>A tintable Phosphor icon (white PNG, coloured through USS).</summary>
        internal static VisualElement Icon(string name, string style = "menu-icon")
        {
            var icon = new VisualElement { pickingMode = PickingMode.Ignore };
            icon.AddToClassList("menu-icon");
            if (style != "menu-icon") icon.AddToClassList(style);
            icon.style.backgroundImage = IconTexture("icon-" + name);
            return icon;
        }

        /// <summary>Full-colour illustration such as the arcade game marks.</summary>
        private static VisualElement Art(string name, string style)
        {
            var art = new VisualElement { pickingMode = PickingMode.Ignore };
            art.AddToClassList(style);
            art.style.backgroundImage = IconTexture(name);
            return art;
        }

        private static Button IconButton(string text, string icon, Action action, string style = "menu-primary")
        {
            var button = ActionButton("", action, style);
            button.AddToClassList("menu-icon-button");
            button.Add(Icon(icon, "menu-button-icon"));
            if (!string.IsNullOrEmpty(text))
                button.Add(Text(text, "menu-button-label"));
            return button;
        }

        /// <summary>Segmented pill tabs like "Günün sorusu · Planlarımız · Günlük".</summary>
        private VisualElement Pills(IReadOnlyList<string> labels, int selected, Action<int> picked,
            IReadOnlyList<string> icons = null, VisualElement parent = null)
        {
            var row = new VisualElement();
            row.AddToClassList("menu-pills");
            for (var i = 0; i < labels.Count; i++)
            {
                var index = i;
                var pill = icons?[i] != null
                    ? IconButton(labels[i], icons[i], () => picked(index), "menu-pill")
                    : ActionButton(labels[i], () => picked(index), "menu-pill");
                pill.EnableInClassList("menu-pill-selected", i == selected);
                pill.EnableInClassList("menu-pill-first", i == 0);
                pill.EnableInClassList("menu-pill-last", i == labels.Count - 1);
                row.Add(pill);
            }
            (parent ?? content).Add(row);
            return row;
        }

        /// <summary>Horizontally scrolling category pills (shop).</summary>
        private VisualElement ScrollPills(IReadOnlyList<string> labels, int selected, Action<int> picked)
        {
            var strip = new ScrollView(ScrollViewMode.Horizontal);
            strip.AddToClassList("menu-pill-strip");
            strip.horizontalScrollerVisibility = ScrollerVisibility.Hidden;
            strip.verticalScrollerVisibility = ScrollerVisibility.Hidden;
            for (var i = 0; i < labels.Count; i++)
            {
                var index = i;
                var pill = ActionButton(labels[i], () => picked(index), "menu-pill");
                pill.EnableInClassList("menu-pill-selected", i == selected);
                strip.Add(pill);
            }
            content.Add(strip);
            return strip;
        }

        /// <summary>A tappable card row with a round tinted icon, title, detail and chevron (Diğer menu).</summary>
        private Button ListRow(string icon, string tint, string heading, string detail, Action action, VisualElement parent = null)
        {
            var row = new Button(action);
            row.AddToClassList("menu-list-row");
            var badge = new VisualElement();
            badge.AddToClassList("menu-round-icon");
            badge.AddToClassList("tint-" + tint);
            badge.Add(Icon(icon, "menu-round-glyph"));
            row.Add(badge);
            var copy = new VisualElement();
            copy.AddToClassList("menu-list-copy");
            copy.Add(Text(heading, "menu-list-title"));
            if (!string.IsNullOrEmpty(detail)) copy.Add(Text(detail, "menu-list-detail"));
            row.Add(copy);
            row.Add(Icon("caret", "menu-list-caret"));
            (parent ?? content).Add(row);
            return row;
        }

        /// <summary>"← Başlık" header for nested pages, as in the original BackHeader.</summary>
        private void BackHeader(string heading, Action back)
        {
            var row = new VisualElement();
            row.AddToClassList("menu-back-header");
            var button = new Button(back) { tooltip = "Geri" };
            button.AddToClassList("menu-back-button");
            button.Add(Icon("back", "menu-back-glyph"));
            row.Add(button);
            row.Add(Text(heading, "menu-back-title"));
            content.Add(row);
        }

        private static VisualElement Chip(string text, string icon = null, string style = null)
        {
            var chip = new VisualElement();
            chip.AddToClassList("menu-chip");
            AddClasses(chip, style);
            if (icon != null) chip.Add(Icon(icon, "menu-chip-icon"));
            chip.Add(Text(text, "menu-chip-label"));
            return chip;
        }

        /// <summary>Small caps eyebrow + title, optional note on the right.</summary>
        private VisualElement Section(string eyebrow, string heading, string aside = null, VisualElement parent = null)
        {
            var block = new VisualElement();
            block.AddToClassList("menu-section");
            var copy = new VisualElement();
            copy.AddToClassList("menu-section-copy");
            if (eyebrow != null) copy.Add(Text(eyebrow.ToUpperInvariant(), "menu-eyebrow"));
            copy.Add(Text(heading, "menu-section-heading"));
            block.Add(copy);
            if (aside != null) block.Add(Text(aside, "menu-section-aside"));
            (parent ?? content).Add(block);
            return block;
        }

        private static VisualElement Avatar(string letter, string style = "menu-avatar")
        {
            var avatar = new VisualElement();
            AddClasses(avatar, style);
            avatar.Add(Text(letter, "menu-avatar-letter"));
            return avatar;
        }

        private static VisualElement Row(VisualElement parent = null, string style = "menu-row")
        {
            var row = new VisualElement();
            AddClasses(row, style);
            parent?.Add(row);
            return row;
        }

        private static void AddClasses(VisualElement element, string classes)
        {
            if (string.IsNullOrEmpty(classes)) return;
            foreach (var name in classes.Split(' ', StringSplitOptions.RemoveEmptyEntries))
                element.AddToClassList(name);
        }

        private string ProfileInitial() => cloud?.SignedIn == true ? Initial(MyName) : "B";

        private static string Initial(string name) =>
            string.IsNullOrWhiteSpace(name) ? "?" : name.Trim().Substring(0, 1).ToUpper(new System.Globalization.CultureInfo("tr-TR"));
    }
}
