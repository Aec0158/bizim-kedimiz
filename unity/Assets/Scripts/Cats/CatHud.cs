using System;
using System.Linq;
using BizimKedimiz.Data;
using BizimKedimiz.Editing;
using BizimKedimiz.Pantry;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UIElements;

namespace BizimKedimiz.Cats
{
    public sealed class CatHud : MonoBehaviour
    {
        private static readonly (string Slot, string Title)[] Tabs =
            { ("character", "Karakter"), ("coat", "Tüy"), ("accessory", "Aksesuar"), ("toy", "Oyuncak") };

        private HouseView house;
        private CatAppearance appearance;
        private CatBehaviour behaviour;
        private CatProfileStore store;
        private UIDocument document;
        private VisualElement root, wardrobe, tabs, radial, avatar, wardrobeAvatar, stage, stageImage;
        private ScrollView options;
        private Button open, save, signature;
        private Label title, subtitle, reason, speech;
        private string slot = "character", preview;
        private float speechUntil, nextPortrait;
        private bool wardrobeOpen, radialOpen, saving, refreshPortrait, oldRoam, wasVisible = true;
        private int signatureVariant;

        public static CatHud Current { get; private set; }
        public bool Ready => root != null;
        public CatAppearance Appearance => appearance;
        public CatBehaviour Behaviour => behaviour;
        public bool CareMenuOpen => radialOpen;
        public bool WardrobeOpen => wardrobeOpen;
        public void ShowCareMenu(bool value) => SetRadial(value);

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        private static void Bootstrap()
        {
            SceneManager.sceneLoaded -= OnSceneLoaded;
            SceneManager.sceneLoaded += OnSceneLoaded;
            Attach();
        }

        private static void OnSceneLoaded(Scene scene, LoadSceneMode mode) => Attach();

        private static void Attach()
        {
            var house = FindFirstObjectByType<HouseView>();
            if (house == null || house.cat == null || house.GetComponent<UIDocument>() == null ||
                Current != null && Current.house == house) return;
            var holder = new GameObject("Kedim");
            SceneManager.MoveGameObjectToScene(holder, house.gameObject.scene);
            Current = holder.AddComponent<CatHud>();
            Current.Init(house);
        }

        private void Init(HouseView owner)
        {
            house = owner;
            appearance = house.cat.gameObject.AddComponent<CatAppearance>();
            behaviour = house.cat.gameObject.AddComponent<CatBehaviour>();
            behaviour.Speech += Say;
            document = gameObject.AddComponent<UIDocument>();
            var sceneUi = house.GetComponent<UIDocument>();
            document.panelSettings = sceneUi.panelSettings;
            document.sortingOrder = sceneUi.sortingOrder + 3;
            document.visualTreeAsset = Resources.Load<VisualTreeAsset>("Cats/CatHud");
            house.pointerBlockers.Add(Blocks);
            house.tapHandlers.Insert(0, OnTap);
            house.insetProviders.Add(Insets);
        }

        private void Bind()
        {
            var tree = document.rootVisualElement;
            tree.pickingMode = PickingMode.Ignore;
            root = tree.Q("catRoot");
            wardrobe = root.Q("catWardrobe");
            stage = root.Q("catStage");
            stageImage = root.Q("catStageImage");
            tabs = root.Q("catTabs");
            radial = root.Q("catRadial");
            avatar = root.Q("catAvatar");
            wardrobeAvatar = root.Q("catWardrobeAvatar");
            open = root.Q<Button>("catOpen");
            save = root.Q<Button>("catSave");
            signature = root.Q<Button>("catSignature");
            options = root.Q<ScrollView>("catOptions");
            title = root.Q<Label>("catTitle");
            subtitle = root.Q<Label>("catSubtitle");
            reason = root.Q<Label>("catReason");
            speech = root.Q<Label>("catSpeech");
            open.clicked += OpenWardrobe;
            root.Q<Button>("catClose").clicked += CloseWardrobe;
            root.Q<Button>("catPet").clicked += () => Care("pet");
            root.Q<Button>("catPlay").clicked += () => Care("play");
            root.Q<Button>("catSleep").clicked += () => Care("sleep");
            root.Q<Button>("catFeed").clicked += Feed;
            save.clicked += Save;
            signature.clicked += () => behaviour.Perform(signatureVariant++ % 3);
            Show(speech, false);
        }

