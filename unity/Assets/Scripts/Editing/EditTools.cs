using System;
using System.Linq;
using BizimKedimiz.Decor;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz.Editing
{
    /// <summary>
    /// Düzenleyicinin ek araçları: ızgaraya hizalama, çoğaltma, tablo eseri, oda görünümü (duvar kâğıdı, zemin,
    /// dış fon, koleksiyonlar), vazgeçme ve yarım kalan düzenin 30 gün saklanıp geri getirilmesi.
    /// </summary>
    public sealed class EditTools : MonoBehaviour
    {
        private static readonly (string Id, string Title)[] PanelTabs =
            { ("wall", "Duvar"), ("floor", "Zemin"), ("background", "Dış fon"), ("collections", "Koleksiyonlar") };

        private EditingRig rig;
        private EditHud hud;
        private EditModeController controller;
        private HouseView house;

        private VisualElement root, tools, panel, prompt, catalog, top;
        private Button gridButton, decorButton, cancelButton, duplicateButton, artButton, viewArtButton;
        private bool bound, panelOpen, pendingDraft;
        private string panelTab = "wall", panelRoom, panelNote, selectionKey;
        private float cancelArmedUntil, saveAt = -1;
        private string baseHash;
        private int stars = -1;
        private bool starsLoading;

        public bool PanelOpen => panelOpen;

        public void Init(EditingRig owner)
        {
            rig = owner;
            hud = rig.Hud;
            controller = rig.Controller;
            house = rig.House;
            controller.Entered += OnEntered;
            controller.Exited += OnExited;
            controller.SessionChanged += ScheduleSave;
            RoomLooks.Changed += OnLooksChanged;
            house.pointerBlockers.Add(Blocks);
        }

        private void OnDestroy()
        {
            if (controller != null)
            {
                controller.Entered -= OnEntered;
                controller.Exited -= OnExited;
                controller.SessionChanged -= ScheduleSave;
            }
            RoomLooks.Changed -= OnLooksChanged;
            if (house != null) house.pointerBlockers.Remove(Blocks);
        }

        // ---------- Kurulum ----------

        private void Bind()
        {
            bound = true;
            root = hud.Root;
            var sheet = Resources.Load<StyleSheet>("Editing/EditTools");
            if (sheet != null) root.styleSheets.Add(sheet);
            top = root.Q("editTop");
            catalog = root.Q("catalog");

            tools = new VisualElement { name = "editTools" };
            tools.AddToClassList("card");
            gridButton = new Button(ToggleGrid) { name = "gridButton" };
            decorButton = new Button(TogglePanel) { name = "decorButton", text = "Oda görünümü" };
            cancelButton = new Button(Cancel) { name = "cancelButton", text = "Vazgeç" };
            tools.Add(gridButton);
            tools.Add(decorButton);
            tools.Add(cancelButton);
            root.Add(tools);

            var row = root.Q("selectionButtons");
            var remove = row?.Q<Button>("removeButton");
            duplicateButton = new Button(() => controller.DuplicateSelected()) { name = "duplicateButton", text = "Çoğalt" };
            artButton = new Button(NextArt) { name = "artButton", text = "Eser" };
            viewArtButton = new Button(ViewSelectedArt) { name = "viewArtButton", text = "Yakından bak" };
            if (row != null)
            {
                var index = remove != null ? row.IndexOf(remove) : row.childCount;
                row.Insert(index, viewArtButton);
                row.Insert(index, artButton);
                row.Insert(index, duplicateButton);
            }

            var tray = root.Q<ScrollView>("editTray");
            panel = new VisualElement { name = "decorPanel" };
            panel.AddToClassList("card");
            prompt = new VisualElement { name = "draftPrompt" };
            prompt.AddToClassList("card");
            var content = tray?.contentContainer;
            if (content != null)
            {
                content.Insert(0, prompt);
                var at = catalog != null && catalog.parent == content ? content.IndexOf(catalog) : content.childCount;
                content.Insert(at, panel);
            }
            Show(panel, false);
            Show(prompt, false);
            Show(tools, false);
            Show(artButton, false);
            Show(viewArtButton, false);
            RefreshGrid();

            var waiting = LayoutDraftStore.Load(LayoutDraftStore.Now);
            if (waiting != null)
                hud.Toast("Yarım kalan bir oda düzenin var. Düzenle'ye dokununca geri gelir.", 5f);
        }

        private static void Show(VisualElement element, bool visible)
        {
            if (element != null) element.style.display = visible ? DisplayStyle.Flex : DisplayStyle.None;
        }

        private static bool Visible(VisualElement element) =>
            element != null && element.resolvedStyle.display != DisplayStyle.None && element.panel != null;

        private void Update()
        {
            if (!bound)
            {
                if (hud == null || !hud.Ready) return;
                Bind();
            }
            var active = controller.Active;
            Show(tools, active);
            if (!active)
            {
                if (panelOpen) ClosePanel();
                Show(prompt, false);
                return;
            }
            if (top != null && !float.IsNaN(top.layout.yMax))
                tools.style.top = top.layout.yMax + 6;
            if (cancelArmedUntil > 0 && Time.unscaledTime > cancelArmedUntil)
                DisarmCancel();
            RefreshSelection();
            if (saveAt > 0 && Time.unscaledTime >= saveAt) SaveDraft();
        }

        private bool Blocks(Vector2 screen)
        {
            if (!bound || root?.panel == null || !controller.Active) return false;
            var point = RuntimePanelUtils.ScreenToPanel(root.panel, new Vector2(screen.x, Screen.height - screen.y));
            return Visible(tools) && tools.worldBound.Contains(point) ||
                Visible(panel) && panel.worldBound.Contains(point) ||
                Visible(prompt) && prompt.worldBound.Contains(point);
        }

        // ---------- Oturum ----------

        private string Scope => (RoomLooks.Shared ? "ortak:" : "yerel:") + RoomLooks.Scope;

        private static string CurrentHash() => LayoutDraft.Hash(LayoutStoreLocator.Get().Current, RoomLooks.AllSaved);

        private void OnEntered()
        {
            pendingDraft = false;
            RoomLooks.Tick();
            RoomLooks.DiscardDrafts();
            controller.SetGridSnap(EditModeController.GridSnap);
            RefreshGrid();
            DisarmCancel();
            baseHash = CurrentHash();
            stars = -1;
            var draft = LayoutDraftStore.Load(LayoutDraftStore.Now);
            if (draft == null || draft.scope != Scope) return;
            if (draft.baseHash == baseHash)
            {
                Restore(draft);
                hud.Toast("Yarım kalan düzenin geri yüklendi. Bitti ile kaydet, Vazgeç ile sil.", 4f);
            }
            else
                ShowPrompt(draft);
        }

        private async void OnExited(bool saved)
        {
            ClosePanel();
            Show(prompt, false);
            saveAt = -1;
            var untouched = pendingDraft && controller.Session != null && !controller.Session.IsDirty && !RoomLooks.HasDrafts;
            pendingDraft = false;
            if (!saved)
            {
                RoomLooks.DiscardDrafts();
                // Karar verilmemiş eski taslak, hiçbir şey değiştirilmeden çıkılınca saklanmaya devam eder.
                if (!untouched) LayoutDraftStore.Clear();
                return;
            }
            if (!RoomLooks.HasDrafts)
            {
                if (!untouched) LayoutDraftStore.Clear();
                return;
            }
            try
            {
                await RoomLooks.CommitDrafts();
                LayoutDraftStore.Clear();
            }
            catch (Exception error)
            {
                // Taslak cihazda kalır; bir sonraki düzenlemede yeniden sunulur.
                Debug.LogWarning("Oda görünümü kaydedilemedi: " + error.Message);
                if (hud != null) hud.Toast("Oda görünümü kaydedilemedi. Bağlantını kontrol edip yeniden dene.", 4f);
            }
        }

        private void ScheduleSave() => saveAt = Time.unscaledTime + 1f;

        private void SaveDraft()
        {
            saveAt = -1;
            var session = controller.Session;
            if (!controller.Active || session == null) return;
            if (!session.IsDirty && !RoomLooks.HasDrafts)
            {
                // Kullanıcı eski taslağa henüz karar vermediyse ona dokunma.
                if (!pendingDraft) LayoutDraftStore.Clear();
                return;
            }
            LayoutDraftStore.Save(LayoutDraft.Create(LayoutDraftStore.Now, Scope, baseHash, session.Items, RoomLooks.Drafts));
        }

        private void OnApplicationPause(bool paused)
        {
            if (paused && bound && controller.Active) SaveDraft();
        }

        private void OnApplicationQuit()
        {
            if (bound && controller.Active) SaveDraft();
        }

        private void Restore(LayoutDraft draft)
        {
            pendingDraft = false;
            Show(prompt, false);
            controller.Session.Replace(draft.items);
            RoomLooks.RestoreDrafts(draft.Looks);
            controller.Refresh();
            if (panelOpen) RenderPanel();
        }

        private void ShowPrompt(LayoutDraft draft)
        {
            pendingDraft = true;
            prompt.Clear();
            var days = Math.Max(0, (LayoutDraftStore.Now - draft.at) / 86_400_000);
            var when = days == 0 ? "Bugün" : $"{days} gün önce";
            prompt.Add(TextLabel($"{when} kaydedilmeden kalan bir düzenin var. Bu arada kayıtlı düzen değiştiği için kendiliğinden uygulanmadı.", "tools-copy"));
            var row = new VisualElement();
            row.AddToClassList("row");
            row.Add(new Button(() =>
            {
                Restore(draft);
                hud.Toast("Taslak yüklendi. Beğenmezsen Geri al ya da Vazgeç.", 3.5f);
            }) { text = "Taslağı yükle" });
            row.Add(new Button(() =>
            {
                pendingDraft = false;
                LayoutDraftStore.Clear();
                Show(prompt, false);
                hud.Toast("Taslak silindi");
            }) { text = "Sil" });
            prompt.Add(row);
            Show(prompt, true);
        }

        // ---------- Üst araçlar ----------

        private void ToggleGrid()
        {
            controller.SetGridSnap(!EditModeController.GridSnap);
            RefreshGrid();
            hud.Toast(EditModeController.GridSnap ? "Eşyalar 25 cm ızgaraya hizalanır" : "Serbest yerleştirme (10 cm)");
        }

        private void RefreshGrid()
        {
            if (gridButton == null) return;
            var on = EditModeController.GridSnap;
            gridButton.text = on ? "Izgara: açık" : "Izgara: kapalı";
            gridButton.EnableInClassList("selected", on);
        }

        private void Cancel()
        {
            var dirty = controller.Session != null && (controller.Session.IsDirty || RoomLooks.HasDrafts);
            if (dirty && cancelArmedUntil <= 0)
            {
                cancelArmedUntil = Time.unscaledTime + 3f;
                cancelButton.text = "Emin misin?";
                cancelButton.AddToClassList("danger");
                return;
            }
            DisarmCancel();
            controller.Exit(false);
        }

        private void DisarmCancel()
        {
            cancelArmedUntil = 0;
            if (cancelButton == null) return;
            cancelButton.text = "Vazgeç";
            cancelButton.RemoveFromClassList("danger");
        }

        // ---------- Seçim düğmeleri ----------

        private PlacedItem SelectedItem => controller.SelectedId == null ? null : controller.Session?.Get(controller.SelectedId);

        private static bool IsPainting(PlacedItem item) =>
            item != null && (item.product == "painting" || ItemCatalog.Get(item.product)?.baseId == "painting");

        private void RefreshSelection()
        {
            var item = SelectedItem;
            var key = item == null ? null : item.id + "|" + item.art;
            if (key == selectionKey) return;
            selectionKey = key;
            var painting = IsPainting(item);
            Show(artButton, painting);
            Show(viewArtButton, painting);
            if (painting)
                artButton.text = "Eser: " + DecorCatalog.ArtFor(item.art, item.id).Title;
        }

        private void NextArt()
        {
            var item = SelectedItem;
            if (!IsPainting(item)) return;
            var next = DecorCatalog.NextArt(DecorCatalog.ArtFor(item.art, item.id).Id);
            if (!controller.Session.SetArt(item.id, next)) return;
            controller.Refresh();
            hud.Toast(DecorCatalog.Art(next)?.Title ?? "Eser değişti");
        }

        private void ViewSelectedArt()
        {
            var item = SelectedItem;
            if (!IsPainting(item)) return;
            if (DecorBridge.ShowArt == null)
            {
                hud.Toast("Tablo görüntüleyici şu an açılamıyor");
                return;
            }
            DecorBridge.ShowArt(DecorCatalog.ArtFor(item.art, item.id).Id, ItemCatalog.Get(item.product)?.title ?? "Tablo");
        }

        // ---------- Oda görünümü paneli ----------

        private void TogglePanel()
        {
            if (panelOpen) ClosePanel();
            else OpenPanel();
        }

        private void OpenPanel()
        {
            panelOpen = true;
            panelNote = null;
            panelRoom = DefaultRoom()?.id;
            decorButton.AddToClassList("selected");
            Show(catalog, false);
            Show(panel, true);
            RenderPanel();
            if (stars < 0) LoadStars();
        }

        private void ClosePanel()
        {
            if (!panelOpen) return;
            panelOpen = false;
            decorButton?.RemoveFromClassList("selected");
            Show(panel, false);
            if (controller.Active) Show(catalog, true);
        }

        private HouseRoom DefaultRoom()
        {
            var active = house.ActiveRoom;
            if (active != null && !active.outdoor) return active;
            var item = SelectedItem;
            var owner = item == null ? null : house.rooms.FirstOrDefault(r => r.id == item.room && !r.outdoor);
            if (owner != null) return owner;
            var level = Mathf.Max(0, house.ActiveLevel);
            return house.rooms.FirstOrDefault(r => r.level == level && !r.outdoor) ?? house.rooms.FirstOrDefault(r => !r.outdoor);
        }

        private HouseRoom PanelRoom => house.rooms.FirstOrDefault(r => r.id == panelRoom);

        private void OnLooksChanged()
        {
            if (panelOpen) RenderPanel();
            if (controller.Active) ScheduleSave();
        }

        private async void LoadStars()
        {
            if (starsLoading) return;
            starsLoading = true;
            try { stars = DecorBridge.Stars != null ? await DecorBridge.Stars() : 0; }
            catch (Exception error)
            {
                Debug.LogWarning("Yıldızlar okunamadı: " + error.Message);
                stars = 0;
            }
            finally { starsLoading = false; }
            if (this != null && panelOpen && panelTab == "collections") RenderPanel();
        }

        private static Label TextLabel(string text, string css)
        {
            var label = new Label(text) { enableRichText = false };
            label.AddToClassList(css);
            return label;
        }

        private void RenderPanel()
        {
            if (panel == null) return;
            var scroll = panel.Q<ScrollView>("decorBody");
            var offset = scroll?.scrollOffset ?? Vector2.zero;
            panel.Clear();
            var room = PanelRoom;

            var head = new VisualElement { name = "decorHead" };
            head.Add(TextLabel(room == null ? "Oda görünümü" : "Oda görünümü · " + room.title, "tools-title"));
            head.Add(new Button(ClosePanel) { text = "Kapat", name = "decorClose" });
            panel.Add(head);

            // Oda seçimi: düzenlerken oda çipleri gizli olduğundan burada seçilir.
            var level = room != null ? room.level : Mathf.Max(0, house.ActiveLevel);
            var chips = new ScrollView(ScrollViewMode.Horizontal) { name = "decorRooms" };
            chips.horizontalScrollerVisibility = ScrollerVisibility.Hidden;
            chips.verticalScrollerVisibility = ScrollerVisibility.Hidden;
            foreach (var option in house.rooms.Where(r => !r.outdoor && r.level == level))
            {
                var chip = new Button(() =>
                {
                    panelRoom = option.id;
                    panelNote = null;
                    house.Select(option);
                    RenderPanel();
                }) { text = option.title };
                chip.EnableInClassList("selected", option.id == panelRoom);
                chips.Add(chip);
            }
            panel.Add(chips);

            var tabs = new VisualElement { name = "decorTabs" };
            foreach (var (id, title) in PanelTabs)
            {
                var tab = new Button(() =>
                {
                    panelTab = id;
                    panelNote = null;
                    RenderPanel();
                    if (id == "collections" && stars < 0) LoadStars();
                }) { text = title };
                tab.EnableInClassList("selected", panelTab == id);
                tabs.Add(tab);
            }
            panel.Add(tabs);

            var body = new ScrollView(ScrollViewMode.Vertical) { name = "decorBody" };
            body.verticalScrollerVisibility = ScrollerVisibility.Hidden;
            body.horizontalScrollerVisibility = ScrollerVisibility.Hidden;
            panel.Add(body);
            if (room == null)
            {
                body.Add(TextLabel("Önce bir oda seç.", "tools-copy"));
                return;
            }
            if (!string.IsNullOrEmpty(panelNote))
            {
                var note = new VisualElement();
                note.AddToClassList("decor-note");
                note.Add(TextLabel(panelNote, "tools-copy"));
                if (DecorBridge.OpenShop != null)
                    note.Add(new Button(() => DecorBridge.OpenShop()) { text = "Mağazaya git" });
                body.Add(note);
            }

            var look = DecorCatalog.Starting(room.id, RoomLooks.Current(room.id));
            var custom = DecorCatalog.Custom(room.id, RoomLooks.Current(room.id));
            switch (panelTab)
            {
                case "wall": RenderWall(body, room, look, custom.Wall); break;
                case "floor": RenderFloor(body, room, look, custom.Floor); break;
                case "background": RenderBackground(body, room, look); break;
                default: RenderCollections(body, room); break;
            }
            if (RoomLooks.IsDraft(room.id))
                body.Add(TextLabel("Taslak: Bitti'ye dokununca kaydedilir, Vazgeç ile geri alınır.", "tools-hint"));
            body.schedule.Execute(() => body.scrollOffset = offset);
        }

        private void SetLook(HouseRoom room, Func<RoomLook, RoomLook> change)
        {
            var current = DecorCatalog.Starting(room.id, RoomLooks.Current(room.id));
            RoomLooks.SetDraft(room.id, change(current.Clone()));
        }

        private VisualElement Swatches(string selected, Action<string> picked)
        {
            var row = new VisualElement();
            row.AddToClassList("row");
            foreach (var hex in DecorCatalog.Colors)
            {
                ColorUtility.TryParseHtmlString(hex, out var color);
                var swatch = new Button(() => picked(hex));
                swatch.AddToClassList("swatch");
                swatch.style.backgroundColor = color;
                swatch.EnableInClassList("selected", string.Equals(selected, hex, StringComparison.OrdinalIgnoreCase));
                row.Add(swatch);
            }
            return row;
        }

        private static Button Tile(string title, string note, Texture2D sample, bool selected, bool locked, Action action)
        {
            var tile = new Button(action);
            tile.AddToClassList("decor-tile");
            tile.EnableInClassList("selected", selected);
            tile.EnableInClassList("locked", locked);
            var preview = new VisualElement { pickingMode = PickingMode.Ignore };
            preview.AddToClassList("decor-sample");
            if (sample != null) preview.style.backgroundImage = Background.FromTexture2D(sample);
            tile.Add(preview);
            var label = TextLabel(title, "decor-tile-title");
            label.pickingMode = PickingMode.Ignore;
            tile.Add(label);
            if (!string.IsNullOrEmpty(note))
            {
                var small = TextLabel(note, "decor-tile-note");
                small.pickingMode = PickingMode.Ignore;
                tile.Add(small);
            }
            return tile;
        }

        private VisualElement TileRow()
        {
            var row = new VisualElement();
            row.AddToClassList("decor-tiles");
            return row;
        }

        private void RenderWall(VisualElement body, HouseRoom room, RoomLook look, bool custom)
        {
            body.Add(TextLabel("Duvar rengi", "tools-heading"));
            body.Add(Swatches(custom ? look.wall : null, hex => SetLook(room, l =>
            {
                l.wall = hex;
                return l;
            })));
            body.Add(TextLabel("Duvar kâğıdı", "tools-heading"));
            var tiles = TileRow();
            tiles.Add(Tile("Evin kendi duvarı", null, null, !custom, false,
                () => RoomLooks.SetDraft(room.id, DecorCatalog.OriginalWall(room.id, RoomLooks.Current(room.id)))));
            foreach (var paper in DecorCatalog.Wallpapers)
            {
                var locked = !paper.Free && !ItemCatalog.Owned(paper.ShopId) && look.wallpaper != paper.Id;
                var note = locked ? $"Kilitli · {paper.Price} Pati Parası" : null;
                var id = paper.Id;
                tiles.Add(Tile(paper.Title, note, DecorTextures.Wall(id, look.wall), custom && look.wallpaper == id, locked, () =>
                {
                    if (locked)
                    {
                        panelNote = paper.Stars > 0
                            ? $"{paper.Title} mağazada: {paper.Price} Pati Parası, {paper.Stars} yıldızda açılır."
                            : $"{paper.Title} mağazada: {paper.Price} Pati Parası.";
                        RenderPanel();
                        return;
                    }
                    panelNote = null;
                    SetLook(room, l =>
                    {
                        l.wallpaper = id;
                        return l;
                    });
                }));
            }
            body.Add(tiles);
        }

        private void RenderFloor(VisualElement body, HouseRoom room, RoomLook look, bool custom)
        {
            body.Add(TextLabel("Zemin rengi", "tools-heading"));
            body.Add(Swatches(custom ? look.floorColor : null, hex => SetLook(room, l =>
            {
                l.floorColor = hex;
                return l;
            })));
            body.Add(TextLabel("Parke ve karo", "tools-heading"));
            var tiles = TileRow();
            tiles.Add(Tile("Evin kendi zemini", null, null, !custom, false,
                () => RoomLooks.SetDraft(room.id, DecorCatalog.OriginalFloor(room.id, RoomLooks.Current(room.id)))));
            foreach (var floor in DecorCatalog.Floors)
            {
                var id = floor.Id;
                tiles.Add(Tile(floor.Title, null, DecorTextures.Floor(id, look.floorColor), custom && look.floor == id, false,
                    () => SetLook(room, l =>
                    {
                        l.floor = id;
                        return l;
                    })));
            }
            body.Add(tiles);
        }

        private void RenderBackground(VisualElement body, HouseRoom room, RoomLook look)
        {
            body.Add(TextLabel("Odaya bakarken arkadaki gökyüzü bu renge döner.", "tools-copy"));
            var theme = new Button(() => SetLook(room, l =>
            {
                l.background = DecorCatalog.ThemeBackground;
                return l;
            })) { text = "Temaya uy" };
            theme.EnableInClassList("selected", string.Equals(look.background, DecorCatalog.ThemeBackground, StringComparison.OrdinalIgnoreCase));
            body.Add(theme);
            body.Add(Swatches(look.background, hex => SetLook(room, l =>
            {
                l.background = hex;
                return l;
            })));
        }

        private void RenderCollections(VisualElement body, HouseRoom room)
        {
            body.Add(TextLabel(stars < 0 ? "Yıldızların yükleniyor…" : $"{stars} yıldızın var. Koleksiyon odaya taslak olarak uygulanır.", "tools-copy"));
            foreach (var collection in DecorCatalog.Collections)
            {
                var card = new VisualElement();
                card.AddToClassList("decor-collection");
                var dots = new VisualElement();
                dots.AddToClassList("decor-dots");
                foreach (var hex in new[] { collection.Wall, collection.Fabric, collection.FloorColor, collection.Background })
                {
                    ColorUtility.TryParseHtmlString(hex, out var color);
                    var dot = new VisualElement();
                    dot.AddToClassList("decor-dot");
                    dot.style.backgroundColor = color;
                    dots.Add(dot);
                }
                card.Add(dots);
                var copy = new VisualElement();
                copy.AddToClassList("decor-collection-copy");
                copy.Add(TextLabel(collection.Title, "decor-tile-title"));
                var paper = DecorCatalog.Wallpaper(collection.Wallpaper)?.Title ?? "";
                var floor = DecorCatalog.Floors.FirstOrDefault(f => f.Id == collection.Floor)?.Title ?? "";
                var extras = string.Join(", ", collection.Extras.Select(p => ItemCatalog.Get(p)?.title).Where(t => t != null));
                copy.Add(TextLabel($"{paper} · {floor}" + (extras.Length > 0 ? " · " + extras : "") +
                    (collection.ArtFor != null ? " · tablo" : ""), "decor-tile-note"));
                card.Add(copy);
                var open = stars >= collection.Stars;
                var apply = new Button(() => ApplyCollection(room, collection))
                {
                    text = open ? "Odaya uygula" : stars < 0 ? "…" : $"{collection.Stars} yıldız"
                };
                apply.SetEnabled(open);
                card.Add(apply);
                body.Add(card);
            }
        }

        private void ApplyCollection(HouseRoom room, RoomCollection collection)
        {
            var session = controller.Session;
            if (session == null || stars < collection.Stars) return;
            var index = Array.IndexOf(house.rooms, room);
            session.Replace(CollectionPlanner.Restyle(session.Items, room.id, collection, index));
            var center = Vector2.zero;
            foreach (var point in room.polygon) center += point;
            center /= Mathf.Max(1, room.polygon.Length);
            var added = 0;
            foreach (var product in CollectionPlanner.MissingExtras(session.Items, room.id, collection))
            {
                var def = ItemCatalog.Get(product);
                if (def == null || def.Locked) continue;
                var template = CollectionPlanner.Template(product, room.id, collection, index);
                if (session.TryAdd(def, room.id, center, out _, false, template) == PlacementIssue.None) added++;
            }
            RoomLooks.SetDraft(room.id, collection.Look);
            controller.Refresh();
            hud.Toast($"{collection.Title} taslak olarak uygulandı" + (added > 0 ? $" · {added} öneri eşya eklendi" : "") +
                ". Bitti ile kaydet, Vazgeç ile geri al.", 4f);
        }
    }
}
