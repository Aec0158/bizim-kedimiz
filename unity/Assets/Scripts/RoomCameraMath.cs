using UnityEngine;

namespace BizimKedimiz
{
    /// <summary>Saf kamera matematiği: sınırlama, pan yönü, pinch ve yumuşatma. Sahneye bağlı değildir.</summary>
    public static class RoomCameraMath
    {
        public static float ClampYaw(float yaw, float min, float max) => Mathf.Clamp(yaw, min, max);

        public static float ClampPitch(float pitch, float min, float max) => Mathf.Clamp(pitch, min, max);

        public static float ClampDistance(float distance, float min, float max) => Mathf.Clamp(distance, min, max);

        /// <summary>Hedef noktasını oda sınırlarının içinde tutar. Y, [minY, maxY] aralığına sıkıştırılır.</summary>
        public static Vector3 ClampTarget(Vector3 target, Vector2 minXZ, Vector2 maxXZ, float minY, float maxY) =>
            new(Mathf.Clamp(target.x, minXZ.x, maxXZ.x), Mathf.Clamp(target.y, minY, maxY),
                Mathf.Clamp(target.z, minXZ.y, maxXZ.y));

        /// <summary>Kameranın bakış yönünü zemine izdüşürür; pan hareketinin ileri ekseni.</summary>
        public static Vector3 GroundForward(float yaw)
        {
            var radians = (yaw + 180f) * Mathf.Deg2Rad;
            return new Vector3(Mathf.Sin(radians), 0, Mathf.Cos(radians));
        }

        public static Vector3 GroundRight(float yaw) => Vector3.Cross(Vector3.up, GroundForward(yaw)).normalized;

        /// <summary>Verilen mesafede ekranın dikey yarıçapı kadar dünya yüksekliği (metre).</summary>
        public static float VisibleHeight(float distance, float verticalFov) =>
            2f * distance * Mathf.Tan(verticalFov * .5f * Mathf.Deg2Rad);

        /// <summary>
        /// Ekranda sürüklenen parmak (kesirli ekran birimi) hedefi "tutup çeker" gibi kaydırır.
        /// Dikey sürükleme eğimden dolayı zeminde 1/sin(pitch) kadar uzun bir mesafedir.
        /// </summary>
        public static Vector3 PanDelta(Vector2 screenFraction, float yaw, float pitch, float distance, float verticalFov)
        {
            var height = VisibleHeight(distance, verticalFov);
            var sin = Mathf.Max(Mathf.Sin(pitch * Mathf.Deg2Rad), .2f);
            return -GroundRight(yaw) * (screenFraction.x * height)
                   - GroundForward(yaw) * (screenFraction.y * height / sin);
        }

        /// <summary>İki parmak aralığı büyüdükçe kamera yaklaşır (mesafe ters orantılı).</summary>
        public static float PinchDistance(float startDistance, float startSpan, float span) =>
            span < 1e-3f ? startDistance : startDistance * (startSpan / span);

        public static (Vector3 target, float distance) FitBounds(Bounds bounds, float yaw, float pitch,
            float fov, float aspect, float bottom, float top = .02f)
        {
            var rotation = Rotation(yaw, pitch);
            var inverse = Quaternion.Inverse(rotation);
            var vertical = Mathf.Tan(fov * .5f * Mathf.Deg2Rad);
            var horizontal = vertical * Mathf.Max(.05f, aspect) * .96f;
            var low = 2 * Mathf.Clamp(bottom + .02f, .02f, .65f) - 1;
            var high = 2 * (1 - Mathf.Clamp(top, .01f, .4f)) - 1;
            var distance = 2f;
            var lowerIntercept = float.NegativeInfinity;
            var upperIntercept = float.PositiveInfinity;
            for (var x = -1; x <= 1; x += 2)
            for (var y = -1; y <= 1; y += 2)
            for (var z = -1; z <= 1; z += 2)
            {
                var p = inverse * Vector3.Scale(bounds.extents, new Vector3(x, y, z));
                distance = Mathf.Max(distance, Mathf.Abs(p.x) / horizontal - p.z, .4f - p.z);
                lowerIntercept = Mathf.Max(lowerIntercept, p.y - high * vertical * p.z);
                upperIntercept = Mathf.Min(upperIntercept, p.y - low * vertical * p.z);
            }

            distance = Mathf.Max(distance, (lowerIntercept - upperIntercept) / ((high - low) * vertical));
            var shift = (lowerIntercept + upperIntercept - (high + low) * vertical * distance) * .5f;
            return (bounds.center + rotation * Vector3.up * shift, distance);
        }

        public static Vector3 Position(Vector3 target, float yaw, float pitch, float distance) =>
            target - Rotation(yaw, pitch) * Vector3.forward * distance;

        public static Quaternion Rotation(float yaw, float pitch) => Quaternion.Euler(pitch, yaw + 180f, 0);

        /// <summary>Kare hızından bağımsız üstel yumuşatma katsayısı (0–1).</summary>
        public static float DampFactor(float speed, float deltaTime) => 1f - Mathf.Exp(-Mathf.Max(speed, 0) * Mathf.Max(deltaTime, 0));

        public static float Damp(float current, float target, float speed, float deltaTime) =>
            Mathf.Lerp(current, target, DampFactor(speed, deltaTime));

        public static Vector3 Damp(Vector3 current, Vector3 target, float speed, float deltaTime) =>
            Vector3.Lerp(current, target, DampFactor(speed, deltaTime));

        /// <summary>Kameranın zoom'a göre hedef yüksekliği: yakında kedi hizası, uzakta oda ortası.</summary>
        public static float FocusHeight(float distance, float nearDistance, float farDistance, float nearY, float farY) =>
            Mathf.Lerp(nearY, farY, Mathf.InverseLerp(nearDistance, farDistance, distance));
    }
}
