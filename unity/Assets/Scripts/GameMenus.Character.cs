using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Human;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;
using Random = UnityEngine.Random;

namespace BizimKedimiz
{
    // Karakterim: gerçekçi insan karakteri düzenleyici. Eski uygulamadaki avatars/{uid} kaydını kullanır;
    // yeni ayrıntılar aynı kaydın "human" alanında durur.
    internal sealed partial class GameMenus
    {
        private VisualElement charEditor, charPanel, charTabs;
        private HumanStage charStage;
        private HumanLook charLook, charSaved;
        private int charTab;
        private IVisualElementScheduledItem charRebuild;
        private Label charStatus;
        private Button charFaceToggle;

        private static readonly string[] CharTabs =
            { "Hazır", "Vücut", "Yüz", "Gözler", "Burun", "Ağız", "Kulak", "Ten", "Saç", "Üst", "Alt", "Elbise", "Ayakkabı", "Aksesuar", "İfade" };

        private string MyUid => cloud?.SignedIn == true ? cloud.UserId : "local";

        public static event Action<string, HumanLook> CharacterSaved;

        private async Task<HumanLook> LoadCharacter(string uid)
        {
            try
            {
                var record = await HomeDb.Read($"{HomePath}/avatars/{uid}");
                return HumanLook.FromRecord(record);
            }
            catch (Exception error)
            {
                Debug.LogWarning("Karakter okunamadı: " + error.Message);
                return null;
            }
        }

        private async void ShowCharacter()
        {
            ResetContent();
            SetImmersive(true);
            HideHeading();
            charEditor = new VisualElement { name = "char-editor" };
            charEditor.styleSheets.Add(Resources.Load<StyleSheet>("Character"));
            page.Add(charEditor);
            CopySafePadding();

            var bar = new VisualElement();
            bar.AddToClassList("char-bar");
            var backButton = IconButton("Geri", "back", () => CloseCharacter(true), "char-back");
            bar.Add(backButton);
            var heading = new Label("Karakterim");
            heading.AddToClassList("char-title");
            bar.Add(heading);
            bar.Add(IconButton("", "wand", RandomizeCharacter, "char-icon-button"));
            var save = new Button(() => _ = SaveCharacter()) { text = "Kaydet" };
            save.AddToClassList("char-save");
            bar.Add(save);
            charEditor.Add(bar);

            var preview = new VisualElement { name = "char-preview" };
            preview.AddToClassList("char-preview");
            charEditor.Add(preview);
            var tools = new VisualElement();
            tools.AddToClassList("char-tools");
            charFaceToggle = new Button(() => { charStage?.SetFace(!charStage.FaceView); UpdateFaceToggle(); }) { text = "Yüz" };
            charFaceToggle.AddToClassList("char-tool");
            tools.Add(charFaceToggle);
            var wave = new Button(() => charStage?.Wave()) { text = "Selam ver" };
            wave.AddToClassList("char-tool");
            tools.Add(wave);
            preview.Add(tools);
            charStatus = new Label("Karakter hazırlanıyor…");
            charStatus.AddToClassList("char-status");
            preview.Add(charStatus);

            charTabs = new ScrollView(ScrollViewMode.Horizontal);
            charTabs.AddToClassList("char-tabs");
            ((ScrollView)charTabs).horizontalScrollerVisibility = ScrollerVisibility.Hidden;
            charEditor.Add(charTabs);
            charPanel = new ScrollView(ScrollViewMode.Vertical);
            charPanel.AddToClassList("char-panel");
            ((ScrollView)charPanel).verticalScrollerVisibility = ScrollerVisibility.Hidden;
            charEditor.Add(charPanel);

            charTab = 0;
            BuildCharTabs();
            try
            {
                await Task.Yield();
                await HumanData.WarmAsync();
                charLook = await LoadCharacter(MyUid) ?? HumanLook.Default(false);
                charSaved = charLook.Clone();
                if (charEditor?.panel == null) return;
                charStage = HumanStage.Create(preview);
                charStage.Show(charLook);
                charStatus.text = "";
                charStatus.style.display = DisplayStyle.None;
                ShowCharTab(0);
            }
            catch (Exception error)
            {
                Debug.LogException(error);
                if (charStatus != null) charStatus.text = "Karakter açılamadı: " + error.Message;
            }
        }

