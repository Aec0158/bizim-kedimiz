using UnityEngine;

namespace BizimKedimiz
{
    public sealed class HouseRoom : MonoBehaviour
    {
        public string id;
        public string title;
        public int level;
        public bool outdoor;
        public Rect planBounds;
        public Vector2[] polygon;
        public BoxCollider[] surfaces;

        public bool Contains(Vector3 point) => Mathf.Abs(point.y - transform.position.y) < .67f &&
            InPolygon(polygon, new(point.x, point.z));

        public static bool InPolygon(Vector2[] boundary, Vector2 point)
        {
            var inside = false;
            for (int i = 0, j = boundary.Length - 1; i < boundary.Length; j = i++)
            {
                var a = boundary[i];
                var b = boundary[j];
                if ((a.y > point.y) != (b.y > point.y) &&
                    point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x)
                    inside = !inside;
            }
            return inside;
        }
    }
}
