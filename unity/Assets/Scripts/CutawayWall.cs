using UnityEngine;
using UnityEngine.Rendering;

namespace BizimKedimiz
{
    public sealed class CutawayWall : MonoBehaviour
    {
        public const float SectionHeight = 1.04f;

        public HouseRoom room, oppositeRoom;
        public Vector3 inward;
        public Vector2 start, end;
        public bool exteriorFace;
        public Transform upper, cap;

        private Renderer[] upperRenderers, capRenderers;
        private bool? fullLast, exteriorLast;

        public static bool FacesCameraFromInside(Vector3 cameraPosition, Vector2 wallPoint, Vector3 inward) =>
            Vector3.Dot(inward, cameraPosition - new Vector3(wallPoint.x, 0, wallPoint.y)) > .20f;

        internal bool UpdateVisibility(Vector3 cameraPosition, bool exterior, HouseRoom focus)
        {
            if (upperRenderers == null)
            {
                upperRenderers = upper.GetComponentsInChildren<Renderer>();
                capRenderers = cap.GetComponentsInChildren<Renderer>();
            }

            var middle = (start + end) * .5f;
            var full = exterior ? exteriorFace : focus != null &&
                ((focus == room && FacesCameraFromInside(cameraPosition, middle, inward)) ||
                 (focus == oppositeRoom && FacesCameraFromInside(cameraPosition, middle, -inward)));
            if (fullLast == full && exteriorLast == exterior)
                return false;
            fullLast = full;
            exteriorLast = exterior;
            foreach (var renderer in upperRenderers)
            {
                renderer.forceRenderingOff = !full;
                renderer.shadowCastingMode = exterior ? ShadowCastingMode.On : ShadowCastingMode.Off;
            }
            foreach (var renderer in capRenderers)
                renderer.forceRenderingOff = exterior || full;
            return true;
        }

        public void Invalidate() => fullLast = null;
    }
}
