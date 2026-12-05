using System.Collections.Generic;
using System.IO;
using System.Linq;
using Unity.AI.Navigation;
using UnityEditor;
using UnityEditor.Animations;
using UnityEngine;
using UnityEngine.AI;
using UnityEngine.Rendering;
using UnityEngine.UIElements;

namespace BizimKedimiz.Editor
{
    public static partial class RoomAuthoring
    {
        private const int CatAgent = -887442657;
        private const string ModelSources = "Assets/Art/HouseSources";
        private static readonly int BaseColor = Shader.PropertyToID("_BaseColor");

        private static void ConfigureFeet(GameObject cat, CatWalker walker)
        {
            var placement = cat.AddComponent<CatFootPlacement>();
            placement.walker = walker;
            var skin = cat.GetComponentInChildren<SkinnedMeshRenderer>();
            var mesh = skin.sharedMesh;
            var vertices = mesh.vertices;
            var weights = mesh.boneWeights;
            var bones = skin.bones;
            var names = new[] { "BackLowerLeg_L", "FrontLowerLeg_L", "BackLowerLeg_R", "FrontLowerLeg_R" };
            placement.legs = names.Select((name, phase) =>
            {
                var index = System.Array.FindIndex(bones, bone => bone.name == name);
                var paw = Enumerable.Range(0, vertices.Length)
                    .Where(i => weights[i].boneIndex0 == index && vertices[i].y < .047f)
                    .Select(i => vertices[i]).ToList();
                var center = paw.Aggregate(Vector3.zero, (sum, vertex) => sum + vertex) / paw.Count;
                center.y = paw.Min(vertex => vertex.y);
                var lower = bones[index];
                var pawInLower = mesh.bindposes[index].MultiplyPoint3x4(center);
                return new CatFootPlacement.Leg
                {
                    upper = lower.parent,
                    lower = lower,
                    pawInLower = pawInLower,
                    pawAtRest = cat.transform.InverseTransformPoint(lower.TransformPoint(pawInLower)),
                    phase = phase * .25f
                };
            }).ToArray();
        }

        private static void Block(GameObject target, Bounds bounds)
        {
            var collider = target.AddComponent<BoxCollider>();
            var local = new Bounds(target.transform.InverseTransformPoint(bounds.center), Vector3.zero);
            for (var x = -1; x <= 1; x += 2)
                for (var y = -1; y <= 1; y += 2)
                    for (var z = -1; z <= 1; z += 2)
                        local.Encapsulate(target.transform.InverseTransformPoint(bounds.center +
                            Vector3.Scale(bounds.extents, new Vector3(x, y, z))));
            collider.center = local.center;
            collider.size = local.size;
            var blocker = target.AddComponent<NavMeshModifier>();
            blocker.overrideArea = true;
            blocker.area = 1;
        }

        // Pack the source's solid colors into a compact palette so every prop uses one draw.
        private static void Model(string source, string title, Vector3 position, float width, float yaw, bool obstacle,
            float smoothness)
        {
            var root = AssetDatabase.LoadAssetAtPath<GameObject>($"{ModelSources}/{source}.glb");
            if (root == null)
                throw new FileNotFoundException(source, $"{ModelSources}/{source}.glb");

            var colors = new List<Color>();
            var parts = new List<CombineInstance>();
            foreach (var filter in root.GetComponentsInChildren<MeshFilter>())
            {
                var mesh = filter.sharedMesh;
                var materials = filter.GetComponent<MeshRenderer>().sharedMaterials;
                for (var i = 0; i < mesh.subMeshCount; i++)
                {
                    var material = materials[i];
                    var color = material.HasProperty(BaseColor) ? material.GetColor(BaseColor) : material.color;
                    var colorIndex = colors.IndexOf(color);
                    if (colorIndex < 0)
                    {
                        colorIndex = colors.Count;
                        colors.Add(color);
                    }

                    var piece = UnityEngine.Object.Instantiate(mesh);
                    piece.uv = Enumerable.Repeat(new Vector2((colorIndex + .5f) / 32, .5f), mesh.vertexCount).ToArray();
                    parts.Add(new CombineInstance { mesh = piece, subMeshIndex = i,
                        transform = root.transform.worldToLocalMatrix * filter.transform.localToWorldMatrix });
                }
            }

            if (colors.Count > 32)
                throw new InvalidDataException($"Palette overflow: {source}");
            var palette = new Texture2D(32, 1) { name = "T_" + source + "_A", filterMode = FilterMode.Point };
            palette.SetPixels(Enumerable.Range(0, 32).Select(i => colors[Mathf.Min(i, colors.Count - 1)]).ToArray());
            palette.Apply();
            palette = Store(palette, $"{Art}/T_{source}_A.asset");

            var materialAsset = Material(source, "FFFFFF", smoothness);
            materialAsset.mainTexture = palette;
            EditorUtility.SetDirty(materialAsset);
            var combined = new Mesh { name = "SM_" + source, indexFormat = IndexFormat.UInt32 };
            combined.CombineMeshes(parts.ToArray());
            foreach (var part in parts)
                UnityEngine.Object.DestroyImmediate(part.mesh);
            var vertices = combined.vertices;
            var bounds = combined.bounds;
            var anchor = new Vector3(bounds.center.x, bounds.min.y, bounds.center.z);
            for (var i = 0; i < vertices.Length; i++)
                vertices[i] = (vertices[i] - anchor) * (width / bounds.size.x);
            combined.vertices = vertices;
            combined.RecalculateBounds();
            Unwrapping.GenerateSecondaryUVSet(combined);
            combined = Store(combined, $"{Art}/SM_{source}.asset");

            var model = new GameObject(title);
            model.transform.SetParent(architecture, false);
            model.transform.SetLocalPositionAndRotation(position, Quaternion.Euler(0, yaw, 0));
            model.AddComponent<MeshFilter>().sharedMesh = combined;
            var renderer = model.AddComponent<MeshRenderer>();
            renderer.sharedMaterial = materialAsset;
            GameObjectUtility.SetStaticEditorFlags(model, StaticEditorFlags.ContributeGI | StaticEditorFlags.BatchingStatic);
            if (obstacle)
                Block(model, renderer.bounds);
        }

