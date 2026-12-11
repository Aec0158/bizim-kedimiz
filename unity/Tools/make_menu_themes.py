#!/usr/bin/env python3
"""Menü temaları (Pamuk, Bahçe, Gece Masalı, Şeftali Gün Batımı, Lavanta Bulut) için USS üretir.

GameMenus.uss ve HomeHud.uss içindeki her renk bildirimini Pamuk paletindeki rolüne (zemin, kart, yazı,
ikincil yazı, vurgu, mürekkep, çizgi, yumuşak zemin…) eşler ve diğer temalar için aynı seçiciyi
`.theme-<id>` ile önekleyen geçersiz kılmalar yazar. Ayrıca `.reduce-motion` altında geçişleri sıfırlar.
USS'te değişken kullanmak bu dosyaları baştan yazmayı gerektirirdi; üretilen dosya onları değiştirmez.

Kullanım (unity/ klasöründen):  python3 Tools/make_menu_themes.py
Renkler eski uygulamanın src/themes.js dosyasından alınmıştır. Menü USS'i değişince yeniden çalıştır.
"""
import colorsys
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]
SOURCES = [ROOT / "Assets/Resources/GameMenus.uss", ROOT / "Assets/Resources/HomeHud.uss"]
OUTPUT = ROOT / "Assets/Resources/MenuThemes.uss"

# src/themes.js: bg, text, muted, accent, ink(accent-ink), card; soft/line/on-accent/strong as in themeVariables().
THEMES = {
    "bahce": dict(bg="#eef3e6", text="#284634", muted="#496450", accent="#5f9472", ink="#386447", card="#fcfff8",
                  soft="#e3ecd9", line="#cddbc6", on="#ffffff", strong="#386447", dark=False),
    "gece": dict(bg="#1e2440", text="#e9e4f7", muted="#c6c1d9", accent="#f6d77a", ink="#f6d77a", card="#2c3459",
                 soft="#343e65", line="#566083", on="#1e2440", strong="#f6d77a", dark=True),
    "seftali": dict(bg="#ffe2c7", text="#58362d", muted="#634035", accent="#e0704f", ink="#933e29", card="#fff6ef",
                    soft="#ffeadb", line="#efc7b5", on="#ffffff", strong="#933e29", dark=False),
    "lavanta": dict(bg="#f1edfa", text="#49375d", muted="#685578", accent="#8a6fd1", ink="#7051b2", card="#fdfaff",
                    soft="#ebe5f7", line="#d9d0ea", on="#ffffff", strong="#7051b2", dark=False),
}

# Pamuk (varsayılan) paletindeki sabit roller.
PAMUK = {
    "#f8f1ea": "bg", "#fffaf6": "card", "#fffdfb": "card", "#5b4537": "text", "#4c3a30": "text",
    "#725a4b": "muted", "#8a7466": "muted", "#9a8577": "muted", "#c46a74": "accent", "#94434e": "ink",
    "#7a3540": "ink",
}
PAMUK_LIGHTNESS = {"card": .98, "bg": .945, "soft": .92, "line": .87, "muted": .37, "text": .29}
COLOR_PROPS = ("color", "background-color", "border-color", "border-top-color", "border-bottom-color",
               "border-left-color", "border-right-color", "-unity-background-image-tint-color",
               "-unity-text-outline-color")
COLOR = re.compile(r"#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\([^)]*\)")


def parse(value):
    value = value.strip().lower()
    if value.startswith("#"):
        h = value[1:]
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)), 1.0
    parts = [p.strip() for p in value[value.index("(") + 1:-1].split(",")]
    return tuple(int(float(p)) for p in parts[:3]), float(parts[3]) if len(parts) > 3 else 1.0


def hexcode(rgb):
    return "#%02x%02x%02x" % tuple(max(0, min(255, round(c))) for c in rgb)


def mix(a, b, t):
    a, b = parse(a)[0], parse(b)[0]
    return hexcode(tuple(x + (y - x) * t for x, y in zip(a, b)))


def fmt(rgb_hex, alpha):
    if alpha >= .999:
        return rgb_hex
    r, g, b = parse(rgb_hex)[0]
    return f"rgba({r}, {g}, {b}, {alpha:g})"


