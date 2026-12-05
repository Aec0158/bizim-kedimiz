using System.Linq;
using UnityEditor;
using UnityEditor.Animations;
using UnityEngine;

namespace BizimKedimiz.Editor
{
    public static class CatAnimationAuthoring
    {
        [MenuItem("Bizim Kedimiz/Kedi kliplerini güncelle")]
        public static void Build() => AddActions(
            AssetDatabase.LoadAssetAtPath<AnimatorController>("Assets/Art/Room/Misket.controller"));

        internal static void AddActions(AnimatorController controller)
        {
            var index = System.Array.FindIndex(controller.layers, layer => layer.name == "Cat Actions");
            if (index < 0)
            {
                controller.AddLayer("Cat Actions");
                index = controller.layers.Length - 1;
            }
            var layers = controller.layers;
            var machine = layers[index].stateMachine;
            var existing = machine.states.ToDictionary(item => item.state.name, item => item.state);
            if (!existing.TryGetValue("Locomotion", out var empty))
                empty = machine.AddState("Locomotion");
            empty.writeDefaultValues = false;
            machine.defaultState = empty;
            layers[index].defaultWeight = 1;
            controller.layers = layers;

            var source = AssetDatabase.LoadAllAssetsAtPath("Assets/Art/Cat/MisketClips.glb")
                .OfType<AnimationClip>().Where(clip => clip.name is not ("idle" or "sit" or "walk")).ToArray();
            foreach (var asset in source)
            {
                var state = existing.TryGetValue(asset.name, out var previous) ? previous : machine.AddState(asset.name);
                state.motion = asset;
                state.writeDefaultValues = false;
            }
            EditorUtility.SetDirty(controller);
            AssetDatabase.SaveAssets();
            Debug.Log($"Cat clips imported: {source.Length} action clips, 4 base states");
        }
    }
}