        private void Update()
        {
            if (!Ready)
            {
                if (document?.rootVisualElement?.Q("catRoot") == null) return;
                Bind();
            }
            if (store != HouseServices.Cats) BindStore();
            var pantry = PantryDirector.Current;
            var otherUi = EditingRig.Current?.Controller?.Active == true || pantry?.Open != null || pantry?.Busy == true;
            if (otherUi && wardrobeOpen) CloseWardrobe();
            Show(open, !otherUi && !wardrobeOpen);
            var visible = house.CatVisible;
            if (wasVisible != visible) appearance.SetVisible(wasVisible = visible);
            if (wardrobeOpen)
            {
                behaviour.LookAt(house.cat.transform.position + house.cat.transform.forward * 2 +
                    house.cat.transform.right * .65f + Vector3.up);
                if (Time.unscaledTime >= nextPortrait)
                {
                    nextPortrait = Time.unscaledTime + .08f;
                    refreshPortrait = true;
                }
            }
            if (radialOpen && (otherUi || !visible)) SetRadial(false);
            if (radialOpen)
            {
                // The ring grows with the cat's on-screen size so the buttons stay around it, not on its face.
                var (width, height) = CatPanelSize();
                radial.style.width = Mathf.Clamp(width * .8f + 90, 170, Mathf.Max(170, root.layout.width - 120));
                radial.style.height = Mathf.Clamp(height * .8f + 70, 136, Mathf.Max(136, root.layout.height * .45f));
                Place(radial, appearance.FocusBounds.center, radial.resolvedStyle.width, radial.resolvedStyle.height);
            }
            var speaking = speechUntil > Time.unscaledTime && visible && !radialOpen;
            Show(speech, speaking);
            if (speaking) Place(speech, appearance.Head.position + Vector3.up * .39f, speech.layout.width, speech.layout.height);
        }

        private void LateUpdate()
        {
            if (!refreshPortrait) return;
            refreshPortrait = false;
            if (SystemInfo.graphicsDeviceType == UnityEngine.Rendering.GraphicsDeviceType.Null) return;
            appearance.RenderPortrait(behaviour.PortraitProps);
            var image = Background.FromRenderTexture((RenderTexture)appearance.Portrait);
            avatar.style.backgroundImage = image;
            wardrobeAvatar.style.backgroundImage = image;
            stageImage.style.backgroundImage = image;
        }

        private void BindStore()
        {
            if (store != null)
            {
                store.Changed -= Refresh;
                store.Failed -= Say;
            }
            store = HouseServices.Cats;
            store.Changed += Refresh;
            store.Failed += Say;
            preview = null;
            Refresh();
        }

        public void OpenWardrobe()
        {
            if (wardrobeOpen || behaviour.Busy) return;
            SetRadial(false);
            wardrobeOpen = true;
            behaviour.CancelIdle();
            oldRoam = house.cat.roam;
            house.cat.roam = false;
            house.cat.Halt();
            house.SetNavigationVisible(false);
            Show(stage, true);
            Show(wardrobe, true);
            SelectTab("character");
        }

        public void CloseWardrobe()
        {
            if (!wardrobeOpen) return;
            wardrobeOpen = false;
            preview = null;
            Show(stage, false);
            Show(wardrobe, false);
            house.cat.roam = oldRoam;
            house.SetNavigationVisible(true);
            behaviour.LookAt(null);
            Refresh();
        }

        public void SelectTab(string name)
        {
            slot = name;
            preview = null;
            signatureVariant = 0;
            Refresh();
            options.scrollOffset = Vector2.zero;
        }

