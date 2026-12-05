using BizimKedimiz.Editing;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.EnhancedTouch;
using Touch = UnityEngine.InputSystem.EnhancedTouch.Touch;

namespace BizimKedimiz
{
    [RequireComponent(typeof(Camera))]
    public sealed class RoomCameraController : MonoBehaviour
    {
        [Header("Varsayılan görünüm")]
        public Vector3 defaultTarget = new(-.2f, .3f, .1f);
        public float defaultYaw = 45f;
        public float defaultPitch = 38f;
        public float defaultDistance = 11.2f;
        public HouseView house;
        /// <summary>Düzenleyici gibi bir bileşen, tek parmak dokunuşunu kameradan devralabilir.</summary>
        public IPointerClaimer claimer;

        [Header("Sınırlar")]
        public Vector2 pitchRange = new(10f, 89f);
        public Vector2 distanceRange = new(1.8f, 22f);
        public Vector2 panMin = new(-2.6f, -2.6f);
        public Vector2 panMax = new(2.6f, 2.6f);
        public Vector2 targetHeightRange = new(.1f, .9f);

        [Header("Kedi")]
        public Transform cat;
        public Vector3 catFocusOffset = new(0, .2f, 0);
        public float catFocusDistance = 3.1f;
        public float catHitRadius = .4f;

        [Header("Hassasiyet")]
        public float orbitYawPerScreen = 130f;
        public float orbitPitchPerScreen = 75f;
        public float smoothing = 12f;
        public float mouseZoomStep = .12f;
        public float doubleTapSeconds = .35f;
        public float tapSeconds = .3f;

        private float yaw, pitch, distance;
        private Vector3 target;
        private float viewYaw, viewPitch, viewDistance;
        private Vector3 viewTarget;
        private bool followCat;
        private Camera cam;
        private float fieldOfView = 50;

        private bool singleDown;
        private int singleId = -1;
        private float singleStart;
        private Vector2 singleStartPos, singlePreviousPos;
        private bool singleMoved;
        private Vector2 previousPair;
        private Vector2 previousMidpoint;
        private int firstFinger, secondFinger;
        private bool panning;
        private bool mousePan;
        private float floorY;
        private Vector2 orbitVelocity;
        private Vector3 panVelocity;
        private Rect frameBounds;
        private float frameHeight;
        private bool villa;
        private bool pinching;
        private float lastTapTime = -10;
        private Vector2 lastTapPos;
        private bool groundTapPending;
        private bool touchOverNavigation;
        private int claimedTouch = -1;
        private bool mouseClaimed;
        private Vector2 fitInsets = new(.24f, .02f);
        private bool userAdjusted;
        private float? preferredPitch;
        private Bounds? focusBounds;
        private (float yaw, float pitch, float distance, Vector3 target, bool adjusted, float minDistance) savedView;

        /// <summary>Kullanıcı zoom/pan/döndürme yaptı; alt arayüz yüksekliği değişince kadraj bozulmaz, yalnızca ofsetlenir.</summary>
        public bool UserAdjusted => userAdjusted;
        public bool Focused => focusBounds.HasValue;

        private void Awake()
        {
            cam = GetComponent<Camera>();
            ResetView(true);
        }

        private void OnEnable() => EnhancedTouchSupport.Enable();

        private void OnDisable() => EnhancedTouchSupport.Disable();