        private static Transform TargetMarker()
        {
            const int segments = 32;
            var vertices = new Vector3[segments * 2];
            var triangles = new int[segments * 6];
            for (var i = 0; i < segments; i++)
            {
                var angle = 2 * Mathf.PI * i / segments;
                var radial = new Vector3(Mathf.Cos(angle), 0, Mathf.Sin(angle));
                var inner = i * 2;
                var next = (inner + 2) % vertices.Length;
                vertices[inner] = radial * .17f;
                vertices[inner + 1] = radial * .192f;
                var index = i * 6;
                triangles[index] = inner;
                triangles[index + 1] = next;
                triangles[index + 2] = inner + 1;
                triangles[index + 3] = inner + 1;
                triangles[index + 4] = next;
                triangles[index + 5] = next + 1;
            }
            var mesh = new Mesh { name = "SM_GroundTarget", vertices = vertices, triangles = triangles };
            mesh.RecalculateNormals();
            var marker = new GameObject("Yürüme hedefi");
            marker.AddComponent<MeshFilter>().sharedMesh = Store(mesh, Art + "/SM_GroundTarget.asset");
            var renderer = marker.AddComponent<MeshRenderer>();
            renderer.sharedMaterial = Material("GroundTarget", "89583D", 0, shader: "Universal Render Pipeline/Unlit");
            renderer.shadowCastingMode = ShadowCastingMode.Off;
            marker.SetActive(false);
            return marker.transform;
        }

        private static void CreateCatAnimator(GameObject cat, string path)
        {
            var legacy = cat.GetComponent<Animation>();
            if (legacy != null)
                UnityEngine.Object.DestroyImmediate(legacy);

            var controllerPath = Art + "/Misket.controller";
            var controller = AssetDatabase.LoadAssetAtPath<AnimatorController>(controllerPath);
            if (controller == null)
                controller = AnimatorController.CreateAnimatorControllerAtPath(controllerPath);

            var machine = controller.layers[0].stateMachine;
            foreach (var child in machine.states)
                machine.RemoveState(child.state);
            controller.parameters = new AnimatorControllerParameter[0];
            controller.AddParameter("Speed", AnimatorControllerParameterType.Float);
            controller.AddParameter("WalkRate", AnimatorControllerParameterType.Float);
            controller.AddParameter("Rest", AnimatorControllerParameterType.Int);

            var states = new Dictionary<string, AnimatorState>();
            foreach (var source in AssetDatabase.LoadAllAssetsAtPath(path).OfType<AnimationClip>())
            {
                var clip = UnityEngine.Object.Instantiate(source);
                clip.name = source.name;
                clip.legacy = false;
                var settings = AnimationUtility.GetAnimationClipSettings(clip);
                settings.loopTime = true;
                AnimationUtility.SetAnimationClipSettings(clip, settings);
                var state = machine.AddState(clip.name);
                state.motion = Store(clip, $"{Art}/Misket_{clip.name}.anim");
                states.Add(source.name, state);
            }

            var walk = states["walk"];
            walk.speedParameter = "WalkRate";
            walk.speedParameterActive = true;
            machine.defaultState = states["idle"];
            foreach (var (name, value) in new[] { ("idle", 0), ("sit", 1), ("sleep", 2) })
            {
                var rest = states[name];
                var toWalk = rest.AddTransition(walk);
                toWalk.hasExitTime = false;
                toWalk.duration = .10f;
                toWalk.hasFixedDuration = true;
                toWalk.AddCondition(AnimatorConditionMode.Greater, .035f, "Speed");

                foreach (var from in states.Values.Where(state => state != rest))
                {
                    var toRest = from.AddTransition(rest);
                    toRest.hasExitTime = false;
                    toRest.duration = .18f;
                    toRest.hasFixedDuration = true;
                    toRest.AddCondition(AnimatorConditionMode.Less, .035f, "Speed");
                    toRest.AddCondition(AnimatorConditionMode.Equals, value, "Rest");
                }
            }

            var animator = cat.GetComponent<Animator>();
            if (animator == null)
                animator = cat.AddComponent<Animator>();
            animator.runtimeAnimatorController = controller;
            animator.applyRootMotion = false;
            animator.cullingMode = AnimatorCullingMode.AlwaysAnimate;
            CatAnimationAuthoring.AddActions(controller);
            EditorUtility.SetDirty(controller);
        }
    }
}
