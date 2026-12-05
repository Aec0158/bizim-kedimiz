using System.Collections;
using System.IO;
using BizimKedimiz.Editing;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.LowLevel;
using TouchPhase = UnityEngine.InputSystem.TouchPhase;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace BizimKedimiz.Tests
{
    public sealed class VillaCameraTests
    {
        [UnityTest]
        public IEnumerator PortraitFramingFitsEveryRoomAtSeveralAngles()
        {
            yield return SceneManager.LoadSceneAsync("Room");
            var house = Object.FindFirstObjectByType<HouseView>();
            var camera = Camera.main;
            camera.aspect = 1080f / 2400;
            foreach (var angle in new[] { (15, 30), (115, 45), (210, 56), (290, 75) })
            foreach (var room in house.rooms)
            {
                house.cameraRig.SnapTo(angle.Item1, angle.Item2, 20, room.transform.position);
                house.Select(room, true);
                Assert.That(Mathf.Abs(Mathf.DeltaAngle(camera.transform.eulerAngles.y, angle.Item1 + 180)), Is.LessThan(.1f));
                Assert.That(camera.transform.eulerAngles.x, Is.EqualTo(angle.Item2).Within(.1f));
                foreach (var x in new[] { room.planBounds.xMin, room.planBounds.xMax })
                foreach (var z in new[] { room.planBounds.yMin, room.planBounds.yMax })
                {
                    var point = camera.WorldToViewportPoint(new Vector3(x, room.transform.position.y, z));
                    Assert.That(point.z, Is.Positive, room.id);
                    Assert.That(point.x, Is.InRange(0f, 1f), room.id);
                    Assert.That(point.y, Is.InRange(house.NavigationFraction, 1f), room.id);
                }
            }
            camera.ResetAspect();
        }

        [UnityTest]
        public IEnumerator TouchPansPinchesRotatesAndSendsMisketToTheFloor()
        {
            yield return SceneManager.LoadSceneAsync("Room");
            var house = Object.FindFirstObjectByType<HouseView>();
            var rig = house.cameraRig;
            house.cat.roam = false;
            var camera = Camera.main;
            // A headless Editor is never focused; let the synthetic touchscreen reach the game anyway.
            var background = InputSystem.settings.backgroundBehavior;
            InputSystem.settings.backgroundBehavior = InputSettings.BackgroundBehavior.IgnoreFocus;
#if UNITY_EDITOR
            var editorInput = InputSystem.settings.editorInputBehaviorInPlayMode;
            InputSystem.settings.editorInputBehaviorInPlayMode =
                InputSettings.EditorInputBehaviorInPlayMode.AllDeviceInputAlwaysGoesToGameView;
#endif
            var touch = InputSystem.AddDevice<Touchscreen>();
            try
            {
                var center = new Vector2(Screen.width * .5f, Screen.height * .62f);
                var start = camera.transform.position;
                var rotation = camera.transform.eulerAngles;
                Push(touch, 1, TouchPhase.Began, center);
                yield return null;
                Push(touch, 1, TouchPhase.Moved, center + new Vector2(54, 48));
                yield return null;
                yield return null;
                Assert.That(Vector3.Distance(camera.transform.position, start), Is.GreaterThan(.05f));
                yield return new WaitForSecondsRealtime(.25f);
                Assert.That(Mathf.Abs(Mathf.DeltaAngle(rotation.x, camera.transform.eulerAngles.x)), Is.GreaterThan(2));
                Assert.That(Mathf.Abs(Mathf.DeltaAngle(rotation.y, camera.transform.eulerAngles.y)), Is.GreaterThan(2));
                Push(touch, 1, TouchPhase.Ended, center + new Vector2(54, 48));
                yield return null;

                Push(touch, 11, TouchPhase.Began, center + Vector2.left * 30);
                yield return null;
                Push(touch, 12, TouchPhase.Began, center + Vector2.right * 30);
                yield return null;
                yield return null;
                yield return new WaitForSecondsRealtime(.35f);
                var beforePan = camera.transform.position;
                var beforeRotation = camera.transform.rotation;
                Push(touch, 11, TouchPhase.Moved, center + new Vector2(10, -32));
                Push(touch, 12, TouchPhase.Moved, center + new Vector2(70, -32));
                yield return null;
                yield return new WaitForSecondsRealtime(.4f);
                var movement = camera.transform.position - beforePan;
                Assert.That(Mathf.Abs(Vector3.Dot(movement, camera.transform.right)), Is.GreaterThan(.1f));
                var forward = Vector3.ProjectOnPlane(camera.transform.forward, Vector3.up).normalized;
                Assert.That(Mathf.Abs(Vector3.Dot(movement, forward)), Is.GreaterThan(.1f));
                Assert.That(Quaternion.Angle(beforeRotation, camera.transform.rotation), Is.LessThan(.5f));

                var beforePinch = camera.transform.position;
                Push(touch, 11, TouchPhase.Moved, center + new Vector2(-30, -32));
                Push(touch, 12, TouchPhase.Moved, center + new Vector2(110, -32));
                yield return null;
                yield return new WaitForSecondsRealtime(.4f);
                Assert.That(Vector3.Dot(camera.transform.position - beforePinch, camera.transform.forward), Is.GreaterThan(.5f));
                Push(touch, 11, TouchPhase.Moved, center + new Vector2(-17, -72));
                Push(touch, 12, TouchPhase.Moved, center + new Vector2(97, 8));
                yield return null;
                yield return new WaitForSecondsRealtime(.4f);
                Assert.That(Quaternion.Angle(beforeRotation, camera.transform.rotation), Is.GreaterThan(15));
                Push(touch, 11, TouchPhase.Ended, center + new Vector2(-17, -72));
                Push(touch, 12, TouchPhase.Ended, center + new Vector2(97, 8));
                yield return null;

                rig.SnapTo(730, -100, -100, new Vector3(500, 0, 500));
                Assert.That(camera.transform.eulerAngles.x, Is.EqualTo(10).Within(.1f));
                Assert.That(camera.transform.position.y, Is.GreaterThan(.2f));
                Assert.That(camera.transform.position.x, Is.LessThan(35));
                rig.SnapTo(-160, 900, 900, house.ActiveRoom.transform.position);
                Assert.That(camera.transform.eulerAngles.x, Is.EqualTo(89).Within(.1f));
                Assert.That(Vector3.Distance(camera.transform.position, house.ActiveRoom.transform.position),
                    Is.LessThanOrEqualTo(rig.distanceRange.y + .01f));

                house.SelectLevel(-1, true);
                rig.ResetView(true);
                // A lawn corner away from Misket, so the tap walks instead of following the cat.
                var pixel = (Vector2)camera.WorldToScreenPoint(new Vector3(21f, .01f, 24f));
                Push(touch, 3, TouchPhase.Began, pixel);
                yield return null;
                Push(touch, 3, TouchPhase.Ended, pixel);
                yield return new WaitForSecondsRealtime(.55f);
                Assert.That(house.cat.Walking, Is.True);
            }
            finally
            {
                InputSystem.RemoveDevice(touch);
                InputSystem.settings.backgroundBehavior = background;
#if UNITY_EDITOR
                InputSystem.settings.editorInputBehaviorInPlayMode = editorInput;
#endif
            }
        }

        [UnityTest]
        public IEnumerator CloseOverheadCameraRetreatsAboveFurniture()
        {
            var path = Path.Combine(Path.GetTempPath(), $"bk-camera-{System.Guid.NewGuid():N}.json");
            LayoutStoreLocator.Override = new LocalLayoutStore(path);
            try
            {
                yield return SceneManager.LoadSceneAsync("Room");
                var presenter = EditingRig.Current.Presenter;
                var fridge = presenter.Visual("stock_feed_fridge");
                var house = Object.FindFirstObjectByType<HouseView>();
                house.Select(presenter.HouseRoomOf("feed"), true);
                var bounds = fridge.LocalBounds;
                var baseCenter = fridge.transform.TransformPoint(new Vector3(bounds.center.x, bounds.min.y, bounds.center.z));
                house.cameraRig.SnapTo(30, 85, 1.5f, baseCenter);
                var position = fridge.transform.InverseTransformPoint(Camera.main.transform.position);
                Assert.That(position.y, Is.GreaterThan(bounds.max.y));
            }
            finally
            {
                LayoutStoreLocator.ResetForTests();
                File.Delete(path);
            }
        }

        private static void Push(Touchscreen touch, int id, TouchPhase phase, Vector2 position) =>
            InputSystem.QueueStateEvent(touch, new TouchState { touchId = id, phase = phase, position = position });
    }
}