        public void TryOn(string id)
        {
            if (!wardrobeOpen || saving || !CatCatalog.Options(slot).Any(item => item.Id == id)) return;
            preview = id;
            signatureVariant = 0;
            Refresh();
        }

        private void Refresh()
        {
            string Value(string key) => slot == key && preview != null ? preview : store.Current(key);
            var character = Value("character");
            // A classic coat is previewed on Misket, while premium designs keep their own palette.
            var displayCharacter = wardrobeOpen && slot == "coat" && preview != null ? "misket" : character;
            var accessory = Value("accessory");
            // Keep a saved bow visible during a crown fitting. Firebase equips one item.
            var fittingCrown = wardrobeOpen && slot == "accessory" && preview == "crown" && store.Current("accessory") == "bow";
            appearance.Apply(displayCharacter, Value("coat"), fittingCrown ? "crown+bow" : accessory);
            behaviour.PreviewToy(wardrobeOpen && slot == "toy" ? preview : null);
            refreshPortrait = true;
            if (!wardrobeOpen) return;
            title.text = CatCatalog.Characters.First(item => item.Id == displayCharacter).Title;
            subtitle.text = $"{store.CareCount} bakım · Gardırop";
            tabs.Clear();
            foreach (var (key, label) in Tabs)
                tabs.Add(MakeOption(label, key == slot, () => SelectTab(key), "cat-tab"));

            var offset = options.scrollOffset;
            options.Clear();
            var current = store.Current(slot);
            var selected = CatCatalog.Options(slot).First(item => item.Id == (preview ?? current));
            foreach (var option in CatCatalog.Options(slot))
            {
                var locked = store.LockedReason(option);
                var suffix = option.Id == current ? "  ·  Seçili" : locked != null ? "  ·  " + locked : "";
                options.Add(MakeOption(option.Title + suffix, option.Id == selected.Id, () => TryOn(option.Id), "cat-option"));
            }
            options.scrollOffset = offset;
            var lockReason = store.LockedReason(selected);
            var sold = ShopOffer(selected, lockReason);
            reason.text = sold != null ? $"{sold.Title}: mağazada {sold.Price} Pati Parası" :
                lockReason ?? (preview != null && preview != current ? "Kedinde deniyorsun" : "");
            save.text = sold != null ? "Mağazaya git" : lockReason?.StartsWith("Mağazada", StringComparison.Ordinal) == true ? "Mağazada" :
                slot == "accessory" ? "Giy" : "Seç";
            save.SetEnabled(!saving && (lockReason == null && selected.Id != current || sold != null));
            Show(signature, slot == "character");
        }

        private static Button MakeOption(string label, bool selected, Action action, string css)
        {
            var button = new Button(action) { text = label };
            button.AddToClassList(css);
            button.EnableInClassList("cat-selected", selected);
            return button;
        }

        /// <summary>Pati Parası ile mağazada satılan (tüy gibi) kilitli seçenek; mağazaya kısayol için.</summary>
        private static Decor.DecorOffer ShopOffer(CatOption option, string lockReason) =>
            lockReason == "Mağazada" && Decor.DecorBridge.OpenShop != null ? Decor.DecorCatalog.Offer(option.Owned) : null;

        private async void Save()
        {
            if (!wardrobeOpen || preview == null || saving) return;
            var option = CatCatalog.Options(slot).FirstOrDefault(item => item.Id == preview);
            if (option != null && ShopOffer(option, store.LockedReason(option)) != null)
            {
                CloseWardrobe();
                Decor.DecorBridge.OpenShop?.Invoke();
                return;
            }
            var currentStore = store;
            var currentSlot = slot;
            var currentPreview = preview;
            saving = true;
            save.SetEnabled(false);
            string error = null;
            try { await currentStore.Select(currentSlot, currentPreview); }
            catch (Exception failure) { error = failure.Message; }
            finally
            {
                saving = false;
                if (this != null && store == currentStore)
                {
                    if (error == null && slot == currentSlot && preview == currentPreview) preview = null;
                    Refresh();
                    if (error != null) reason.text = error;
                }
            }
        }