        private void CopySafePadding()
        {
            if (charEditor == null) return;
            charEditor.style.paddingLeft = safeArea.resolvedStyle.paddingLeft;
            charEditor.style.paddingRight = safeArea.resolvedStyle.paddingRight;
            charEditor.style.paddingTop = safeArea.resolvedStyle.paddingTop;
            charEditor.style.paddingBottom = safeArea.resolvedStyle.paddingBottom;
            charEditor.schedule.Execute(() =>
            {
                if (charEditor == null) return;
                charEditor.style.paddingTop = safeArea.resolvedStyle.paddingTop;
                charEditor.style.paddingBottom = safeArea.resolvedStyle.paddingBottom;
            }).Every(500);
        }

        private void UpdateFaceToggle()
        {
            if (charFaceToggle != null && charStage != null) charFaceToggle.text = charStage.FaceView ? "Tüm boy" : "Yüz";
        }

        private void CloseCharacter(bool backToSettings)
        {
            if (charEditor == null) return;
            charRebuild?.Pause();
            charEditor.RemoveFromHierarchy();
            charEditor = null;
            charStage = null;
            if (!backToSettings) return;
            ResetContent();
            ShowSettings();
        }

        private void BuildCharTabs()
        {
            charTabs.Clear();
            for (var i = 0; i < CharTabs.Length; i++)
            {
                var index = i;
                var tab = new Button(() => ShowCharTab(index)) { text = CharTabs[i] };
                tab.AddToClassList("char-tab");
                tab.EnableInClassList("char-tab-selected", i == charTab);
                charTabs.Add(tab);
            }
        }

        private void ShowCharTab(int index)
        {
            charTab = index;
            BuildCharTabs();
            charPanel.Clear();
            ((ScrollView)charPanel).scrollOffset = Vector2.zero;
            var look = charLook;
            if (look == null) return;
            switch (CharTabs[index])
            {
                case "Hazır": CharPresets(); break;
                case "Vücut":
                    CharGender();
                    CharSlider("Yaş", 0, 1, look.Age, v => look.Age = v, v => $"{Mathf.RoundToInt(25 + v * 39)}");
                    CharSlider("Boy", 0, 1, look.Height, v => look.Height = v, null);
                    CharSlider("Kilo", 0, 1, look.Weight, v => look.Weight = v, null);
                    CharSlider("Kas", 0, 1, look.Muscle, v => look.Muscle = v, null);
                    CharSlider("Vücut oranı", 0, 1, look.Proportions, v => look.Proportions = v, null);
                    if (!look.Male)
                    {
                        CharSlider("Göğüs", 0, 1, look.Cup, v => look.Cup = v, null);
                        CharSlider("Diklik", 0, 1, look.Firmness, v => look.Firmness = v, null);
                    }
                    CharSliders("body");
                    break;
                case "Yüz":
                    CharSection("Köken", "Yüz hatlarını karıştırır");
                    CharSlider("Afrika", 0, 1, look.African, v => look.African = v, null);
                    CharSlider("Asya", 0, 1, look.Asian, v => look.Asian = v, null);
                    CharSlider("Avrupa", 0, 1, look.Caucasian, v => look.Caucasian = v, null);
                    CharSection("Kafa şekli", null);
                    var shapes = HumanData.Catalog["headShapes"]!.Select(s => ((string)s["id"], (string)s["name"])).ToList();
                    CharChips(shapes, look.HeadShape, id => look.HeadShape = id);
                    CharSlider("Şekil etkisi", 0, 1, look.HeadShapeAmount, v => look.HeadShapeAmount = v, null);
                    CharSliders("head");
                    break;
                case "Gözler":
                    CharSection("Göz rengi", null);
                    CharSwatches(HumanLook.EyeColors.Select((id, i) => (id, HumanLook.EyeNames[i], EyeHex(id))).ToList(), look.Eyes, id => look.Eyes = id);
                    CharSliders("eyes");
                    CharSection("Kaş", null);
                    CharGrid(HumanData.Slot("eyebrows").ToList(), look.Brows, id => look.Brows = id, false);
                    CharSection("Kaş rengi", "Boşsa saç rengini kullanır");
                    CharSwatches(new[] { ("", "Saçla aynı", "") }.Concat(HumanLook.HairColors.Select(c => (c.Hex, c.Name, c.Hex))).ToList(), look.BrowColor, id => look.BrowColor = id);
                    CharSection("Kirpik", null);
                    CharGrid(HumanData.Slot("eyelashes").ToList(), look.Lashes, id => look.Lashes = id, false);
                    break;
                case "Burun": CharSliders("nose"); break;
                case "Ağız": CharSliders("mouth"); break;
                case "Kulak": CharSliders("ears"); break;
                case "Ten":
                    CharSection("Ten rengi", null);
                    CharSwatches(HumanLook.Skins.Select(s => (s.Id, s.Name, SkinHex(s.Id))).ToList(), look.Skin, id => look.Skin = id);
                    break;
                case "Saç":
                    CharSection("Saç rengi", null);
                    CharSwatches(HumanLook.HairColors.Select(c => (c.Hex, c.Name, c.Hex)).ToList(), look.HairColor, id => look.HairColor = id);
                    CharSection("Saç modeli", $"{HumanData.Slot("hair").Count()} model");
                    CharGrid(HumanData.Slot("hair").ToList(), look.Hair, id => look.Hair = id, true, "Kel");
                    if (look.Male)
                    {
                        CharSection("Sakal ve bıyık", null);
                        CharGrid(HumanData.Slot("beard").ToList(), look.Beard, id => look.Beard = id, true, "Sakalsız");
                    }
                    break;
                case "Üst": CharClothes("top", () => look.Top, id => { look.Top = id; look.Dress = ""; }, () => look.TopColor, c => look.TopColor = c, "Üstsüz"); break;
                case "Alt": CharClothes("bottom", () => look.Bottom, id => { look.Bottom = id; look.Dress = ""; }, () => look.BottomColor, c => look.BottomColor = c, null); break;
                case "Elbise":
                    CharText("Elbise ve takımlar üst ile altın yerini alır.");
                    CharClothes("dress", () => look.Dress, id => look.Dress = id, () => look.DressColor, c => look.DressColor = c, "Yok");
                    break;
                case "Ayakkabı": CharClothes("shoes", () => look.Shoes, id => look.Shoes = id, () => look.ShoesColor, c => look.ShoesColor = c, "Yalınayak"); break;
                case "Aksesuar":
                    CharSection("Şapka", null);
                    CharGrid(HumanData.Slot("hat").ToList(), look.Hat, id => look.Hat = id, true, "Şapkasız");
                    CharSection("Şapka rengi", null);
                    CharSwatches(HumanLook.ClothColors.Select(c => (c.Id, c.Name, c.Hex)).ToList(), look.HatColor, id => look.HatColor = id);
                    CharSection("Gözlük", null);
                    CharGrid(HumanData.Slot("glasses").ToList(), look.Glasses, id => look.Glasses = id, true, "Gözlüksüz");
                    break;
                case "İfade":
                    CharChips(HumanLook.Expressions.ToList(), look.Expression, id => look.Expression = id);
                    CharText("Karakterin evde bu ifadeyle durur; arada göz kırpar ve size el sallar.");
                    break;
            }
        }

