using System.Collections.Generic;
using UnityEngine;

namespace BizimKedimiz.Arcade3D
{
    /// <summary>Yumuşak köşeli kutu ağı (oyuncak taş, kart, tuğla). Aynı ölçüler önbellekten gelir.</summary>
    public static class RoundedBox
    {
        private const int Segments = 6;
        private static readonly Dictionary<(Vector3, float), Mesh> Cache = new();

        public static Mesh Get(Vector3 size, float radius)
        {
            radius = Mathf.Min(radius, size.x / 2 - .001f, size.y / 2 - .001f, size.z / 2 - .001f);
            radius = Mathf.Max(radius, 0);
            var key = (size, radius);
            if (Cache.TryGetValue(key, out var cached) && cached != null) return cached;

            var half = size / 2;
            var vertices = new List<Vector3>();
            var normals = new List<Vector3>();
            var uvs = new List<Vector2>();
            var colors = new List<Color>();
            var triangles = new List<int>();
            // Each face is a grid whose lines are dense inside the rounded margin and sparse in the flat middle.
            var faces = new[]
            {
                (Vector3.up, Vector3.right, Vector3.forward), (Vector3.down, Vector3.right, Vector3.back),
                (Vector3.forward, Vector3.left, Vector3.up), (Vector3.back, Vector3.right, Vector3.up),
                (Vector3.right, Vector3.forward, Vector3.up), (Vector3.left, Vector3.back, Vector3.up)
            };
            foreach (var (normal, u, v) in faces)
            {
                var uHalf = Mathf.Abs(Vector3.Dot(half, u));
                var vHalf = Mathf.Abs(Vector3.Dot(half, v));
                var nHalf = Mathf.Abs(Vector3.Dot(half, normal));
                var us = Lines(uHalf, radius);
                var vs = Lines(vHalf, radius);
                var start = vertices.Count;
                for (var j = 0; j < vs.Count; j++)
                for (var i = 0; i < us.Count; i++)
                {
                    var p = normal * nHalf + u * us[i] + v * vs[j];
                    var inner = new Vector3(Mathf.Clamp(p.x, -half.x + radius, half.x - radius),
                        Mathf.Clamp(p.y, -half.y + radius, half.y - radius), Mathf.Clamp(p.z, -half.z + radius, half.z - radius));
                    var offset = p - inner;
                    var n = offset.sqrMagnitude < 1e-8f ? normal : offset.normalized;
                    var vertex = inner + n * radius;
                    vertices.Add(vertex);
                    normals.Add(n);
                    // Contact occlusion: darker towards the base, full brightness on upward faces.
                    var height = Mathf.Clamp01((vertex.y + half.y) / Mathf.Max(.01f, size.y));
                    var occlusion = Mathf.Max(.5f + .5f * Mathf.SmoothStep(0, .7f, height), Mathf.Clamp01(n.y));
                    colors.Add(new Color(occlusion, occlusion, occlusion, 1));
                    uvs.Add(new Vector2((us[i] / uHalf + 1) / 2, (vs[j] / vHalf + 1) / 2));
                }
                var row = us.Count;
                // Unity treats clockwise triangles (seen from outside) as front faces.
                var flip = Vector3.Dot(Vector3.Cross(u, v), normal) > 0;
                for (var j = 0; j < vs.Count - 1; j++)
                for (var i = 0; i < row - 1; i++)
                {
                    var a = start + j * row + i;
                    if (!flip)
                    {
                        triangles.Add(a); triangles.Add(a + row); triangles.Add(a + 1);
                        triangles.Add(a + 1); triangles.Add(a + row); triangles.Add(a + row + 1);
                    }
                    else
                    {
                        triangles.Add(a); triangles.Add(a + 1); triangles.Add(a + row);
                        triangles.Add(a + 1); triangles.Add(a + row + 1); triangles.Add(a + row);
                    }
                }
            }
            var mesh = new Mesh { name = $"Yuvarlak kutu {size} r{radius:0.00}" };
            mesh.SetVertices(vertices);
            mesh.SetNormals(normals);
            mesh.SetUVs(0, uvs);
            mesh.SetColors(colors);
            mesh.SetTriangles(triangles, 0);
            mesh.RecalculateBounds();
            return Cache[key] = mesh;
        }

        private static List<float> Lines(float half, float radius)
        {
            var lines = new List<float>();
            for (var k = 0; k <= Segments; k++) lines.Add(-half + radius * (1 - Mathf.Cos(k * Mathf.PI / 2 / Segments)));
            for (var k = Segments; k >= 0; k--)
            {
                var value = half - radius * (1 - Mathf.Cos(k * Mathf.PI / 2 / Segments));
                if (value > lines[^1] + 1e-5f) lines.Add(value);
            }
            return lines;
        }
    }
}