        public void FrameVilla(HouseRoom room, int level, float elevation, bool instant, bool tracking = false)
        {
            if (cam == null)
                cam = GetComponent<Camera>();
            var exterior = level < 0;
            var parcel = new Rect(0, 0, 24, 27);
            var firstFrame = !villa;
            villa = true;
            // Keep the house legible on a phone while including its immediate landscape in the floor overviews.
            frameBounds = room != null ? room.planBounds : exterior ? parcel : new Rect(2.5f, 5, 19, 17);
            frameHeight = room != null && room.outdoor ? 1.2f : exterior ? 7.5f : 3f;
            floorY = elevation;
            pitchRange = new Vector2(10f, 89f);
            // Frame the main windows in the bedrooms and the fitted cabinets in the kitchen.
            defaultYaw = room?.id switch
            {
                "sleep" or "partnerA" => 30f,
                "partnerB" => 315f,
                "feed" or "laundry" => 330f,
                _ => 210f
            };
            defaultPitch = room?.id == "laundry" ? 55f : 45f;
            fieldOfView = 30;
            targetHeightRange = new Vector2(elevation - 4f, elevation + (exterior ? 8f : 4f));
            panMin = parcel.min;
            panMax = parcel.max;
            var diagonal = parcel.size.magnitude;
            var viewWidthPerMeter = RoomCameraMath.VisibleHeight(1f, fieldOfView) * Mathf.Max(.18f, cam.aspect);
            distanceRange = new Vector2(1.5f, diagonal / Mathf.Min(1f, viewWidthPerMeter) + diagonal * .35f);
            cam.farClipPlane = distanceRange.y + 55;
            if (!tracking)
            {
                if (firstFrame)
                    ResetView(instant);
                else
                {
                    if (!userAdjusted) yaw = viewYaw + Mathf.DeltaAngle(viewYaw, defaultYaw);
                    FitView(instant);
                }
                house?.RefreshCutaways();
            }
        }

        /// <summary>
        /// Düzenleme gibi modlar daha dik bir açı ister: dikey ekranda oda daha çok yer kaplar.
        /// Kullanıcı kamerayı elle ayarladıysa açısı bozulmaz; yalnızca varsayılan açı değişir.
        /// </summary>
        public void PreferPitch(float? value)
        {
            preferredPitch = value;
            if (villa && !userAdjusted && !followCat && !Focused)
            {
                pitch = value ?? defaultPitch;
                FitView();
            }
        }

        public void ResetView(bool instant = false)
        {
            yaw = viewYaw + Mathf.DeltaAngle(viewYaw, defaultYaw);
            pitch = preferredPitch ?? defaultPitch;
            FitView(instant);
        }

        public void FitView(bool instant = false)
        {
            followCat = false;
            orbitVelocity = Vector2.zero;
            panVelocity = Vector3.zero;
            panning = false;
            groundTapPending = false;
            userAdjusted = false;
            if (villa)
            {
                var center = frameBounds.center;
                var y = floorY + frameHeight * .5f;
                var pad = frameBounds.width > 20 ? 1.02f : 1.20f;
                var bounds = focusBounds ?? new Bounds(new Vector3(center.x, y, center.y),
                    new Vector3(frameBounds.width * pad, frameHeight, frameBounds.height * pad));
                fitInsets = house != null ? house.ViewInsets : new Vector2(.24f, .02f);
                (defaultTarget, defaultDistance) = RoomCameraMath.FitBounds(bounds, yaw, pitch, fieldOfView,
                    cam.aspect, fitInsets.x, fitInsets.y);
                distanceRange.y = Mathf.Max(distanceRange.y, defaultDistance);
                cam.farClipPlane = distanceRange.y + 55;
            }
            SetGoal(yaw, pitch, defaultDistance, defaultTarget);
            if (instant)
                Snap();
        }

        /// <summary>Küçük bir nesneye (açılan dolap) yakınlaşır; panel yüksekliği değişince kadraj onu görünür alana sığdırır.</summary>
        public void FocusBounds(Bounds bounds, float focusYaw, float focusPitch)
        {
            if (!focusBounds.HasValue)
                savedView = (yaw, pitch, distance, target, userAdjusted, distanceRange.x);
            focusBounds = bounds;
            distanceRange.x = 1.5f;
            yaw = viewYaw + Mathf.DeltaAngle(viewYaw, focusYaw);
            pitch = RoomCameraMath.ClampPitch(focusPitch, pitchRange.x, pitchRange.y);
            FitView();
        }

        public void ReleaseFocus()
        {
            if (!focusBounds.HasValue)
                return;
            focusBounds = null;
            distanceRange.x = savedView.minDistance;
            if (savedView.adjusted)
            {
                SetGoal(savedView.yaw, savedView.pitch, savedView.distance, savedView.target);
                userAdjusted = true;
                fitInsets = house != null ? house.ViewInsets : fitInsets;
            }
            else
            {
                yaw = viewYaw + Mathf.DeltaAngle(viewYaw, savedView.yaw);
                pitch = savedView.pitch;
                FitView();
            }
        }