        // ---------- Panel parçaları ----------

        private void CharSection(string heading, string detail)
        {
            var row = new VisualElement();
            row.AddToClassList("char-section");
            row.Add(Text(heading, "char-section-title"));
            if (!string.IsNullOrEmpty(detail)) row.Add(Text(detail, "char-section-detail"));
            charPanel.Add(row);
        }

        private void CharText(string text) => charPanel.Add(Text(text, "char-note"));

        private void CharGender()
        {
            var row = new VisualElement();
            row.AddToClassList("char-gender");
            foreach (var (label, male) in new[] { ("Kadın", false), ("Erkek", true) })
            {
                var button = new Button(() =>
                {
                    if (charLook.Male == male) return;
                    // Cinsiyet değişince kıyafetler o cinsiyetin varsayılanına döner; yüz ve vücut ayarları kalır.
                    var basis = HumanLook.Default(male);
                    basis.Sliders = charLook.Sliders;
                    basis.Age = charLook.Age; basis.Height = charLook.Height; basis.Weight = charLook.Weight;
                    basis.African = charLook.African; basis.Asian = charLook.Asian; basis.Caucasian = charLook.Caucasian;
                    basis.Skin = charLook.Skin; basis.Eyes = charLook.Eyes; basis.HairColor = charLook.HairColor;
                    basis.HeadShape = charLook.HeadShape; basis.HeadShapeAmount = charLook.HeadShapeAmount; basis.Expression = charLook.Expression;
                    charLook = basis;
                    RebuildCharacter(true);
                    ShowCharTab(charTab);
                }) { text = label };
                button.AddToClassList("char-gender-button");
                button.EnableInClassList("char-gender-selected", charLook.Male == male);
                row.Add(button);
            }
            charPanel.Add(row);
        }

