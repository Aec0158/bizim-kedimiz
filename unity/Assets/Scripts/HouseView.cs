using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    [RequireComponent(typeof(UIDocument))]
    public sealed class HouseView : MonoBehaviour
    {
        public HouseRoom[] rooms;
        public RoomCameraController cameraRig;
        public CatWalker cat;
        public Transform roof, site, foliage;
        public Transform[] levels, upperWalls;

        /// <summary>Başka arayüzler (düzenleyici paneli) kameranın dokunuşunu yok saymasını istediği ekran bölgeleri.</summary>
        public readonly List<System.Func<Vector2, bool>> pointerBlockers = new();

        /// <summary>
        /// Ekranın alt/üst kısmını kapatan arayüzler (düzenleme tepsisi, kiler paneli) görünür alan payını bildirir:
        /// x = alttan, y = üstten kapanan ekran yüksekliği oranı. Kamera kadrajı bunlara göre yeniden sığar.
        /// </summary>
        public readonly List<System.Func<Vector2>> insetProviders = new();

        /// <summary>Kameradan önce dokunuşu alabilen sahne nesneleri (buzdolabı, kiler dolabı).</summary>
        public readonly List<System.Func<Ray, bool>> tapHandlers = new();

        public bool HandleTap(Ray ray)
        {
            foreach (var handler in tapHandlers)
                if (handler(ray))
                    return true;
            return false;
        }

        /// <summary>Alt (x) ve üst (y) arayüzlerin kapattığı ekran oranı; kamera görünür alanı buna göre ortalar.</summary>
        public Vector2 ViewInsets
        {
            get
            {
                var bottom = IsNavigationVisible ? MenuFraction : .06f;
                var top = .02f;
                foreach (var provider in insetProviders)
                {
                    var inset = provider();
                    // A HUD that has not been laid out yet reports NaN; it must never reach the camera.
                    if (float.IsFinite(inset.x)) bottom = Mathf.Max(bottom, inset.x);
                    if (float.IsFinite(inset.y)) top = Mathf.Max(top, inset.y);
                }
                return new Vector2(Mathf.Clamp(bottom, .06f, .7f), Mathf.Clamp(top, .02f, .3f));
            }
        }

        private bool IsNavigationVisible => navigation != null && navigation.style.display != DisplayStyle.None;

        public HouseRoom ActiveRoom { get; private set; }
        public int ActiveLevel { get; private set; } = -1;
        public bool CatVisible => ActiveLevel < 0 || ActiveLevel == CatLevel;

        private int CatLevel
        {
            get
            {
                var nearest = 0;
                var height = cat.transform.position.y;
                for (var i = 1; i < levels.Length; i++)
                    if (Mathf.Abs(height - LevelElevation(i)) < Mathf.Abs(height - LevelElevation(nearest)))
                        nearest = i;
                return nearest;
            }
        }

        private VisualElement navigation, levelMenu, roomPicker, viewControls;
        private ScrollView roomMenu;
        private Button roomToggle;
        private GameMenus gameMenus;
        private bool pickerOpen;
        private CutawayWall[][] cutaways;
        private CutawayBatches cutawayBatches;
        private bool cutawayBatchDirty;
        private int batchedLightingPeriod;
        private HouseLighting lighting;
        private Label catStatus;
        private Button lightingButton;
        private static readonly string[] PeriodNames = { "Gündüz", "Akşam", "Gece" };
        private readonly Dictionary<Color, Material> sectionPalette = new();
        private readonly Dictionary<Renderer, Material> originalWallMaterials = new();
        private Renderer[][] levelRenderers, wallRenderers, cutWallRenderers, cutCaps, roomRenderers;
        private Renderer[] roofRenderers, siteRenderers, siteFoliage, interiorFloors;
        private Renderer skin, shadow, marker;

        private void OnEnable()
        {
            var root = GetComponent<UIDocument>().rootVisualElement;
            root.pickingMode = PickingMode.Ignore;
            navigation = root.Q("rooms");
            // Oda gezinmesi her zaman açık: üstte kat seçimi, altında kaydırılabilir oda çipleri.
            // Evin içinde başka bir odanın zeminine dokunmak da o odaya geçirir.
            levelMenu = new VisualElement { name = "levels" };
            roomMenu = new ScrollView(ScrollViewMode.Horizontal) { name = "room-list" };
            roomMenu.horizontalScrollerVisibility = ScrollerVisibility.Hidden;
            roomMenu.verticalScrollerVisibility = ScrollerVisibility.Hidden;
            roomPicker = new VisualElement { name = "room-picker" };
            roomPicker.Add(levelMenu);
            roomPicker.Add(roomMenu);
            roomToggle = new Button { name = "room-toggle" };
            catStatus = new Label { name = "cat-level" };
            navigation.Add(roomPicker);
            SetRoomPicker(true);
            navigation.Add(catStatus);
            gameMenus = new GameMenus(navigation, this);
            lighting = cameraRig.GetComponent<HouseLighting>();
            viewControls = new VisualElement { name = "view-controls" };
            root.Add(viewControls);
            AddButton(viewControls, "", false, () => cameraRig.ResetView());
            viewControls[0].tooltip = "Görünümü sıfırla";
            var resetIcon = new VisualElement { pickingMode = PickingMode.Ignore };
            resetIcon.AddToClassList("view-reset-icon");
            resetIcon.style.backgroundImage = Resources.Load<Texture2D>("MenuIcons/icon-reset");
            viewControls[0].Add(resetIcon);
            if (lighting != null)
            {
                lightingButton = new Button(() => lighting.SelectPeriod((lighting.SelectedPeriod + 1) % PeriodNames.Length))
                {
                    text = PeriodNames[lighting.SelectedPeriod],
                    tooltip = "Gün saatini değiştir"
                };
                viewControls.Add(lightingButton);
            }
            cutaways = upperWalls.Select(g => g.GetComponentsInChildren<CutawayWall>()).ToArray();
            interiorFloors = rooms.Where(room => !room.outdoor)
                .SelectMany(room => levels[room.level].Find(room.id + " döşeme").GetComponentsInChildren<Renderer>())
                .ToArray();
            levelRenderers = levels.Select(g => g.GetComponentsInChildren<Renderer>()).ToArray();
            wallRenderers = upperWalls.Select(g => g.GetComponentsInChildren<Renderer>()).ToArray();
            cutWallRenderers = levels.Select(g =>
                g.Find("Kesit duvarları").GetComponentsInChildren<Renderer>()).ToArray();
            cutCaps = cutaways.Select(group => group
                .SelectMany(wall => wall.cap.GetComponentsInChildren<Renderer>()).ToArray()).ToArray();

            cutawayBatches = new CutawayBatches(transform, levelRenderers.SelectMany(group => group));

            roomRenderers = rooms.Select(g => g.GetComponentsInChildren<Renderer>()).ToArray();
            roofRenderers = roof.GetComponentsInChildren<Renderer>();
            siteRenderers = site.GetComponentsInChildren<Renderer>();
            siteFoliage = foliage?.GetComponentsInChildren<Renderer>()
                ?? System.Array.Empty<Renderer>();
            skin = cat.GetComponentInChildren<SkinnedMeshRenderer>();
            shadow = cat.contactShadow.GetComponent<Renderer>();
            marker = cat.marker.GetComponent<Renderer>();
            Select(rooms.First(room => room.id == "home"), true);
        }

        private void OnDisable()
        {
            gameMenus?.Dispose();
            navigation?.Clear();
            viewControls?.RemoveFromHierarchy();
            cutawayBatches?.Dispose();
            cutawayBatches = null;
            RestoreWallMaterials();
            foreach (var material in sectionPalette.Values)
                Destroy(material);
            sectionPalette.Clear();
        }

        private void RestoreWallMaterials()
        {
            foreach (var (renderer, material) in originalWallMaterials)
                if (renderer != null)
                    renderer.sharedMaterial = material;
            originalWallMaterials.Clear();
        }

        private void ApplyCutWallMaterials()
        {
            RestoreWallMaterials();
            if (ActiveLevel < 0)
                return;

            // The full-height shell bakes its own shadow into these faces.
            // Display the plan's material colors once that shell has been cut away.
            foreach (var renderer in cutWallRenderers[ActiveLevel].Concat(wallRenderers[ActiveLevel].Where(IsWallSurface)))
                SetSectionFinish(renderer, renderer.sharedMaterial.GetColor("_BaseColor") * new Color(.84f, .84f, .84f, 1));
            foreach (var renderer in cutCaps[ActiveLevel])
                SetSectionFinish(renderer, new Color32(226, 211, 186, 255));
        }

        private void SetSectionFinish(Renderer renderer, Color color)
        {
            var original = renderer.sharedMaterial;
            if (!sectionPalette.TryGetValue(color, out var section))
            {
                section = new Material(marker.sharedMaterial.shader);
                section.SetColor("_BaseColor", color);
                sectionPalette.Add(color, section);
            }
            originalWallMaterials.Add(renderer, original);
            renderer.sharedMaterial = section;
        }

        private static bool IsWallSurface(Renderer renderer)
        {
            var material = renderer.sharedMaterial;
            if (material == null || material.renderQueue >= 3000)
                return false;
            var name = material.name;
            return name.Contains("plaster") || name.Contains("Plaster") || name.Contains("stone") ||
                name.Contains("Stone") || name.Contains("bath_tile") || name.Contains("trim") || name.Contains("cinema") || name.Contains("cladding");
        }

        public void SelectLevel(int level, bool instant = false)
        {
            if (level < -1 || level >= levels.Length)
                return;
            SetView(level, null, instant);
        }

        public void Select(HouseRoom room, bool instant = false) =>
            SetView(room == null ? ActiveLevel : IsSiteRoom(room) ? -1 : room.level, room, instant);

        private static bool IsSiteRoom(HouseRoom room) => room.outdoor && room.level == 0;

        internal bool IsRoomVisible(HouseRoom room) => IsSiteRoom(room) || room.level == ActiveLevel;

        private void SetView(int level, HouseRoom room, bool instant)
        {
            ActiveRoom = room;
            ActiveLevel = level;
            ApplyVisibility();
            UpdateButtons();
            cameraRig.FrameVilla(room, level, LevelElevation(Mathf.Max(0, level)), instant);
        }

        private float LevelElevation(int level) => levels[level].position.y;

        internal void Follow(Vector3 position)
        {
            if (ActiveLevel < 0 || (ActiveLevel == CatLevel &&
                (ActiveRoom == null || ActiveRoom.Contains(position))))
                return;
            var room = rooms.FirstOrDefault(r => r.level == CatLevel && r.Contains(position));
            ActiveLevel = CatLevel;
            ActiveRoom = room;
            ApplyVisibility();
            UpdateButtons();
            cameraRig.FrameVilla(room, ActiveLevel, LevelElevation(ActiveLevel), false, true);
        }

        private void LateUpdate()
        {
            RefreshCutaways();
            if (lightingButton != null)
            {
                var period = PeriodNames[lighting.SelectedPeriod];
                if (lightingButton.text != period)
                    lightingButton.text = period;
            }
            skin.forceRenderingOff = shadow.forceRenderingOff = !CatVisible;
            marker.forceRenderingOff = ActiveLevel >= 0 &&
                Mathf.Abs(cat.marker.position.y - LevelElevation(ActiveLevel)) > 1.5f;
            var text = CatVisible ? "" : "Misket " + (CatLevel == 0 ? "zemin katta" : "üst katta");
            if (catStatus.text != text)
            {
                catStatus.text = text;
                catStatus.style.display = text.Length == 0 ? DisplayStyle.None : DisplayStyle.Flex;
            }
        }

        private void UpdateButtons()
        {
            levelMenu.Clear();
            roomMenu.Clear();
            UpdateRoomCaption();
            for (var i = -1; i < levels.Length; i++)
            {
                var level = i;
                AddButton(levelMenu, level < 0 ? "Dış" : level == 0 ? "Zemin" : "Üst", level == ActiveLevel,
                    () => SelectLevel(level));
            }
            foreach (var room in rooms.Where(room => ActiveLevel < 0 ? IsSiteRoom(room) : room.level == ActiveLevel && !IsSiteRoom(room)))
            {
                AddButton(roomMenu, room.title, room == ActiveRoom, () => Pick(room, null));
                if (room == ActiveRoom)
                {
                    var chip = roomMenu.contentContainer[roomMenu.contentContainer.childCount - 1];
                    roomMenu.schedule.Execute(() => roomMenu.ScrollTo(chip)).StartingIn(30);
                }
            }
        }

        /// <summary>Kullanıcı bir oda seçti (çipten ya da zemine dokunarak): kamera odaya geçer, karakter yürür.</summary>
        public event System.Action<HouseRoom, Vector3?> RoomPicked;

        private void Pick(HouseRoom room, Vector3? point)
        {
            Select(room);
            RoomPicked?.Invoke(room, point);
        }

        private void SetRoomPicker(bool open)
        {
            pickerOpen = open;
            roomPicker.style.display = open ? DisplayStyle.Flex : DisplayStyle.None;
            UpdateRoomCaption();
        }

        private void UpdateRoomCaption()
        {
            if (roomToggle == null) return;
            var place = ActiveRoom?.title ?? (ActiveLevel < 0 ? "Dış alan" : ActiveLevel == 0 ? "Zemin kat" : "Üst kat");
            roomToggle.text = $"{(pickerOpen ? "Odaları gizle" : "Oda değiştir")}  ·  {place}";
        }

        private static void AddButton(VisualElement parent, string title, bool selected, System.Action action)
        {
            var button = new Button(action) { text = title };
            button.EnableInClassList("selected", selected);
            parent.Add(button);
        }

        private void ApplyVisibility()
        {
            cutawayBatchDirty = true;
            var exterior = ActiveLevel < 0;
            Show(roofRenderers, exterior);
            ApplyCutWallMaterials();
            Show(siteRenderers, true);
            Show(siteFoliage, true);
            for (var i = 0; i < levels.Length; i++)
            {
                Show(levelRenderers[i], exterior || i <= ActiveLevel);
                Show(wallRenderers[i], exterior || i <= ActiveLevel);
                foreach (var cutaway in cutaways[i])
                    cutaway.Invalidate();
            }
            if (exterior)
                Show(interiorFloors, false);
            for (var i = 0; i < rooms.Length; i++)
                Show(roomRenderers[i], IsRoomVisible(rooms[i]));
        }

        public void RefreshCutaways()
        {
            if (cutaways == null)
                return;
            var position = cameraRig.transform.position;
            for (var i = 0; i < cutaways.Length; i++)
                if (ActiveLevel < 0 || i <= ActiveLevel)
                    foreach (var cutaway in cutaways[i])
                        cutawayBatchDirty |= cutaway.UpdateVisibility(position,
                            ActiveLevel < 0 || i < ActiveLevel, ActiveRoom);

            var lightingPeriod = lighting?.AppliedPeriod ?? -1;
            if (!cutawayBatchDirty && batchedLightingPeriod == lightingPeriod)
                return;
            cutawayBatches?.Refresh();
            cutawayBatchDirty = false;
            batchedLightingPeriod = lightingPeriod;
        }

        public void SetNavigationVisible(bool visible) =>
            navigation.style.display = visible ? DisplayStyle.Flex : DisplayStyle.None;

        public float NavigationFraction => ViewInsets.x;

        private float MenuFraction
        {
            get
            {
                var root = navigation?.parent;
                if (root == null || root.layout.height <= 0 ||
                    float.IsNaN(root.layout.height) || float.IsNaN(navigation.worldBound.yMin))
                    return ActiveLevel < 0 ? .14f : .25f;
                // A selection can change the menu before the next layout pass.
                var fraction = 1 - (navigation.worldBound.yMin - root.worldBound.yMin) / root.layout.height;
                return Mathf.Clamp(Mathf.Max(ActiveLevel < 0 ? .12f : .24f, fraction), .12f, .55f);
            }
        }

        private static void Show(Renderer[] renderers, bool visible)
        {
            foreach (var renderer in renderers)
                renderer.forceRenderingOff = !visible;
        }

        public bool IsNavigation(Vector2 screen)
        {
            var panel = navigation?.panel;
            if (panel == null)
                return false;
            var point = RuntimePanelUtils.ScreenToPanel(panel, new Vector2(screen.x, Screen.height - screen.y));
            foreach (var blocker in pointerBlockers)
                if (blocker(screen))
                    return true;
            return (gameMenus?.IsOpen ?? false) || viewControls.worldBound.Contains(point) ||
                navigation.style.display != DisplayStyle.None && navigation.worldBound.Contains(point);
        }

        /// <summary>Etkin odada boş zemine dokunulunca (önce bunlar sorulur; biri true dönerse kedi yürümez).</summary>
        public readonly List<System.Func<Vector3, bool>> groundHandlers = new();

        public event System.Func<Vector3, bool> GroundTapped
        {
            add => groundHandlers.Add(value);
            remove => groundHandlers.Remove(value);
        }

        public bool TapGround(Ray ray)
        {
            HouseRoom nearest = null;
            RaycastHit closest = default;
            var distance = 140f;
            foreach (var room in rooms)
            {
                if ((ActiveLevel >= 0 && room.level != ActiveLevel) ||
                    (ActiveLevel < 0 && !IsSiteRoom(room)))
                    continue;
                foreach (var floor in room.surfaces)
                {
                    if (!floor.Raycast(ray, out var hit, distance))
                        continue;
                    nearest = room;
                    closest = hit;
                    distance = hit.distance;
                }
            }

            if (nearest == null)
                return false;
            if (nearest == ActiveRoom || ActiveLevel < 0)
            {
                if (Physics.RaycastAll(ray, Mathf.Max(0, closest.distance - .06f))
                    .Any(hit => ActiveRoom != null && hit.transform.IsChildOf(ActiveRoom.transform)))
                    return false;
                foreach (var handler in groundHandlers)
                    if (handler(closest.point))
                        return true;
                return cat.WalkTo(closest.point);
            }
            // Başka bir odaya dokunuldu: o odaya geç; karakter (yoksa kedi) oraya yürür.
            Pick(nearest, closest.point);
            if (RoomPicked == null) cat.WalkTo(closest.point);
            return true;
        }
    }
}