        public void FocusCat(bool instant = false)
        {
            if (cat == null)
                return;
            followCat = true;
            panVelocity = Vector3.zero;
            panning = false;
            SetGoal(yaw, pitch, catFocusDistance, cat.position + catFocusOffset);
            if (instant)
                Snap();
        }

        /// <summary>Test ve ekran görüntüsü için kamerayı hemen verilen duruma koyar.</summary>
        public void SnapTo(float newYaw, float newPitch, float newDistance, Vector3 newTarget)
        {
            followCat = false;
            orbitVelocity = Vector2.zero;
            panVelocity = Vector3.zero;
            SetGoal(newYaw, newPitch, newDistance, newTarget);
            Snap();
            userAdjusted = true;
            fitInsets = house != null ? house.ViewInsets : fitInsets;
        }

        private void SetGoal(float newYaw, float newPitch, float newDistance, Vector3 newTarget)
        {
            yaw = viewYaw + Mathf.DeltaAngle(viewYaw, newYaw);
            pitch = RoomCameraMath.ClampPitch(newPitch, pitchRange.x, pitchRange.y);
            distance = RoomCameraMath.ClampDistance(newDistance, distanceRange.x, distanceRange.y);
            target = ClampTarget(newTarget);
        }

        private Vector3 ClampTarget(Vector3 value) =>
            RoomCameraMath.ClampTarget(value, panMin, panMax, targetHeightRange.x, targetHeightRange.y);

        private void Snap()
        {
            if (cam == null) cam = GetComponent<Camera>();
            cam.fieldOfView = fieldOfView;
            viewYaw = yaw;
            viewPitch = pitch;
            viewDistance = distance;
            viewTarget = target;
            Apply();
        }

        private void Apply()
        {
            var rotation = RoomCameraMath.Rotation(viewYaw, viewPitch);
            var position = RoomCameraMath.Position(viewTarget, viewYaw, viewPitch, viewDistance);
            if (villa)
            {
                position.y = Mathf.Max(position.y, floorY + .22f);
                var retreat = rotation * Vector3.back;
                // Resolve collisions at the camera while preserving the cutaway sightline.
                for (var step = 0; step < 24 && Obstructed(position); step++)
                    position += retreat * .15f + Vector3.up * .045f;
                cam.nearClipPlane = .09f;
            }
            transform.SetPositionAndRotation(position, rotation);
        }

        private static bool Obstructed(Vector3 position)
        {
            const float margin = .14f;
            if (Physics.CheckSphere(position, margin, ~0, QueryTriggerInteraction.Ignore))
                return true;
            var presenter = EditingRig.Current?.Presenter;
            if (presenter == null) return false;
            foreach (var item in presenter.Visuals)
            {
                if (!item.Visible || !item.Def.blocksCat) continue;
                var bounds = item.LocalBounds;
                bounds.Expand(margin * 2f);
                if (bounds.Contains(item.transform.InverseTransformPoint(position)))
                    return true;
            }
            return false;
        }

        private void Update()
        {
            var dt = Mathf.Min(Time.unscaledDeltaTime, .05f);
            panning = false;
            var touches = Touch.activeTouches;
            if (touches.Count > 0)
                ReadTouch(touches);
            else
                ReadMouse();

            if (!singleDown && !mouseDragLeft && !pinching && !followCat)
            {
                yaw += orbitVelocity.x * dt;
                pitch += orbitVelocity.y * dt;
            }
            orbitVelocity *= Mathf.Exp(-18f * dt);
            if (!panning && !singleDown && !mouseDragLeft && !pinching && !followCat)
                target += panVelocity * dt;
            panVelocity *= Mathf.Exp(-18f * dt);
            WatchInsets();

            if (groundTapPending && Time.unscaledTime - lastTapTime >= doubleTapSeconds)
            {
                groundTapPending = false;
                house.TapGround(cam.ScreenPointToRay(lastTapPos));
            }

            if (followCat && cat != null)
            {
                house?.Follow(cat.position);
                target = cat.position + catFocusOffset;
            }

            if (!followCat && !panning)
                target = RoomCameraMath.Damp(target, ClampTarget(target), smoothing, dt);
            pitch = RoomCameraMath.ClampPitch(pitch, pitchRange.x, pitchRange.y);
            distance = RoomCameraMath.ClampDistance(distance, distanceRange.x, distanceRange.y);

            cam.fieldOfView = RoomCameraMath.Damp(cam.fieldOfView, fieldOfView, smoothing, dt);
            viewYaw = RoomCameraMath.Damp(viewYaw, yaw, smoothing, dt);
            viewPitch = RoomCameraMath.Damp(viewPitch, pitch, smoothing, dt);
            viewDistance = RoomCameraMath.Damp(viewDistance, distance, smoothing, dt);
            viewTarget = RoomCameraMath.Damp(viewTarget, target, smoothing, dt);
            Apply();
        }

