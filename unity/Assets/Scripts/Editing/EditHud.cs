using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz.Editing
{
    /// <summary>Düzenleme arayüzü (UI Toolkit): Düzenle düğmesi, üst çubuk, seçim çubuğu ve katalog paneli.</summary>
    public sealed class EditHud : MonoBehaviour
    {
        public event Action ToggleRequested, DoneRequested, UndoRequested, RotateRequested, RemoveRequested, CloseRequested;
        public event Action<string> ColorPicked;
        public event Action<ItemDef> ItemChosen;

        private UIDocument document;
        private VisualElement root, top, bottom, selectionBar, catalog, swatches, content;
        private Button toggle, undo, rotate, color, remove, header;
        private ScrollView tabs, grid;
        private Label selectionName, toast;
        private float toastUntil;
        private string category = ItemCatalog.Categories[0].id;
        private bool catalogOpen = true;
        private bool editing;
        private ItemPreviewRenderer previews;
        private readonly List<(Image image, ItemDef def)> pendingThumbs = new();

        public bool Ready => root != null;
        public VisualElement Root => root;
        public string Category => category;
        public bool CatalogOpen => catalogOpen;

        public void Init(UIDocument house, ItemPreviewRenderer previewRenderer)
        {
            previews = previewRenderer;
            document = gameObject.AddComponent<UIDocument>();
            document.panelSettings = house.panelSettings;
            document.sortingOrder = house.sortingOrder + 1;
            document.visualTreeAsset = Resources.Load<VisualTreeAsset>("Editing/EditHud");
        }

        private void Bind()
        {
            var tree = document.rootVisualElement;
            tree.pickingMode = PickingMode.Ignore;
            root = tree.Q("editRoot");
            root.pickingMode = PickingMode.Ignore;
            toggle = root.Q<Button>("editToggle");
            top = root.Q("editTop");
            bottom = root.Q("editBottom");
            selectionBar = root.Q("selectionBar");
            catalog = root.Q("catalog");
            swatches = root.Q("swatches");
            undo = root.Q<Button>("undoButton");
            rotate = root.Q<Button>("rotateButton");
            color = root.Q<Button>("colorButton");
            remove = root.Q<Button>("removeButton");
            header = root.Q<Button>("catalogHeader");
            tabs = root.Q<ScrollView>("catalogTabs");
            grid = root.Q<ScrollView>("catalogGrid");
            selectionName = root.Q<Label>("selectionName");
            toast = root.Q<Label>("editToast");

            toggle.clicked += () => ToggleRequested?.Invoke();
            undo.clicked += () => UndoRequested?.Invoke();
            root.Q<Button>("doneButton").clicked += () => DoneRequested?.Invoke();
            rotate.clicked += () => RotateRequested?.Invoke();
            remove.clicked += () => RemoveRequested?.Invoke();
            root.Q<Button>("closeButton").clicked += () => CloseRequested?.Invoke();
            color.clicked += () => swatches.style.display = swatches.style.display == DisplayStyle.None ? DisplayStyle.Flex : DisplayStyle.None;
            header.clicked += () =>
            {
                catalogOpen = !catalogOpen;
                RefreshCatalogVisibility();
            };

            foreach (var hex in ItemCatalog.Palette)
            {
                ColorUtility.TryParseHtmlString(hex, out var c);
                var swatch = new Button { name = "swatch" + hex };
                swatch.AddToClassList("swatch");
                swatch.style.backgroundColor = c;
                var value = hex;
                swatch.clicked += () => ColorPicked?.Invoke(value);
                swatches.Add(swatch);
            }

            foreach (var (id, title) in ItemCatalog.Categories)
            {
                var tab = new Button(() => SetCategory(id)) { text = title, name = "tab-" + id };
                tabs.Add(tab);
            }
            SetEditing(false);
            SetSelection(null, null);
            toast.style.display = DisplayStyle.None;
        }

        private void RefreshCatalogVisibility()
        {
            header.text = catalogOpen ? "Katalog  ▾" : "Katalog  ▴";
            tabs.style.display = grid.style.display = catalogOpen ? DisplayStyle.Flex : DisplayStyle.None;
        }

        public void SetEditing(bool value)
        {
            editing = value;
            toggle.EnableInClassList("active", value);
            top.style.display = value ? DisplayStyle.Flex : DisplayStyle.None;
            catalog.style.display = value ? DisplayStyle.Flex : DisplayStyle.None;
            if (value)
            {
                RefreshCatalogVisibility();
                SetCategory(category);
            }
        }

        public void OpenCategory(string id)
        {
            catalogOpen = true;
            RefreshCatalogVisibility();
            SetCategory(id);
        }

        public void SetCategory(string id)
        {
            category = id;
            foreach (var tab in tabs.Query<Button>().ToList())
                tab.EnableInClassList("selected", tab.name == "tab-" + id);
            grid.Clear();
            pendingThumbs.Clear();
            foreach (var def in ItemCatalog.InCategory(id))
                grid.Add(Card(def));
            grid.scrollOffset = Vector2.zero;
        }

        private VisualElement Card(ItemDef def)
        {
            var locked = def.Locked;
            var card = new Button { name = "item-" + def.id };
            card.AddToClassList("item-card");
            card.EnableInClassList("locked", locked);
            var thumb = new Image { name = "thumb", scaleMode = ScaleMode.ScaleToFit, pickingMode = PickingMode.Ignore };
            thumb.AddToClassList("item-thumb");
            card.Add(thumb);
            var title = new Label(def.title) { pickingMode = PickingMode.Ignore };
            title.AddToClassList("item-title");
            card.Add(title);
            if (locked)
            {
                var note = new Label("Mağazada · " + def.price) { pickingMode = PickingMode.Ignore };
                note.AddToClassList("item-note");
                card.Add(note);
            }
            card.clicked += () => ItemChosen?.Invoke(def);
            pendingThumbs.Add((thumb, def));
            return card;
        }

        private void Update()
        {
            if (root == null)
            {
                if (document != null && document.rootVisualElement?.Q("editRoot") != null)
                    Bind();
                return;
            }
            if (toast.style.display == DisplayStyle.Flex && Time.unscaledTime > toastUntil)
                toast.style.display = DisplayStyle.None;
            if (pendingThumbs.Count > 0 && previews != null && editing && catalogOpen)
            {
                var (image, def) = pendingThumbs[0];
                pendingThumbs.RemoveAt(0);
                var texture = previews.Get(def);
                if (texture != null)
                    image.image = texture;
            }
        }

        public void SetUndo(bool available, int depth)
        {
            undo.SetEnabled(available);
            undo.text = available ? $"Geri al ({depth})" : "Geri al";
        }

        public void SetSelection(ItemDef def, PlacedItem item)
        {
            var any = def != null;
            catalog.EnableInClassList("compact", any);
            selectionBar.style.display = any ? DisplayStyle.Flex : DisplayStyle.None;
            swatches.style.display = DisplayStyle.None;
            if (!any)
                return;
            selectionName.text = def.title;
            rotate.SetEnabled(!def.IsWall);
            color.style.display = def.colorable ? DisplayStyle.Flex : DisplayStyle.None;
            foreach (var swatch in swatches.Children())
                swatch.EnableInClassList("selected", item?.color != null && swatch.name == "swatch" + item.color);
        }

        public void Toast(string message, float seconds = 2.2f)
        {
            if (root == null)
                return;
            toast.text = message;
            toast.style.display = DisplayStyle.Flex;
            toastUntil = Time.unscaledTime + seconds;
        }

        public string ToastText => toast?.style.display == DisplayStyle.Flex ? toast.text : "";

        /// <summary>
        /// Düzenleme sırasında üst çubuğun ve alt tepsinin (seçim çubuğu + katalog) kapattığı ekran oranları (alt, üst).
        /// Tepsi yüksekliği seçime ve katalog açık/kapalı durumuna göre değişir; kamera kadrajı buna uyar.
        /// </summary>
        public Vector2 Insets()
        {
            if (!editing || root == null || root.panel == null)
                return Vector2.zero;
            var area = root.worldBound;
            var tray = root.Q("editTray");
            if (area.height <= 0 || float.IsNaN(area.height) || float.IsNaN(tray.worldBound.yMin) ||
                float.IsNaN(top.worldBound.yMax))
                return new Vector2(.3f, .1f);
            var bottomInset = 1 - (tray.worldBound.yMin - area.yMin) / area.height;
            var topInset = (top.worldBound.yMax - area.yMin) / area.height;
            return new Vector2(Mathf.Clamp(bottomInset, 0, .6f), Mathf.Clamp(topInset, 0, .25f));
        }

        /// <summary>Ekran noktası (Input System, y yukarı) düzenleme arayüzünün üstünde mi?</summary>
        public bool Blocks(Vector2 screen)
        {
            if (root == null || root.panel == null)
                return false;
            var point = RuntimePanelUtils.ScreenToPanel(root.panel, new Vector2(screen.x, Screen.height - screen.y));
            if (!editing)
                return toggle.worldBound.Contains(point);
            return top.worldBound.Contains(point) || selectionBar.resolvedStyle.display != DisplayStyle.None &&
                selectionBar.worldBound.Contains(point) && bottom.worldBound.Contains(point) ||
                catalog.worldBound.Contains(point) && bottom.worldBound.Contains(point);
        }

        /// <summary>Testler için: düğmeyi adıyla bul.</summary>
        public Button Find(string name) => root.Q<Button>(name);
        public IEnumerable<string> VisibleCardIds() => grid.Query<Button>().ToList().Select(b => b.name.Substring(5));
    }
}