        private void Feed()
        {
            SetRadial(false);
            var pantry = PantryDirector.Current;
            if (!behaviour.Busy && pantry != null) pantry.OpenCabinet("fridge");
        }

        private void Care(string action)
        {
            SetRadial(false);
            behaviour.Care(action);
        }

        private bool OnTap(Ray ray)
        {
            if (!Ready || !house.CatVisible || wardrobeOpen || EditingRig.Current?.Controller?.Active == true ||
                PantryDirector.Current?.Open != null || PantryDirector.Current?.Busy == true) return false;
            var onCat = appearance.WorldBounds.IntersectRay(ray);
            SetRadial(onCat && !radialOpen);
            if (!onCat) behaviour.CancelIdle();
            return onCat || behaviour.Busy;
        }

        private Vector2 Insets() => wardrobeOpen ? new Vector2(.39f, .02f) : Vector2.zero;

        private bool Blocks(Vector2 screen)
        {
            if (!Ready || root.panel == null) return false;
            var point = RuntimePanelUtils.ScreenToPanel(root.panel, new Vector2(screen.x, Screen.height - screen.y));
            return wardrobeOpen || open.resolvedStyle.display != DisplayStyle.None && open.worldBound.Contains(point) ||
                radialOpen && radial.worldBound.Contains(point);
        }

        private (float, float) CatPanelSize()
        {
            var camera = house.cameraRig.GetComponent<Camera>();
            var box = appearance.FocusBounds;
            Vector2 min = new(float.MaxValue, float.MaxValue), max = new(float.MinValue, float.MinValue);
            for (var i = 0; i < 8; i++)
            {
                var corner = box.center + Vector3.Scale(box.extents, new Vector3((i & 1) > 0 ? 1 : -1, (i & 2) > 0 ? 1 : -1, (i & 4) > 0 ? 1 : -1));
                var view = camera.WorldToViewportPoint(corner);
                min = Vector2.Min(min, view);
                max = Vector2.Max(max, view);
            }
            return ((max.x - min.x) * root.layout.width, (max.y - min.y) * root.layout.height);
        }

        private void Place(VisualElement element, Vector3 world, float width, float height)
        {
            if (float.IsNaN(width) || float.IsNaN(height)) return;
            // Viewport maths keeps working when the camera renders to a texture or Screen differs from the panel.
            var view = house.cameraRig.GetComponent<Camera>().WorldToViewportPoint(world);
            var point = new Vector2(view.x * root.layout.width, (1 - view.y) * root.layout.height);
            element.style.left = Mathf.Clamp(point.x - width * .5f, 5, Mathf.Max(5, root.layout.width - width - 5));
            element.style.top = Mathf.Clamp(point.y - height * .5f, 5, Mathf.Max(5, root.layout.height - height - 5));
        }

        private void Say(string text)
        {
            if (!Ready || string.IsNullOrWhiteSpace(text)) return;
            speech.text = text;
            speechUntil = Time.unscaledTime + Mathf.Clamp(1.4f + text.Length * .055f, 2.6f, 4.2f);
        }

        private void SetRadial(bool value)
        {
            radialOpen = value;
            Show(radial, value);
        }

        private static void Show(VisualElement element, bool visible) => element.EnableInClassList("cat-hidden", !visible);

        private void OnDestroy()
        {
            if (Current == this) Current = null;
            if (behaviour != null) behaviour.Speech -= Say;
            if (store != null)
            {
                store.Changed -= Refresh;
                store.Failed -= Say;
            }
            if (house == null) return;
            house.pointerBlockers.Remove(Blocks);
            house.tapHandlers.Remove(OnTap);
            house.insetProviders.Remove(Insets);
        }
    }
}