        /// <summary>
        /// Alt menü, düzenleme tepsisi veya kiler paneli yüksekliği değişince görünür alan değişir.
        /// Elle ayarlanmamış kadraj yumuşakça yeniden sığar; elle ayarlanmışsa yalnızca yeni görünür alan
        /// merkezine göre kaydırılır, zoom/açı korunur.
        /// </summary>
        private void WatchInsets()
        {
            if (!villa || house == null || panning || pinching)
                return;
            var insets = house.ViewInsets;
            if ((insets - fitInsets).sqrMagnitude < .012f * .012f)
                return;
            if (followCat)
            {
                fitInsets = insets;
                return;
            }
            if (!userAdjusted)
            {
                FitView();
                return;
            }
            var before = (fitInsets.x + 1 - fitInsets.y) * .5f;
            var after = (insets.x + 1 - insets.y) * .5f;
            target = ClampTarget(target + RoomCameraMath.PanDelta(new Vector2(0, after - before), yaw, pitch,
                distance, fieldOfView));
            fitInsets = insets;
        }

        private void Orbit(Vector2 pixels)
        {
            userAdjusted = true;
            followCat = false;
            var angles = new Vector2(-pixels.x / Mathf.Max(1, cam.pixelWidth) * orbitYawPerScreen,
                pixels.y / Mathf.Max(1, cam.pixelHeight) * orbitPitchPerScreen);
            yaw += angles.x;
            pitch += angles.y;
            if (angles.sqrMagnitude > 0)
                orbitVelocity = Vector2.ClampMagnitude(angles / Mathf.Max(.012f, Time.unscaledDeltaTime), 140f);
        }

        private void Pan(Vector2 position, Vector2 delta)
        {
            userAdjusted = true;
            followCat = false;
            panning = true;
            if (delta.sqrMagnitude < .01f) return;
            var plane = new Plane(Vector3.up, Vector3.up * floorY);
            var before = cam.ScreenPointToRay(position - delta);
            var after = cam.ScreenPointToRay(position);
            var maxStep = Fraction(delta).magnitude * viewDistance * 4f;
            var shift = plane.Raycast(before, out var from) && plane.Raycast(after, out var to)
                ? Vector3.ClampMagnitude(before.GetPoint(from) - after.GetPoint(to), maxStep)
                : RoomCameraMath.PanDelta(Fraction(delta), viewYaw, viewPitch, viewDistance, cam.fieldOfView);
            var next = target + shift;
            var bounded = ClampTarget(next);
            target = bounded + Vector3.ClampMagnitude((next - bounded) * .35f, 1.25f);
            viewTarget = target;
            panVelocity = Vector3.ClampMagnitude(shift / Mathf.Max(.012f, Time.unscaledDeltaTime), 12f);
        }

        private void Zoom(float goal)
        {
            var next = RoomCameraMath.ClampDistance(goal, distanceRange.x, distanceRange.y);
            if (villa && next < distance && target.y < floorY + .25f)
            {
                var heightShift = RoomCameraMath.VisibleHeight(distance - next, fieldOfView) * .25f;
                target.y = Mathf.Min(floorY + .25f, target.y + heightShift);
            }
            distance = next;
        }

        private Vector2 Fraction(Vector2 pixels) => pixels / Mathf.Max(1, cam.pixelHeight);