        private void CharSliders(string group)
        {
            foreach (var slider in HumanData.Sliders.Where(s => s.Group == group))
            {
                var id = slider.Id;
                var min = string.IsNullOrEmpty(slider.Minus) ? 0 : -1;
                CharSlider(slider.Name, min, 1, charLook.Sliders.GetValueOrDefault(id), v => charLook.Sliders[id] = v, null);
            }
        }

        private void CharSlider(string label, float min, float max, float value, Action<float> set, Func<float, string> format)
        {
            var row = new VisualElement();
            row.AddToClassList("char-slider-row");
            var head = new VisualElement();
            head.AddToClassList("char-slider-head");
            head.Add(Text(label, "char-slider-label"));
            var shown = Text(Format(value), "char-slider-value");
            head.Add(shown);
            row.Add(head);
            var slider = new Slider(min, max) { value = value };
            slider.AddToClassList("char-slider");
            slider.RegisterValueChangedCallback(e =>
            {
                set(e.newValue);
                shown.text = Format(e.newValue);
                RebuildCharacter(false);
            });
            row.Add(slider);
            // Çift dokunma: varsayılana dön.
            head.RegisterCallback<ClickEvent>(e =>
            {
                if (e.clickCount < 2) return;
                slider.value = min < 0 ? 0 : 0.5f;
            });
            charPanel.Add(row);

            string Format(float v) => format != null ? format(v) : min < 0 ? (v >= 0 ? "+" : "") + Mathf.RoundToInt(v * 100) : $"%{Mathf.RoundToInt(v * 100)}";
        }

        private void CharChips(IList<(string Id, string Name)> options, string selected, Action<string> pick)
        {
            var wrap = new VisualElement();
            wrap.AddToClassList("char-chips");
            foreach (var (id, name) in options)
            {
                var chip = new Button(() =>
                {
                    pick(id);
                    RebuildCharacter(true);
                    ShowCharTab(charTab);
                }) { text = name };
                chip.AddToClassList("char-chip");
                chip.EnableInClassList("char-chip-selected", id == selected);
                wrap.Add(chip);
            }
            charPanel.Add(wrap);
        }

        private void CharSwatches(IList<(string Id, string Name, string Hex)> options, string selected, Action<string> pick)
        {
            var wrap = new VisualElement();
            wrap.AddToClassList("char-swatches");
            foreach (var (id, name, hex) in options)
            {
                var swatch = new Button(() =>
                {
                    pick(id);
                    RebuildCharacter(true);
                    foreach (var other in wrap.Children()) other.RemoveFromClassList("char-swatch-selected");
                    wrap.Children().ElementAt(options.IndexOf(options.First(o => o.Id == id))).AddToClassList("char-swatch-selected");
                }) { tooltip = name };
                swatch.AddToClassList("char-swatch");
                if (string.IsNullOrEmpty(hex)) swatch.AddToClassList("char-swatch-auto");
                else swatch.style.backgroundColor = HumanLook.ParseColor(hex, Color.gray);
                swatch.EnableInClassList("char-swatch-selected", string.Equals(id ?? "", selected ?? "", StringComparison.OrdinalIgnoreCase));
                wrap.Add(swatch);
            }
            charPanel.Add(wrap);
        }

        private void CharGrid(IList<HumanData.Item> items, string selected, Action<string> pick, bool allowNone, string noneLabel = "Yok")
        {
            var grid = new VisualElement();
            grid.AddToClassList("char-grid");
            void Add(string id, string name, Texture2D thumb)
            {
                var cell = new Button(() =>
                {
                    pick(id);
                    RebuildCharacter(true);
                    foreach (var other in grid.Children()) other.RemoveFromClassList("char-cell-selected");
                    grid.Children().FirstOrDefault(c => (string)c.userData == id)?.AddToClassList("char-cell-selected");
                }) { userData = id };
                cell.AddToClassList("char-cell");
                var image = new VisualElement();
                image.AddToClassList("char-cell-image");
                if (thumb != null) image.style.backgroundImage = thumb;
                else image.Add(Icon("close", "char-cell-none"));
                cell.Add(image);
                cell.Add(Text(name, "char-cell-label"));
                cell.EnableInClassList("char-cell-selected", (id ?? "") == (selected ?? ""));
                grid.Add(cell);
            }
            if (allowNone) Add("", noneLabel, null);
            foreach (var item in items) Add(item.Id, item.Name, HumanData.Thumb(item.Id));
            charPanel.Add(grid);
        }

