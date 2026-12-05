using System;
using System.Collections;
using System.Linq;
using BizimKedimiz.Data;
using BizimKedimiz.Editing;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace BizimKedimiz.Pantry
{
    /// <summary>
    /// Kiler akışını yönetir: buzdolabı ve kiler dolabını sahneye ekler, açılışta kamerayı dolaba yaklaştırır,
    /// "Mama ver" ile kabı doldurup Misket'i kaba yürütür, sonra bakım kaydını yazar.
    /// </summary>
    public sealed class PantryDirector : MonoBehaviour
    {
        private const long BowlFullMs = 900000;

        public static PantryDirector Current { get; private set; }

        public HouseView House { get; private set; }
        public PantryHud Hud { get; private set; }
        public PantryCabinet Fridge { get; private set; }
        public PantryCabinet Cabinet { get; private set; }
        public PantryCabinet Open { get; private set; }
        public BowlFill FoodBowl { get; private set; }
        public BowlFill WaterBowl { get; private set; }
        public bool Busy { get; private set; }
        /// <summary>Son mama/ödül akışı bitince (true: kayıt yazıldı).</summary>
        public event Action<bool> FlowFinished;

        private IPantrySource source;
        private bool dirty = true;
        private bool pendingFeed;
        private float nextCheck;
        private Material material;
        private Camera cam;
        private ItemVisual fridgeVisual, cabinetVisual;
        private HouseRoom kitchen, laundry;

        public static void Create(HouseView house)
        {
            var go = new GameObject("Kiler");
            go.AddComponent<PantryDirector>().Build(house);
        }

        public PantryCabinet Find(string id) => id == "fridge" ? Fridge : id == "pantry" ? Cabinet : null;

        private void Build(HouseView house)
        {
            House = house;
            Current = this;
            cam = house.cameraRig.GetComponent<Camera>();
            var marker = house.cat != null && house.cat.marker != null ? house.cat.marker.GetComponent<Renderer>() : null;
            var shader = Shader.Find("Universal Render Pipeline/Lit") ?? marker?.sharedMaterial.shader;
            material = shader != null ? new Material(shader) { name = "Kiler dolabı" } : null;
            material?.EnableKeyword("_EMISSION");

            kitchen = house.rooms.FirstOrDefault(r => r.id == "feed");
            laundry = house.rooms.FirstOrDefault(r => r.id == "laundry");

            Hud = gameObject.AddComponent<PantryHud>();
            Hud.Init(house.GetComponent<UnityEngine.UIElements.UIDocument>());
            Hud.CloseRequested += CloseCabinet;
            Hud.PillClicked += OpenCabinet;
            Hud.FeedRequested += variety => StartCoroutine(FeedFlow(variety));
            Hud.TreatRequested += variety => StartCoroutine(TreatFlow(variety));
            house.pointerBlockers.Add(Hud.Blocks);
            house.insetProviders.Add(Hud.Insets);
            house.tapHandlers.Add(OnTap);
        }

        private void BindFurniture()
        {
            var presenter = EditingRig.Current?.Presenter;
            if (presenter == null || presenter.House != House) return;
            var fridge = presenter.Visuals.FirstOrDefault(v => v.Data.room == "feed" &&
                v.Def.id is "stock_feed_fridge" or "fridge");
            var pantry = presenter.Visuals.FirstOrDefault(v => v.Def.id == "stock_laundry_pantry_shelf" &&
                v.Data.room == "laundry");
            if (fridgeVisual != fridge)
            {
                fridgeVisual = fridge;
                Fridge = BindCabinet(Fridge, fridge, kitchen, true);
            }
            if (cabinetVisual != pantry)
            {
                cabinetVisual = pantry;
                Cabinet = BindCabinet(Cabinet, pantry, laundry, false);
            }
            var food = BindBowl(presenter, AnchorKind.Food, BowlKind.Food);
            var water = BindBowl(presenter, AnchorKind.Water, BowlKind.Water);
            dirty |= FoodBowl != food || WaterBowl != water;
            FoodBowl = food;
            WaterBowl = water;
        }

        private PantryCabinet BindCabinet(PantryCabinet previous, ItemVisual visual, HouseRoom room, bool cold)
        {
            if (previous != null)
            {
                if (Open == previous) CloseCabinet();
                Destroy(previous.gameObject);
            }
            if (visual == null || room == null) return null;
            var bounds = visual.LocalBounds;
            var floor = visual.transform.TransformPoint(new Vector3(bounds.center.x, bounds.min.y, bounds.center.z));
            var cabinet = PantryCabinet.Build(room, cold ? "fridge" : "pantry", cold ? "Buzdolabı" : "Kiler",
                cold, floor, visual.transform.eulerAngles.y, bounds.size,
                cold ? new Color(.94f, .92f, .86f) : new Color(.71f, .55f, .38f),
                cold ? new Color(.98f, .97f, .94f) : new Color(.86f, .74f, .56f), visual, material);
            cabinet.transform.SetParent(visual.transform, true);
            return cabinet;
        }

        private BowlFill BindBowl(LayoutPresenter presenter, AnchorKind anchor, BowlKind kind)
        {
            var visual = presenter.Visuals.FirstOrDefault(v => v.Data.room == "feed" && v.Def.anchor == anchor);
            var renderer = visual?.Renderers.FirstOrDefault();
            return renderer != null ? renderer.GetComponent<BowlFill>() ?? BowlFill.Attach(renderer, kind, material) : null;
        }

        private bool Editing => EditingRig.Current != null && EditingRig.Current.Controller != null &&
            EditingRig.Current.Controller.Active;

        private void OnDestroy()
        {
            if (Current == this)
                Current = null;
            if (House == null || Hud == null)
                return;
            House.pointerBlockers.Remove(Hud.Blocks);
            House.insetProviders.Remove(Hud.Insets);
            House.tapHandlers.Remove(OnTap);
            if (source != null)
                source.Changed -= MarkDirty;
        }

        private void MarkDirty() => dirty = true;

        // Web'deki gibi: kilerde başlangıç paketi hiç verilmediyse bir kez ver. Hata sessizce uyarı olur.
        private static async void AskStarter(IPantrySource target)
        {
            try { await target.EnsureStarter(); }
            catch (Exception error) { Debug.LogWarning("Kiler başlangıç paketi: " + error.Message); }
        }

        private bool OnTap(Ray ray)
        {
            if (Editing || Busy || House.ActiveLevel < 0)
                return false;
            PantryCabinet best = null;
            var distance = float.MaxValue;
            foreach (var cabinet in new[] { Fridge, Cabinet })
                if (cabinet != null && (cabinet.Room == House.ActiveRoom || cabinet == Open) &&
                    cabinet.Raycast(ray, out var hit) && hit < distance)
                    (best, distance) = (cabinet, hit);
            if (best == null || best == Open)
                return false;
            OpenCabinet(best.Id);
            return true;
        }

        public void OpenCabinet(string id)
        {
            var cabinet = Find(id);
            if (cabinet == null || Editing || cabinet == Open)
                return;
            if (Open != null)
                Close(false);
            if (House.ActiveRoom != cabinet.Room)
                House.Select(cabinet.Room, true);
            Open = cabinet;
            cabinet.SetOpen(true);
            House.SetNavigationVisible(false);
            Refresh();
            var focus = cabinet.Bounds;
            focus.Expand(new Vector3(.2f, 0, .2f));
            House.cameraRig.FocusBounds(focus, cabinet.transform.eulerAngles.y + 22f, 40f);
        }

        public void CloseCabinet() => Close(true);

        private void Close(bool restoreCamera)
        {
            if (Open == null)
                return;
            Open.SetOpen(false);
            Open = null;
            Hud.Hide();
            House.SetNavigationVisible(true);
            if (restoreCamera)
                House.cameraRig.ReleaseFocus();
        }

        private void Update()
        {
            BindFurniture();
            var current = PantryAccess.Source;
            if (current != source)
            {
                if (source != null)
                    source.Changed -= MarkDirty;
                source = current;
                source.Changed += MarkDirty;
                dirty = true;
                AskStarter(source);
            }
            if (Open != null && (Editing || House.ActiveRoom != Open.Room))
                Close(!Editing);
            if (dirty || Time.unscaledTime >= nextCheck)
            {
                dirty = false;
                nextCheck = Time.unscaledTime + 1f;
                Refresh();
            }
            PlacePills();
        }

        private static long NowMs() => HouseServices.Session != null && !PantryAccess.IsLocal
            ? HouseServices.Session.ServerNow
            : DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

        private void Refresh()
        {
            var pantry = source?.Current ?? new JObject();
            var meal = pantry["use"]?["food"];
            var at = meal?["at"]?.Type is JTokenType.Integer or JTokenType.Float ? (long)meal["at"] : 0;
            var variety = (string)meal?["variety"];
            var recent = at > 0 && NowMs() - at < BowlFullMs;
            if (FoodBowl != null && (!pendingFeed))
            {
                Color? tint = null;
                if (variety != null && PantryCatalog.Find(variety) is PantryVariety v && ColorUtility.TryParseHtmlString(v.Color, out var c))
                    tint = c;
                FoodBowl.SetFull(recent, variety, tint);
            }
            WaterBowl?.SetFull(!PantryModel.Summary(pantry, "water").Empty);
            if (Open != null)
            {
                Open.Refresh(pantry);
                Hud.Show(Open, pantry);
            }
        }

        private void PlacePills()
        {
            if (Hud == null || !Hud.Ready)
                return;
            var pantry = source?.Current;
            var alerts = PantryModel.StorageAlerts(pantry);
            var show = !Editing && House.ActiveLevel >= 0 && Open == null && !Busy;
            foreach (var (cabinet, alert) in new[] { (Fridge, alerts.Fridge), (Cabinet, alerts.Pantry) })
            {
                if (cabinet == null)
                    continue;
                var anchor = cabinet.Bounds.center + Vector3.up * (cabinet.Bounds.extents.y + .08f);
                Hud.PlacePill(cabinet.Id, alert ? cabinet.Title + " · Az kaldı" : cabinet.Title, alert, anchor, cam,
                    show && House.ActiveRoom == cabinet.Room);
            }
        }

        // — Akışlar —

        private IEnumerator FeedFlow(string preferred)
        {
            if (Busy)
                yield break;
            var pantry = source.Current;
            var id = PantryModel.ResolveVariety(pantry, "food", preferred);
            if (id == null)
            {
                Hud.Toast(PantryCatalog.SlotEmpty("food"));
                yield break;
            }
            SetBusy(true);
            // Mama kabı mutfakta: paneli kapat, mutfağı göster, kabı doldur, Misket'i yürüt.
            CloseCabinet();
            var kitchen = House.rooms.First(r => r.id == "feed");
            if (House.ActiveRoom != kitchen)
                House.Select(kitchen);
            pendingFeed = true;
            if (FoodBowl != null)
            {
                ColorUtility.TryParseHtmlString(PantryCatalog.Find(id).Color, out var tint);
                FoodBowl.SetFull(true, id, tint);
            }
            if (FoodBowl != null && House.cat != null && House.cat.Approach(FoodBowl.transform.position))
            {
                var deadline = Time.unscaledTime + 15f;
                yield return null;
                while (House.cat.Walking && Time.unscaledTime < deadline)
                    yield return null;
            }
            var task = source.Feed(id);
            while (!task.IsCompleted)
                yield return null;
            pendingFeed = false;
            var applied = false;
            if (task.IsFaulted)
                Hud.Toast(task.Exception.GetBaseException().Message);
            else if (!task.Result)
                Hud.Toast("Misket henüz tok; biraz sonra tekrar dene.");
            else
            {
                applied = true;
                House.cat?.GetComponent<Cats.CatBehaviour>()?.Eat();
                Hud.Toast($"Misket'e {PantryCatalog.Find(id).Title} mama verildi.");
            }
            dirty = true;
            SetBusy(false);
            FlowFinished?.Invoke(applied);
        }

        private IEnumerator TreatFlow(string variety)
        {
            if (Busy)
                yield break;
            SetBusy(true);
            var task = source.Treat(variety);
            while (!task.IsCompleted)
                yield return null;
            var applied = false;
            if (task.IsFaulted)
                Hud.Toast(task.Exception.GetBaseException().Message);
            else
            {
                applied = task.Result;
                Hud.Toast($"Misket'e {PantryCatalog.Find(variety)?.Title ?? "ödül"} verildi.");
            }
            dirty = true;
            SetBusy(false);
            FlowFinished?.Invoke(applied);
        }

        private void SetBusy(bool value)
        {
            Busy = value;
            Hud.SetBusy(value);
        }
    }

    public static class PantryBootstrap
    {
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        private static void Start()
        {
            SceneManager.sceneLoaded -= OnSceneLoaded;
            SceneManager.sceneLoaded += OnSceneLoaded;
            Attach();
        }

        private static void OnSceneLoaded(Scene scene, LoadSceneMode mode) => Attach();

        public static void Attach()
        {
            var house = UnityEngine.Object.FindFirstObjectByType<HouseView>();
            if (house == null || house.rooms == null || house.rooms.Length == 0 || house.cameraRig == null)
                return;
            if (PantryDirector.Current != null && PantryDirector.Current.House == house)
                return;
            PantryDirector.Create(house);
        }
    }
}
