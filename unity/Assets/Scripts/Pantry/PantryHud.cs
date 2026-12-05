using System;
using System.Collections.Generic;
using System.Linq;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz.Pantry
{
    /// <summary>Kiler arayüzü (UI Toolkit): dolap üstü etiketler ve alttan açılan stok paneli.</summary>
    public sealed class PantryHud : MonoBehaviour
    {
        public event Action CloseRequested;
        public event Action<string> PillClicked, FeedRequested, TreatRequested;

        private UIDocument document;
        private VisualElement root, sheet, pills, summary;
        private ScrollView list;
        private Label title, toast;
        private Button buy;
        private float toastUntil;
        private bool busy;
        private readonly Dictionary<string, Button> pillButtons = new();
        private (PantryCabinet cabinet, JObject pantry)? shown;

        public bool Ready => root != null;
        public bool SheetOpen => sheet != null && sheet.style.display != DisplayStyle.None;
        public VisualElement Root => root;

        public void Init(UIDocument house)
        {
            document = gameObject.AddComponent<UIDocument>();
            document.panelSettings = house.panelSettings;
            document.sortingOrder = house.sortingOrder + 2;
            document.visualTreeAsset = Resources.Load<VisualTreeAsset>("Pantry/PantryHud");
        }

        private void Bind()
        {
            var tree = document.rootVisualElement;
            tree.pickingMode = PickingMode.Ignore;
            root = tree.Q("pantryRoot");
            pills = root.Q("pantryPills");
            sheet = root.Q("pantrySheet");
            summary = root.Q("pantrySummary");
            list = root.Q<ScrollView>("pantryList");
            title = root.Q<Label>("pantryTitle");
            toast = root.Q<Label>("pantryToast");
            buy = root.Q<Button>("pantryBuy");
            root.Q<Button>("pantryClose").clicked += () => CloseRequested?.Invoke();
            // Gerçek ödeme ayrı aşama: düğme şimdilik yalnızca "Yakında" der.
            buy.SetEnabled(false);
            sheet.style.display = DisplayStyle.None;
        }

        private void Update()
        {
            if (root == null)
            {
                if (document != null && document.rootVisualElement?.Q("pantryRoot") != null)
                    Bind();
                return;
            }
            if (toast.style.display == DisplayStyle.Flex && Time.unscaledTime > toastUntil)
                toast.style.display = DisplayStyle.None;
        }

        public void Toast(string message, float seconds = 3f)
        {
            if (root == null)
                return;
            toast.text = message;
            toast.style.display = DisplayStyle.Flex;
            toastUntil = Time.unscaledTime + seconds;
        }

        public string ToastText => toast?.style.display == DisplayStyle.Flex ? toast.text : "";

        public void SetBusy(bool value)
        {
            busy = value;
            if (shown.HasValue)
                Show(shown.Value.cabinet, shown.Value.pantry);
        }

        public void Hide()
        {
            shown = null;
            if (sheet != null)
                sheet.style.display = DisplayStyle.None;
        }

        public void Show(PantryCabinet cabinet, JObject pantry)
        {
            if (root == null)
                return;
            shown = (cabinet, pantry);
            sheet.style.display = DisplayStyle.Flex;
            title.text = cabinet.Title;
            BuildSummary(pantry);
            BuildList(cabinet, pantry);
        }

        private void BuildSummary(JObject pantry)
        {
            summary.Clear();
            foreach (var slot in PantryCatalog.Slots)
            {
                var info = PantryModel.Summary(pantry, slot);
                var type = PantryCatalog.Types.First(t => t.Slot == slot);
                var chip = new Label($"{PantryCatalog.SlotLabel(slot)} · {info.Portions} {type.PortionName}")
                    { name = "chip-" + slot };
                chip.AddToClassList("chip");
                chip.EnableInClassList("low", info.Low && !info.Empty);
                chip.EnableInClassList("empty", info.Empty);
                summary.Add(chip);
            }
        }

        private void BuildList(PantryCabinet cabinet, JObject pantry)
        {
            list.Clear();
            var owned = PantryCatalog.Varieties.Where(v => cabinet.Holds(v) && PantryModel.Amount(pantry, v.Id) > 0).ToList();
            if (owned.Count == 0)
            {
                var note = new Label("Kiler bomboş. Mama, su ve kum almamız lazım.") { name = "pantryEmpty" };
                note.AddToClassList("empty-note");
                list.Add(note);
                return;
            }
            foreach (var variety in owned)
                list.Add(Row(variety, pantry));
        }

        private VisualElement Row(PantryVariety variety, JObject pantry)
        {
            var portions = PantryModel.Portions(pantry, variety.Id);
            var low = portions <= 3;
            var row = new VisualElement { name = "stock-" + variety.Id };
            row.AddToClassList("stock-row");
            row.EnableInClassList("low", low);
            var dot = new VisualElement();
            dot.AddToClassList("stock-dot");
            ColorUtility.TryParseHtmlString(variety.Color, out var color);
            dot.style.backgroundColor = color;
            row.Add(dot);

            var info = new VisualElement();
            info.AddToClassList("stock-info");
            var name = new Label(variety.Title);
            name.AddToClassList("stock-name");
            info.Add(name);
            var type = PantryCatalog.TypeOf(variety.Type);
            var sub = new Label($"{type.Title} · {PantryModel.VarietyLine(pantry, variety.Id)}");
            sub.AddToClassList("stock-sub");
            info.Add(sub);
            var track = new VisualElement { name = "bar-" + variety.Id };
            track.AddToClassList("stock-track");
            var fill = new VisualElement();
            fill.AddToClassList("stock-fill");
            fill.style.backgroundColor = color;
            fill.style.width = Length.Percent(Mathf.Max(4f, (float)PantryModel.Fill(pantry, variety.Id) * 100f));
            track.Add(fill);
            info.Add(track);
            if (low)
            {
                var warn = new Label("Az kaldı") { name = "low-" + variety.Id };
                warn.AddToClassList("stock-low");
                info.Add(warn);
            }
            row.Add(info);

            var slot = variety.Slot;
            if (slot == "food" || slot == "treat")
            {
                var id = variety.Id;
                var button = new Button { name = (slot == "food" ? "feed-" : "treat-") + id, text = slot == "food" ? "Mama ver" : "Ödül ver" };
                button.AddToClassList("primary");
                button.SetEnabled(!busy);
                button.clicked += () => (slot == "food" ? FeedRequested : TreatRequested)?.Invoke(id);
                row.Add(button);
            }
            else if ((string)pantry?["inUse"]?[slot] == variety.Id || PantryModel.ResolveVariety(pantry, slot) == variety.Id)
            {
                var using_ = new Label("Kullanımda");
                using_.AddToClassList("stock-using");
                row.Add(using_);
            }
            return row;
        }

        /// <summary>Dolap üstündeki "Buzdolabı" / "Kiler" etiketlerini yerleştirir. Panel açıkken ya da görünmüyorsa gizlenir.</summary>
        public void PlacePill(string id, string text, bool alert, Vector3 world, Camera camera, bool visible)
        {
            if (root == null)
                return;
            if (!pillButtons.TryGetValue(id, out var button))
            {
                button = new Button(() => PillClicked?.Invoke(id)) { name = "pill-" + id };
                button.AddToClassList("pill");
                pills.Add(button);
                pillButtons[id] = button;
            }
            var view = camera.WorldToViewportPoint(world);
            visible &= !SheetOpen && root.panel != null && view.z > 0 &&
                view.x > .06f && view.x < .94f && view.y > .08f && view.y < .94f;
            button.style.display = visible ? DisplayStyle.Flex : DisplayStyle.None;
            if (!visible)
                return;
            button.text = text;
            button.EnableInClassList("alert", alert);
            // Görünüm noktasını doğrudan panel alanına eşle: hedef doku ya da pencere boyutundan bağımsız.
            var area = root.worldBound;
            var point = new Vector2(area.x + view.x * area.width, area.y + (1 - view.y) * area.height);
            var width = float.IsNaN(button.resolvedStyle.width) || button.resolvedStyle.width < 10 ? 110 : button.resolvedStyle.width;
            button.style.left = point.x - width / 2;
            button.style.top = point.y - 46;
        }

        public bool PillVisible(string id) => pillButtons.TryGetValue(id, out var b) && b.style.display == DisplayStyle.Flex;
        public Button Pill(string id) => pillButtons.TryGetValue(id, out var b) ? b : null;

        /// <summary>Panelin kapattığı alt ekran oranı (kamera kadrajı için).</summary>
        public Vector2 Insets()
        {
            if (!SheetOpen || root?.panel == null)
                return Vector2.zero;
            var area = root.worldBound;
            if (area.height <= 0 || float.IsNaN(area.height) || float.IsNaN(sheet.worldBound.yMin))
                return new Vector2(.42f, 0);
            return new Vector2(Mathf.Clamp(1 - (sheet.worldBound.yMin - area.yMin) / area.height, .2f, .6f), 0);
        }

        public bool Blocks(Vector2 screen)
        {
            if (root == null || root.panel == null)
                return false;
            var point = RuntimePanelUtils.ScreenToPanel(root.panel, new Vector2(screen.x, Screen.height - screen.y));
            if (SheetOpen && sheet.worldBound.Contains(point))
                return true;
            return pillButtons.Values.Any(b => b.style.display == DisplayStyle.Flex && b.worldBound.Contains(point));
        }

        public Button Find(string name) => root.Q<Button>(name);
        public Label FindLabel(string name) => root.Q<Label>(name);
        public bool BuyEnabled => buy != null && buy.enabledSelf;
        public string BuyLabel => buy?.text;
        public string SoonLabel => root?.Q<Label>("pantrySoon")?.text;
    }
}