        private void CharClothes(string slot, Func<string> get, Action<string> set, Func<string> getColor, Action<string> setColor, string noneLabel)
        {
            CharSection("Renk", "\"Kendi rengi\" modelin orijinal desenini kullanır");
            CharSwatches(HumanLook.ClothColors.Select(c => (c.Id, c.Name, c.Hex)).ToList(), getColor(), setColor);
            var items = HumanData.Slot(slot).ToList();
            CharSection("Model", $"{items.Count} seçenek");
            CharGrid(items, get(), set, noneLabel != null, noneLabel ?? "Yok");
        }

        private static string EyeHex(string id) => id switch
        {
            "brown" => "#4b3226", "brownlight" => "#7b5a3a", "green" => "#5b7a4a", "bluegreen" => "#4f8a86", "blue" => "#4f7bb0",
            "lightblue" => "#8fb4d8", "deepblue" => "#2f4f8f", "grey" => "#7d8794", "ice" => "#b9d3e3", _ => "#555"
        };

        private static string SkinHex(string id) => id switch
        {
            "porcelain" => "#f3d9c8", "light" => "#eac4a8", "peach" => "#e2b294", "warm" => "#d9a77e", "olive" => "#c29468",
            "tan" => "#a87650", "caramel" => "#8e5c3f", "brown" => "#6b432f", "deep" => "#4e3024", _ => "#ccc"
        };

        // ---------- Hazır stiller ----------

        private void CharPresets()
        {
            CharSection("Hazır stiller", "Kıyafet ve saçı değiştirir; yüzün ve vücudun aynı kalır");
            var styles = charLook.Male
                ? new (string Name, Action<HumanLook> Apply)[]
                {
                    ("Günlük", l => Outfit(l, "short02", "namuhekam_male_polo_shirt", "punkduck_male_classic_jeans", "", "culturalibre_sneakers")),
                    ("Şık", l => Outfit(l, "elvs_maxwell_hair", "", "", "male_elegantsuit01", "mindfront_shoes_oxford_male")),
                    ("Spor", l => Outfit(l, "short03", "elvs_male_athletic_tank1", "toigo_wool_pants", "", "punkduck_running_shoes_01")),
                    ("Rahat ev", l => Outfit(l, "culturalibre_hair_02", "mindfront_knitted_sweater_01", "mindfront_male_trousers_2", "", "elvs_male_flip_flop_sandals1")),
                    ("Kış", l => Outfit(l, "short01", "mindfront_lusekofta", "elvs_male_trouser", "", "toigo_ankle_boots_male")),
                    ("Yaz", l => Outfit(l, "elvs_grump_hair", "elvs_male_logo_tshirt1", "cortu_jeans_shorts", "", "elvs_male_flip_flop_sandals1")),
                    ("Gömlekli", l => Outfit(l, "short04", "elvs_male_shirt_untucked_bd1", "mindfront_male_trousers_1", "", "mindfront_shoes_monk_strap_male")),
                    ("Bohem", l => Outfit(l, "rehmanpolanski_hair_bun_brown", "elvs_male_boho_top1", "toigo_harem_pants", "", "dressupdoc_sandals1")),
                }
                : new (string, Action<HumanLook>)[]
                {
                    ("Günlük", l => Outfit(l, "toigo_blunt_bob", "joepal_crude_t_shirt_female", "punkduck_female_tight_jeans", "", "punkduck_comfortable_sneakers")),
                    ("Şık", l => Outfit(l, "elvs_50s_updo", "", "", "toigo_halter_dress_midi", "toigo_stiletto_booties")),
                    ("Spor", l => Outfit(l, "ponytail01", "punkduck_sleeveless_crop_top", "elvs_disco_pants_skinny", "", "punkduck_running_shoes_01")),
                    ("Rahat ev", l => Outfit(l, "rehmanpolanski_hair_bun_brown", "janexx_old_female_sweater", "toigo_wool_pants", "", "toigo_ballet_flats")),
                    ("Kış", l => Outfit(l, "elvs_ashley_may_hair", "toigo_fisherman_sweater", "punkduck_female_tight_jeans", "", "toigo_ankle_boots_female")),
                    ("Yaz", l => Outfit(l, "elvs_daisy_hair", "punkduck_spaghetti_strap_tank_top", "", "", "dressupdoc_sandals1", "toigo_tiered_mini_skirt")),
                    ("Romantik", l => Outfit(l, "elvs_double_mh_braid", "", "", "toigo_camisole_dress_with_full_skirt", "dressupdoc_maryjane1")),
                    ("Bohem", l => Outfit(l, "elvs_lady_hippy_hair", "elvs_ruffle_sleeve_peasant_blouse_1", "toigo_long_full_skirt", "", "dressupdoc_sandals1")),
                };
            var wrap = new VisualElement();
            wrap.AddToClassList("char-chips");
            foreach (var (name, apply) in styles)
            {
                var chip = new Button(() =>
                {
                    apply(charLook);
                    RebuildCharacter(true);
                }) { text = name };
                chip.AddToClassList("char-chip");
                wrap.Add(chip);
            }
            charPanel.Add(wrap);

            CharSection("Rastgele", null);
            var random = new VisualElement();
            random.AddToClassList("char-chips");
            foreach (var (name, action) in new (string, Action)[]
            {
                ("Yeni yüz", () => { RandomFace(charLook); RebuildCharacter(true); }),
                ("Yeni kıyafet", () => { RandomOutfit(charLook); RebuildCharacter(true); }),
                ("Her şey", RandomizeCharacter),
                ("Kaydedilene dön", () => { charLook = charSaved.Clone(); RebuildCharacter(true); ShowCharTab(charTab); }),
            })
            {
                var chip = new Button(action) { text = name };
                chip.AddToClassList("char-chip");
                random.Add(chip);
            }
            charPanel.Add(random);
            CharText($"Toplam {HumanData.Slot("hair").Count()} saç, {HumanData.Items.Count(i => i.Slot is "top" or "bottom" or "dress")} kıyafet, " +
                     $"{HumanData.Slot("shoes").Count()} ayakkabı ve {HumanData.Sliders.Count + 8} yüz ve vücut ayarı var.");
        }

