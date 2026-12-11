using System;
using UnityEngine;

namespace BizimKedimiz
{
    // The imported walk animates the body in place. During each stance, keep the
    // paw planted at a world point while the navigation agent moves the body.
    [DefaultExecutionOrder(20)]
    public sealed class CatFootPlacement : MonoBehaviour
    {
        public const float Stride = .32f;
        private const float Stance = .54f;
        private const float Lift = .057f;

        [Serializable]
        public sealed class Leg
        {
            public Transform upper;
            public Transform lower;
            public Vector3 pawInLower;
            public Vector3 pawAtRest;
            public float phase;

            [NonSerialized] public Vector3 plant;
            [NonSerialized] public bool wasSwinging;
        }

        public CatWalker walker;
        public Leg[] legs;

        private float distance;
        private float weight;
        private Vector3 previous;

        private void Awake() => previous = transform.position;

        private void LateUpdate()
        {
            var position = transform.position;
            var step = Vector3.ProjectOnPlane(position - previous, Vector3.up).magnitude;
            previous = position;
            // A kitten is smaller than the scene's adult cat: its stride and paw lift shrink with it.
            var size = walker.SizeRatio;
            var stride = Stride * size;

            if (!walker.Walking || step > stride)
            {
                distance = 0;
                weight = 0;
                return;
            }

            distance = Mathf.Repeat(distance + step, stride);
            var starting = weight == 0;
            weight = Mathf.MoveTowards(weight, 1, Time.deltaTime * 12);
            foreach (var leg in legs)
            {
                var cycle = Mathf.Repeat(distance / stride + leg.phase, 1);
                var swing = cycle >= Stance;
                var lead = Target(leg, Stance * stride * .5f);
                if (starting)
                    leg.plant = Target(leg, (Stance * .5f - Mathf.Min(cycle, Stance)) * stride);

                if (!swing && leg.wasSwinging)
                    leg.plant = lead;
                leg.wasSwinging = swing;

                var desired = leg.plant;
                if (swing)
                {
                    var t = Mathf.InverseLerp(Stance, 1, cycle);
                    desired = Vector3.Lerp(leg.plant, lead, Mathf.SmoothStep(0, 1, t));
                    desired.y += Mathf.Sin(t * Mathf.PI) * Lift * size;
                }

                var animated = leg.lower.TransformPoint(leg.pawInLower);
                Solve(leg, Vector3.Lerp(animated, desired, weight));
            }
        }

        private Vector3 Target(Leg leg, float lead)
        {
            var target = transform.TransformPoint(leg.pawAtRest) + transform.forward * lead;
            // In the Salon and Yatak Odası the rugs sit above the navigation plane.
            target.y = transform.position.y + .019f;
            return target;
        }

        private static void Solve(Leg leg, Vector3 target)
        {
            var hip = leg.upper.position;
            var knee = leg.lower.position;
            var paw = leg.lower.TransformPoint(leg.pawInLower);
            var top = Vector3.Distance(hip, knee);
            var bottom = Vector3.Distance(knee, paw);
            var direction = (target - hip).normalized;
            var length = Mathf.Clamp(Vector3.Distance(target, hip), Mathf.Abs(top - bottom) + .001f, top + bottom - .001f);
            var projection = (top * top + length * length - bottom * bottom) / (2 * length);
            var bend = Vector3.ProjectOnPlane(knee - hip, direction).normalized;
            var desiredKnee = hip + direction * projection + bend * Mathf.Sqrt(Mathf.Max(0, top * top - projection * projection));

            leg.upper.rotation = Quaternion.FromToRotation(knee - hip, desiredKnee - hip) * leg.upper.rotation;
            paw = leg.lower.TransformPoint(leg.pawInLower);
            var lower = leg.lower.position;
            leg.lower.rotation = Quaternion.FromToRotation(paw - lower, hip + direction * length - lower) * leg.lower.rotation;
        }
    }
}
