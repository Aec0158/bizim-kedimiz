using NUnit.Framework;
using UnityEngine;

namespace BizimKedimiz.Tests
{
    public sealed class RoomCameraMathTests
    {
        [Test]
        public void YawPitchAndDistanceAreClamped()
        {
            Assert.That(RoomCameraMath.ClampYaw(-80, -5, 95), Is.EqualTo(-5));
            Assert.That(RoomCameraMath.ClampYaw(140, -5, 95), Is.EqualTo(95));
            Assert.That(RoomCameraMath.ClampYaw(45, -5, 95), Is.EqualTo(45));
            Assert.That(RoomCameraMath.ClampPitch(10, 25, 65), Is.EqualTo(25));
            Assert.That(RoomCameraMath.ClampPitch(80, 25, 65), Is.EqualTo(65));
            Assert.That(RoomCameraMath.ClampDistance(.5f, 1.8f, 22), Is.EqualTo(1.8f));
            Assert.That(RoomCameraMath.ClampDistance(40, 1.8f, 22), Is.EqualTo(22));
        }

        [Test]
        public void TargetStaysInsideTheRoom()
        {
            var clamped = RoomCameraMath.ClampTarget(new Vector3(9, 4, -9), new Vector2(-2.6f, -2.6f),
                new Vector2(2.6f, 2.6f), .1f, .9f);
            Assert.That(clamped, Is.EqualTo(new Vector3(2.6f, .9f, -2.6f)));
            var inside = new Vector3(.5f, .3f, -1f);
            Assert.That(RoomCameraMath.ClampTarget(inside, new Vector2(-2.6f, -2.6f), new Vector2(2.6f, 2.6f), .1f, .9f),
                Is.EqualTo(inside));
        }

        [Test]
        public void DefaultViewLooksFromTheOpenCorner()
        {
            var position = RoomCameraMath.Position(Vector3.zero, 45, 38, 10);
            Assert.That(position.x, Is.GreaterThan(0));
            Assert.That(position.z, Is.GreaterThan(0));
            Assert.That(position.y, Is.EqualTo(10 * Mathf.Sin(38 * Mathf.Deg2Rad)).Within(1e-4f));
            var forward = RoomCameraMath.Rotation(45, 38) * Vector3.forward;
            Assert.That(Vector3.Dot(forward, (Vector3.zero - position).normalized), Is.GreaterThan(.9999f));
        }

        [Test]
        public void GroundAxesFollowYaw()
        {
            var forward = RoomCameraMath.GroundForward(45);
            Assert.That(forward.x, Is.LessThan(0));
            Assert.That(forward.z, Is.LessThan(0));
            Assert.That(forward.y, Is.EqualTo(0));
            Assert.That(Vector3.Dot(forward, RoomCameraMath.GroundRight(45)), Is.EqualTo(0).Within(1e-5f));
            Assert.That(Vector3.Cross(RoomCameraMath.GroundRight(45), forward).y, Is.LessThan(0)); // sağ x ileri = aşağı yok
        }

        [Test]
        public void PanFollowsTheFingerAndLongerOnTheFloorVertically()
        {
            var right = RoomCameraMath.PanDelta(new Vector2(.1f, 0), 90, 40, 10, 30);
            Assert.That(Vector3.Dot(right, RoomCameraMath.GroundRight(90)), Is.LessThan(0));
            var vertical = RoomCameraMath.PanDelta(new Vector2(0, .1f), 90, 30, 10, 30).magnitude;
            var horizontal = RoomCameraMath.PanDelta(new Vector2(.1f, 0), 90, 30, 10, 30).magnitude;
            Assert.That(vertical, Is.EqualTo(horizontal * 2).Within(1e-3f)); // sin(30°) = .5
        }

        [Test]
        public void PinchSpreadZoomsInAndPinchClosedZoomsOut()
        {
            Assert.That(RoomCameraMath.PinchDistance(10, 200, 400), Is.EqualTo(5).Within(1e-4f));
            Assert.That(RoomCameraMath.PinchDistance(10, 200, 100), Is.EqualTo(20).Within(1e-4f));
            Assert.That(RoomCameraMath.PinchDistance(10, 200, 0), Is.EqualTo(10));
        }

        [Test]
        public void DampingIsFramerateIndependent()
        {
            var once = RoomCameraMath.Damp(0, 1, 12, 1f / 30);
            var twice = RoomCameraMath.Damp(RoomCameraMath.Damp(0, 1, 12, 1f / 60), 1, 12, 1f / 60);
            Assert.That(once, Is.EqualTo(twice).Within(1e-5f));
            Assert.That(RoomCameraMath.Damp(.3f, 1, 12, 0), Is.EqualTo(.3f));
            Assert.That(RoomCameraMath.Damp(0, 1, 12, 100), Is.EqualTo(1).Within(1e-4f));
        }

        [Test]
        public void VisibleHeightMatchesThirtyDegreeFov()
        {
            Assert.That(RoomCameraMath.VisibleHeight(10, 30), Is.EqualTo(2 * 10 * Mathf.Tan(15 * Mathf.Deg2Rad)).Within(1e-4f));
        }
    }
}