        private void ReadTouch(UnityEngine.InputSystem.Utilities.ReadOnlyArray<Touch> touches)
        {
            if (touches.Count >= 2)
            {
                var a = touches[0];
                var b = touches[1];
                if (claimedTouch >= 0)
                {
                    claimedTouch = -1;
                    claimer?.Release(a.screenPosition, true);
                }
                orbitVelocity = Vector2.zero;
                singleDown = false;
                singleId = -1;
                panning = false;
                groundTapPending = false;
                lastTapTime = -10;
                var pair = b.screenPosition - a.screenPosition;
                var midpoint = (a.screenPosition + b.screenPosition) * .5f;
                if (!pinching || firstFinger != a.touchId || secondFinger != b.touchId)
                {
                    panVelocity = Vector3.zero;
                    firstFinger = a.touchId;
                    secondFinger = b.touchId;
                    touchOverNavigation |= house != null &&
                        (house.IsNavigation(a.screenPosition) || house.IsNavigation(b.screenPosition));
                }
                else if (!touchOverNavigation && a.inProgress && b.inProgress &&
                    pair.sqrMagnitude > 64 && previousPair.sqrMagnitude > 64)
                {
                    followCat = false;
                    userAdjusted = true;
                    Zoom(RoomCameraMath.PinchDistance(distance, previousPair.magnitude, pair.magnitude));
                    yaw += Vector2.SignedAngle(previousPair, pair);
                    Pan(midpoint, midpoint - previousMidpoint);
                }
                pinching = true;
                previousPair = pair;
                previousMidpoint = midpoint;
                return;
            }

            pinching = false;
            var touch = touches[0];
            switch (touch.phase)
            {
                case UnityEngine.InputSystem.TouchPhase.Began:
                    orbitVelocity = Vector2.zero;
                    panVelocity = Vector3.zero;
                    touchOverNavigation = house != null && house.IsNavigation(touch.screenPosition);
                    if (touchOverNavigation)
                        break;
                    if (claimer != null && claimer.Claim(touch.screenPosition))
                        claimedTouch = touch.touchId;
                    else
                        BeginSingle(touch.touchId, touch.screenPosition);
                    break;
                case UnityEngine.InputSystem.TouchPhase.Moved:
                case UnityEngine.InputSystem.TouchPhase.Stationary:
                    if (touchOverNavigation) break;
                    if (claimedTouch >= 0)
                    {
                        if (touch.touchId == claimedTouch)
                            claimer?.Drag(touch.screenPosition);
                        break;
                    }
                    if (singleDown && touch.touchId == singleId)
                    {
                        MoveSingle(touch.screenPosition);
                    }
                    else if (touch.touchId != singleId)
                    {
                        // İkinci parmak kalktıktan sonra kalan parmak yeni bir sürükleme başlatır.
                        BeginSingle(touch.touchId, touch.screenPosition);
                        singleMoved = true;
                    }
                    break;
                case UnityEngine.InputSystem.TouchPhase.Ended:
                case UnityEngine.InputSystem.TouchPhase.Canceled:
                    if (claimedTouch >= 0)
                    {
                        if (touch.touchId == claimedTouch)
                        {
                            claimedTouch = -1;
                            claimer?.Release(touch.screenPosition, touch.phase != UnityEngine.InputSystem.TouchPhase.Ended);
                        }
                        break;
                    }
                    if (singleDown && touch.touchId == singleId)
                        EndSingle(touch.screenPosition, touch.phase == UnityEngine.InputSystem.TouchPhase.Ended);
                    break;
            }
        }

        private void BeginSingle(int id, Vector2 position)
        {
            orbitVelocity = Vector2.zero;
            panVelocity = Vector3.zero;
            singleDown = true;
            singleId = id;
            singleStart = Time.unscaledTime;
            singleStartPos = singlePreviousPos = position;
            singleMoved = false;
            panning = false;
        }

        private void MoveSingle(Vector2 position)
        {
            var delta = position - singlePreviousPos;
            singlePreviousPos = position;
            if (!singleMoved)
            {
                delta = position - singleStartPos;
                if (delta.magnitude <= Mathf.Max(8, Screen.height * .006f))
                    return;
                singleMoved = true;
            }
            groundTapPending = false;
            lastTapTime = -10;
            Orbit(delta);
        }