        private static void Outfit(HumanLook l, string hair, string top, string bottom, string dress, string shoes, string skirt = null)
        {
            l.Hair = hair; l.Top = top; l.Bottom = skirt ?? bottom; l.Dress = dress; l.Shoes = shoes;
            l.TopColor = l.BottomColor = l.DressColor = l.ShoesColor = "";
        }

        private static T Pick<T>(IList<T> list) => list[Random.Range(0, list.Count)];

        private static void RandomFace(HumanLook l)
        {
            foreach (var slider in HumanData.Sliders.Where(s => s.Group != "body"))
                l.Sliders[slider.Id] = Mathf.Clamp(Random.Range(-0.45f, 0.45f) + Random.Range(-0.2f, 0.2f), string.IsNullOrEmpty(slider.Minus) ? 0 : -1, 1);
            var races = new[] { Random.value, Random.value * 0.7f, Random.value * 1.3f };
            l.African = races[0] * races[0]; l.Asian = races[1] * races[1]; l.Caucasian = races[2] * races[2];
            var shapes = HumanData.Catalog["headShapes"]!.Select(s => (string)s["id"]).ToList();
            l.HeadShape = Pick(shapes);
            l.HeadShapeAmount = Random.Range(0.2f, 0.7f);
            l.Eyes = Pick(HumanLook.EyeColors);
            l.Brows = Pick(HumanData.Slot("eyebrows").Select(i => i.Id).ToList());
        }

        private static void RandomOutfit(HumanLook l)
        {
            var feminine = new[] { "female", "skirt", "dress", "ladies", "lara", "tube", "camisole", "halter", "blouse", "crop", "bodice",
                "spaghetti", "keyhole", "flats", "maryjane", "stiletto", "pirate", "off_shoulder", "ballet", "peasant", "disco", "kimono" };
            bool Fits(string id) => l.Male ? !feminine.Any(id.Contains) : !(id.Contains("male_") && !id.Contains("female"));
            List<string> Ids(string slot) => HumanData.Slot(slot).Select(i => i.Id).Where(id => slot == "hair" || Fits(id)).ToList();
            l.Hair = Pick(Ids("hair"));
            l.HairColor = Pick(HumanLook.HairColors.Take(12).ToList()).Hex;
            var useDress = Random.value < (l.Male ? 0.15f : 0.35f);
            l.Dress = useDress ? Pick(Ids("dress")) : "";
            l.Top = Pick(Ids("top"));
            l.Bottom = Pick(Ids("bottom"));
            l.Shoes = Pick(Ids("shoes"));
            l.TopColor = Random.value < 0.5f ? "" : Pick(HumanLook.ClothColors.Skip(1).ToList()).Hex;
            l.BottomColor = Random.value < 0.6f ? "" : Pick(HumanLook.ClothColors.Skip(1).ToList()).Hex;
            l.Hat = Random.value < 0.12f ? Pick(Ids("hat")) : "";
            l.Glasses = Random.value < 0.25f ? Pick(Ids("glasses")) : "";
            l.Beard = l.Male && Random.value < 0.35f ? Pick(Ids("beard")) : "";
        }

