using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace BizimKedimiz.Editing
{
    /// <summary>
    /// Düzenleme modu: eşya seçme, sürükleme (0,1 m ızgara), döndürme, renk, kaldırma, katalogdan ekleme,
    /// geri al ve kaydet. Kamera tek parmak girdisini <see cref="IPointerClaimer"/> ile bize devreder.
    /// </summary>
    public sealed class EditModeController : MonoBehaviour, IPointerClaimer
    {
        private const float DragStartPixels = 14f;
        /// <summary>Düzenlerken kamera daha dik bakar; dikey telefon ekranında oda daha büyük görünür.</summary>
        public const float EditPitch = 66f;

        private HouseView house;
        private LayoutPresenter presenter;
        private EditHud hud;
        private Camera cam;
        private ILayoutStore editStore;
        private ILayoutStoreFeedback feedback;

        private ItemVisual claimed;
        private Vector2 downScreen;
        private Vector2 grabOffset;
        private bool dragging;
        private PlacedItem dragStart;
        private PlacementIssue lastIssue;
        private string selectedId;

        /// <summary>Düzenleme başladı (oturum kuruldu).</summary>
        public event System.Action Entered;
        /// <summary>Düzenleme bitti: true = kaydedildi, false = vazgeçildi.</summary>
        public event System.Action<bool> Exited;
        /// <summary>Çalışma kopyası değişti (taslak kaydı için).</summary>
        public event System.Action SessionChanged;

        public bool Active { get; private set; }
        public LayoutEditSession Session { get; private set; }
        public string SelectedId => selectedId;
        public PlacementIssue LastIssue => lastIssue;
        public bool Dragging => dragging;

        public void Init(HouseView houseView, LayoutPresenter layoutPresenter, EditHud editHud)
        {
            house = houseView;
            presenter = layoutPresenter;
            hud = editHud;
            cam = house.cameraRig.GetComponent<Camera>();
            house.pointerBlockers.Add(hud.Blocks);
            house.insetProviders.Add(hud.Insets);
            hud.ToggleRequested += () => { if (!Active) Enter(); };
            hud.DoneRequested += () => Exit(true);
            hud.UndoRequested += Undo;
            hud.RotateRequested += () => RotateSelected();
            hud.RemoveRequested += () => RemoveSelected();
            hud.CloseRequested += () => Select(null);
            hud.ColorPicked += hex => ColorSelected(hex);
            hud.ItemChosen += def => AddItem(def);
        }

        private void OnDestroy()
        {
            if (feedback != null)
                feedback.Failed -= ShowStoreFailure;
            if (house != null)
            {
                if (Active)
                    house.SetNavigationVisible(true);
                house.pointerBlockers.Remove(hud.Blocks);
                house.insetProviders.Remove(hud.Insets);
                if (house.cameraRig != null && house.cameraRig.claimer == (IPointerClaimer)this)
                    house.cameraRig.claimer = null;
            }
        }

        public void Enter()
        {
            if (Active)
                return;
            editStore = LayoutStoreLocator.Get();
            if (feedback != null)
                feedback.Failed -= ShowStoreFailure;
            feedback = editStore as ILayoutStoreFeedback;
            if (feedback != null)
                feedback.Failed += ShowStoreFailure;
            Session = new LayoutEditSession(editStore, presenter.Rooms, presenter.Openings) { Step = GridStep };
            house.SetNavigationVisible(false);
            house.cameraRig.PreferPitch(EditPitch);
            Active = true;
            presenter.Suspended = true;
            house.cameraRig.claimer = this;
            hud.SetEditing(true);
            Select(null);
            RefreshUndo();
            Entered?.Invoke();
        }

        /// <summary>Izgaraya hizalama: açıkken 25 cm, kapalıyken 10 cm adım.</summary>
        public static bool GridSnap
        {
            get => PlayerPrefs.GetInt(GridSnapKey, 0) == 1;
            set
            {
                PlayerPrefs.SetInt(GridSnapKey, value ? 1 : 0);
                PlayerPrefs.Save();
            }
        }

        private const string GridSnapKey = "edit-grid-snap";
        private static float GridStep => GridSnap ? Placement.CoarseGrid : Placement.Grid;

        public void SetGridSnap(bool value)
        {
            GridSnap = value;
            if (Session != null)
                Session.Step = GridStep;
        }

        /// <summary>Yöneticinin oturumu dışarıdan değiştirdiği durumlarda (kopya, koleksiyon, taslak) görünümü tazeler.</summary>
        public void Refresh(string select = null)
        {
            if (!Active)
                return;
            presenter.Sync(Session.Items);
            Select(select ?? selectedId);
            RefreshUndo();
            SessionChanged?.Invoke();
        }

        public PlacementIssue DuplicateSelected()
        {
            if (!Active || selectedId == null)
                return PlacementIssue.UnknownItem;
            var issue = Session.Duplicate(selectedId, out var copy);
            if (issue != PlacementIssue.None)
            {
                hud.Toast(Placement.Describe(issue));
                return issue;
            }
            hud.Toast((ItemCatalog.Get(copy.product)?.title ?? "Eşya") + " çoğaltıldı");
            Refresh(copy.id);
            return issue;
        }

        public void Exit(bool save)
        {
            if (!Active)
                return;
            Select(null);
            EndDrag();
            Active = false;
            presenter.Suspended = false;
            presenter.Sync(editStore.Current);
            if (house.cameraRig.claimer == (IPointerClaimer)this)
                house.cameraRig.claimer = null;
            hud.SetEditing(false);
            house.SetNavigationVisible(true);
            house.cameraRig.PreferPitch(null);
            if (save)
            {
                hud.Toast(Session.IsDirty || Decor.RoomLooks.HasDrafts ? "Düzen kaydediliyor" : "Değişiklik yok");
                Session.Commit(editStore);
            }
            else
                hud.Toast("Değişikliklerden vazgeçildi");
            Exited?.Invoke(save);
        }

        private void ShowStoreFailure(string message) => hud.Toast(message, 4f);

        // — Seçim —

        public void Select(string id)
        {
            if (selectedId != null)
                presenter.Visual(selectedId)?.SetFrame(false, false, presenter.FrameValid, presenter.FrameInvalid);
            selectedId = id != null && Session?.Get(id) != null ? id : null;
            var item = selectedId == null ? null : Session.Get(selectedId);
            hud.SetSelection(item == null ? null : ItemCatalog.Get(item.product), item);
            if (item != null)
                presenter.Visual(selectedId)?.SetFrame(true, false, presenter.FrameValid, presenter.FrameInvalid);
        }

        private void Changed()
        {
            presenter.Sync(Session.Items);
            if (selectedId != null && Session.Get(selectedId) == null)
                Select(null);
            else
                Select(selectedId);
            RefreshUndo();
            SessionChanged?.Invoke();
        }

        private void RefreshUndo() => hud.SetUndo(Session.CanUndo, Session.UndoDepth);

        // — Düğmeler —

        public PlacementIssue RotateSelected()
        {
            if (selectedId == null)
                return PlacementIssue.UnknownItem;
            var issue = Session.Rotate(selectedId);
            if (issue != PlacementIssue.None)
                hud.Toast(Placement.Describe(issue));
            Changed();
            return issue;
        }

        public void ColorSelected(string hex)
        {
            if (selectedId != null && Session.SetColor(selectedId, hex))
                Changed();
        }

        public void RemoveSelected()
        {
            if (selectedId == null)
                return;
            var def = ItemCatalog.Get(Session.Get(selectedId)?.product);
            if (Session.Remove(selectedId))
                hud.Toast((def?.title ?? "Eşya") + " envantere kaldırıldı");
            Select(null);
            Changed();
        }

        public void Undo()
        {
            if (Active && Session.Undo())
            {
                presenter.Sync(Session.Items);
                Select(selectedId);
                RefreshUndo();
                SessionChanged?.Invoke();
            }
        }

        public PlacementIssue AddItem(ItemDef def)
        {
            if (!Active)
                return PlacementIssue.UnknownItem;
            if (def.Locked)
            {
                hud.Toast(def.title + " mağazada kilitli · " + def.price + " Pati Parası");
                return PlacementIssue.Locked;
            }
            var level = house.ActiveLevel < 0 ? 0 : house.ActiveLevel;
            var floorY = presenter.Rooms.FirstOrDefault(r => r.level == level)?.floorY ?? 0;
            var point = ViewCenterOnFloor(floorY);
            var room = house.ActiveRoom != null ? presenter.RoomOf(house.ActiveRoom.id) : Session.RoomAt(point, level);
            if (room == null)
                room = presenter.Rooms.Where(r => r.level == level && (!def.IsWall || !r.outdoor))
                    .OrderBy(r => (Center(r) - point).sqrMagnitude).FirstOrDefault();
            if (room == null)
            {
                hud.Toast("Önce bir oda seç");
                return PlacementIssue.OutsideRoom;
            }
            if (!room.Contains(point))
                point = Center(room);
            var issue = Session.TryAdd(def, room.id, point, out var item);
            if (issue != PlacementIssue.None)
            {
                hud.Toast(Placement.Describe(issue));
                return issue;
            }
            presenter.Sync(Session.Items);
            Select(item.id);
            RefreshUndo();
            SessionChanged?.Invoke();
            return issue;
        }

        private static Vector2 Center(PlacementRoom r)
        {
            var sum = Vector2.zero;
            foreach (var p in r.polygon)
                sum += p;
            var c = sum / r.polygon.Length;
            if (r.Contains(c))
                return c;
            return r.polygon.OrderBy(p => (p - c).sqrMagnitude).First() * .5f + c * .5f;
        }

        private Vector2 ViewCenterOnFloor(float floorY)
        {
            var bottom = Mathf.Clamp(house.NavigationFraction + .2f, .2f, .75f);
            var ray = cam.ViewportPointToRay(new Vector3(.5f, (1 + bottom) * .5f, 0));
            return new Plane(Vector3.up, new Vector3(0, floorY, 0)).Raycast(ray, out var d)
                ? ToPlan(ray.GetPoint(d))
                : ToPlan(cam.transform.position + cam.transform.forward * 6);
        }

        private static Vector2 ToPlan(Vector3 p) => new(p.x, p.z);

        // — Sürükleme —

        private Vector2? GroundPoint(Vector2 screen, float y)
        {
            var ray = cam.ScreenPointToRay(screen);
            return new Plane(Vector3.up, new Vector3(0, y, 0)).Raycast(ray, out var d) ? ToPlan(ray.GetPoint(d)) : null;
        }

        private float DragPlaneY(ItemVisual visual, PlacedItem item)
        {
            var room = presenter.RoomOf(item.room);
            var y = room?.floorY ?? 0;
            return visual.Def.IsWall ? y + visual.Def.mountY + visual.Def.h * .5f : y;
        }

        public bool Claim(Vector2 screen)
        {
            if (!Active || dragging)
                return false;
            var hit = presenter.Pick(cam.ScreenPointToRay(screen));
            if (hit == null)
                return false;
            claimed = hit;
            downScreen = screen;
            dragging = false;
            var item = Session.Get(hit.Data.id);
            var ground = GroundPoint(screen, DragPlaneY(hit, item));
            grabOffset = ground.HasValue ? new Vector2(item.x, item.z) - ground.Value : Vector2.zero;
            return true;
        }

        public void Drag(Vector2 screen)
        {
            if (claimed == null)
                return;
            if (!dragging)
            {
                if ((screen - downScreen).magnitude < DragStartPixels * Screen.height / 1200f)
                    return;
                dragging = true;
                var id = claimed.Data.id;
                Select(id);
                dragStart = LocalLayoutStore.Clone(Session.Get(id));
                Session.Checkpoint();
                lastIssue = PlacementIssue.None;
            }
            DragTo(screen);
        }

        private void DragTo(Vector2 screen)
        {
            var id = claimed.Data.id;
            var current = Session.Get(id);
            var room = presenter.RoomOf(current.room);
            var ground = GroundPoint(screen, DragPlaneY(claimed, current));
            if (!ground.HasValue || room == null)
                return;
            lastIssue = Session.Candidate(id, ground.Value + grabOffset, room.level, out var candidate);
            if (candidate == null)
                return;
            var candidateRoom = presenter.RoomOf(candidate.room) ?? room;
            claimed.Place(candidate, candidateRoom.floorY);
            var invalid = lastIssue != PlacementIssue.None;
            claimed.ApplyTint(invalid);
            claimed.SetFrame(true, invalid, presenter.FrameValid, presenter.FrameInvalid);
            if (!invalid)
                Session.Apply(candidate);
        }

        public void Release(Vector2 screen, bool cancelled)
        {
            if (claimed == null)
                return;
            var id = claimed.Data.id;
            var wasDragging = dragging;
            var issue = lastIssue;
            EndDrag();
            if (wasDragging)
            {
                if (Session.Get(id) != null && LayoutEditSession.Same(Session.Get(id), dragStart))
                    Session.Undo();
                if (issue != PlacementIssue.None && !cancelled)
                    hud.Toast(Placement.Describe(issue));
                Changed();
            }
            else if (!cancelled)
                Select(id);
        }

        private void EndDrag()
        {
            dragging = false;
            claimed = null;
            lastIssue = PlacementIssue.None;
        }

        // — Test/araç yardımcıları —

        /// <summary>Verilen eşyanın ekrandaki konumu (piksel, y yukarı).</summary>
        public Vector2 ScreenPositionOf(string id)
        {
            var v = presenter.Visual(id);
            var p = cam.WorldToScreenPoint(v.transform.TransformPoint(v.LocalBounds.center));
            return new Vector2(p.x, p.y);
        }
    }
}