def role_of(rgb, prop):
    code = hexcode(rgb)
    if code in PAMUK:
        return PAMUK[code]
    if code == "#ffffff":
        return "card" if prop == "background-color" else "on"
    h, l, s = colorsys.rgb_to_hls(*(c / 255 for c in rgb))
    hue = h * 360
    if s < .42 and (hue < 45 or hue > 330) and l > .2:
        # Sıcak nötrler: en yakın açıklıktaki role.
        return min(PAMUK_LIGHTNESS, key=lambda k: abs(PAMUK_LIGHTNESS[k] - l))
    if (hue > 330 or hue < 12) and s >= .42:
        # Vurgunun pembe tonları.
        return "accentSoft" if l > .86 else "accentLine" if l > .6 else "ink"
    return None


def theme_value(theme, role):
    if role == "accentSoft":
        return mix(theme["card"], theme["accent"], .16)
    if role == "accentLine":
        return mix(theme["line"], theme["accent"], .45)
    if role == "ink":
        return theme["strong"]
    return theme[role]


def map_color(theme, raw, prop):
    rgb, alpha = parse(raw)
    if alpha == 0:
        return None
    role = role_of(rgb, prop)
    if role:
        return fmt(theme_value(theme, role), alpha)
    if theme["dark"]:
        h, l, s = colorsys.rgb_to_hls(*(c / 255 for c in rgb))
        if prop == "background-color" and l > .7:
            return fmt(mix(hexcode(rgb), theme["soft"], .82), alpha)
        if prop.startswith("border") and l > .7:
            return fmt(mix(hexcode(rgb), theme["line"], .7), alpha)
        if prop == "color" and l < .4:
            return fmt(theme["text"], alpha)
    return None


def rules(text):
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    for match in re.finditer(r"([^{}]+)\{([^{}]*)\}", text):
        selectors = [" ".join(s.split()) for s in match.group(1).split(",") if s.strip()]
        declarations = [d.strip() for d in match.group(2).split(";") if ":" in d]
        yield selectors, [(d.split(":", 1)[0].strip(), d.split(":", 1)[1].strip()) for d in declarations]


def prefixed(prefix, selectors):
    return ",\n".join(f".{prefix} {s}" for s in selectors)


def main():
    parsed = [(path.name, list(rules(path.read_text(encoding="utf-8")))) for path in SOURCES]
    out = ["/* ÜRETİLDİ: unity/Tools/make_menu_themes.py — elle düzenleme, betiği çalıştır.",
           "   Kök öğedeki .theme-<id> sınıfı menü ve ev kartı renklerini değiştirir; Pamuk varsayılandır. */", ""]
    for name, theme in THEMES.items():
        out.append(f"/* ---------- {name} ---------- */")
        for source, items in parsed:
            for selectors, declarations in items:
                changed = []
                for prop, value in declarations:
                    if prop not in COLOR_PROPS:
                        continue
                    colors = COLOR.findall(value)
                    if len(colors) != 1:
                        continue
                    # Eşlenmeyen renkler de aynen kopyalanır: önek bütün kopyaların özgüllüğünü eşit artırır,
                    # böylece kurallar arasındaki öncelik özgün dosyadakiyle aynı kalır.
                    mapped = map_color(theme, colors[0], prop) or colors[0]
                    changed.append(f"    {prop}: {value.replace(colors[0], mapped)};")
                if changed:
                    out.append(prefixed("theme-" + name, selectors) + " {")
                    out.extend(changed)
                    out.append("}")
        # Kök sayfa zemini: desenin rengi de temaya uysun.
        out.append(f".theme-{name} #menu-page {{")
        out.append(f"    -unity-background-image-tint-color: {theme['accent']};")
        out.append("}")
        out.append("")

    out.append("/* ---------- Hareketi azalt ---------- */")
    for source, items in parsed:
        for selectors, declarations in items:
            if any(p.startswith("transition") for p, _ in declarations):
                out.append(prefixed("reduce-motion", selectors) + " {")
                out.append("    transition-duration: 0s;")
                out.append("}")
    OUTPUT.write_text("\n".join(out) + "\n", encoding="utf-8")
    print(f"{OUTPUT.relative_to(ROOT)} yazıldı ({len(out)} satır).")


if __name__ == "__main__":
    main()