        private void EndSingle(Vector2 position, bool ended)
        {
            singleDown = false;
            panning = false;
            singleId = -1;
            var tap = ended && !singleMoved && Time.unscaledTime - singleStart < tapSeconds;
            if (tap)
                HandleTap(position);
        }

        private void HandleTap(Vector2 position)
        {
            if (house != null && house.IsNavigation(position))
                return;
            if (house != null && house.HandleTap(cam.ScreenPointToRay(position)))
            {
                groundTapPending = false;
                lastTapTime = -10;
                return;
            }

            if (HitsCat(position) && (house == null || house.CatVisible))
            {
                FocusCat();
                groundTapPending = false;
                lastTapTime = -10;
                return;
            }
            if (Time.unscaledTime - lastTapTime < doubleTapSeconds && (position - lastTapPos).magnitude < 80f)
            {
                ResetView();
                lastTapTime = -10;
                return;
            }
            if (groundTapPending)
                house.TapGround(cam.ScreenPointToRay(lastTapPos));
            lastTapTime = Time.unscaledTime;
            lastTapPos = position;
            if (house != null)
            {
                groundTapPending = true;
            }
        }

        private bool HitsCat(Vector2 screenPosition)
        {
            if (cat == null)
                return false;
            var center = cat.position + catFocusOffset;
            var screen = cam.WorldToScreenPoint(center);
            if (screen.z <= 0)
                return false;
            var edge = cam.WorldToScreenPoint(center + cam.transform.right * catHitRadius);
            var radius = Mathf.Max(Mathf.Abs(edge.x - screen.x), 40f);
            return Vector2.Distance(screenPosition, screen) <= radius;
        }

        private bool mouseDragLeft, mouseMovedLeft;
        private Vector2 mouseStart;
        private float mouseDownTime;

        private void ReadMouse()
        {
            pinching = false;
            touchOverNavigation = false;
            var mouse = Mouse.current;
            if (mouse == null)
                return;

            var position = mouse.position.ReadValue();
            var delta = mouse.delta.ReadValue();

            if (mouseClaimed)
            {
                if (mouse.leftButton.isPressed)
                    claimer?.Drag(position);
                else
                {
                    mouseClaimed = false;
                    claimer?.Release(position, false);
                }
                return;
            }
            if (mouse.leftButton.wasPressedThisFrame)
            {
                mouseDragLeft = house == null || !house.IsNavigation(position);
                if (mouseDragLeft && claimer != null && claimer.Claim(position))
                {
                    mouseClaimed = true;
                    mouseDragLeft = false;
                    return;
                }
                orbitVelocity = Vector2.zero;
                panVelocity = Vector3.zero;
                mouseMovedLeft = false;
                mouseStart = position;
                mouseDownTime = Time.unscaledTime;
                panning = false;
            }
            if (mouseDragLeft && mouse.leftButton.isPressed)
            {
                if (!mouseMovedLeft && (position - mouseStart).magnitude > 6f)
                {
                    mouseMovedLeft = true;
                    delta = position - mouseStart;
                }
                if (mouseMovedLeft)
                {
                    groundTapPending = false;
                    lastTapTime = -10;
                    Orbit(delta);
                }
            }
            else
            {
                if (mouseDragLeft && !mouseMovedLeft && Time.unscaledTime - mouseDownTime < tapSeconds)
                    HandleTap(position);
                mouseDragLeft = false;
                panning = false;
            }

            if (mouse.rightButton.wasPressedThisFrame || mouse.middleButton.wasPressedThisFrame)
            {
                mousePan = house == null || !house.IsNavigation(position);
                panVelocity = Vector3.zero;
            }
            if (mousePan && (mouse.rightButton.isPressed || mouse.middleButton.isPressed))
            {
                orbitVelocity = Vector2.zero;
                Pan(position, delta);
            }

            var scroll = mouse.scroll.ReadValue().y;
            if (Mathf.Abs(scroll) > .01f && (house == null || !house.IsNavigation(position)))
            {
                userAdjusted = true;
                followCat = false;
                Zoom(distance * Mathf.Exp(-Mathf.Sign(scroll) * mouseZoomStep));
            }
        }
    }
}