        private void RandomizeCharacter()
        {
            if (charLook == null) return;
            RandomFace(charLook);
            RandomOutfit(charLook);
            charLook.Age = Random.Range(0f, 0.45f);
            charLook.Weight = Mathf.Clamp01(Random.Range(0.25f, 0.75f));
            charLook.Muscle = Mathf.Clamp01(Random.Range(0.3f, 0.75f));
            charLook.Height = Random.Range(0.25f, 0.8f);
            charLook.Skin = Pick(HumanLook.Skins).Id;
            charLook.Expression = Pick(HumanLook.Expressions.Take(5).ToList()).Id;
            RebuildCharacter(true);
            ShowCharTab(charTab);
        }

        // ---------- Yeniden kurma ve kayıt ----------

        private void RebuildCharacter(bool now)
        {
            if (charStage == null || charLook == null) return;
            charRebuild?.Pause();
            if (now)
            {
                charStage.Show(charLook);
                return;
            }
            // Kaydırırken her karede değil, parmak durunca kur.
            charRebuild = charEditor.schedule.Execute(() => charStage?.Show(charLook)).StartingIn(90);
        }

        private async Task SaveCharacter()
        {
            if (charLook == null) return;
            var uid = MyUid;
            try
            {
                await EnsureHome();
                var record = new Dictionary<string, object>
                {
                    [$"avatars/{uid}/human"] = charLook.ToJson(),
                    [$"avatars/{uid}/gender"] = charLook.Male ? "male" : "female",
                    [$"avatars/{uid}/updatedAt"] = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
                };
                await HomeDb.Update(HomePath, record);
                charSaved = charLook.Clone();
                CharacterSaved?.Invoke(uid, charLook.Clone());
                CharToast("Karakterin kaydedildi");
            }
            catch (Exception error)
            {
                CharToast("Kaydedilemedi: " + error.Message);
            }
        }

        private void ShowCredits()
        {
            SettingsDetail("Teşekkürler");
            Card("İnsan karakterleri", "Vücut, yüz ve morflar MakeHuman (CC0) ile yapıldı. Saç ve kıyafetler MakeHuman topluluğunun " +
                 "ücretsiz paketlerinden; aşağıdakiler CC-BY 4.0 lisanslıdır, yazarlarına teşekkürler.");
            var items = HumanData.Catalog["items"]!;
            foreach (var group in items.Where(i => (string)i["license"] == "CC-BY 4.0").GroupBy(i => (string)i["author"]).OrderBy(g => g.Key))
                Card(group.Key, string.Join(", ", group.Select(i => (string)i["name"])));
            Card("CC0 katkıcılar", string.Join(", ", items.Where(i => (string)i["license"] != "CC-BY 4.0")
                .Select(i => (string)i["author"]).Where(a => !string.IsNullOrEmpty(a)).Distinct().OrderBy(a => a)));
            Card("Yazı tipleri", "DM Sans, Manrope ve Rye: SIL Open Font License 1.1.");
            Card("Tablolar", "Mona Lisa, İnci Küpeli Kız ve Büyük Dalga: kamu malı (Wikimedia Commons). Mavi Siluet: CreativeTrio, CC0 (Poly Pizza). " +
                 "Küçük Prens esinli ve Evden Manzaralar çizimleri oyun için özgün olarak hazırlandı.");
            AddMusicCredits();
        }

        private void CharToast(string text)
        {
            if (charEditor == null) return;
            var toast = new Label(text);
            toast.AddToClassList("char-toast");
            charEditor.Add(toast);
            toast.schedule.Execute(() => toast.RemoveFromHierarchy()).StartingIn(2200);
        }
    }
}
