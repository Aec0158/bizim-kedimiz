using System.IO;
using System.Linq;
using System.Reflection;
using NUnit.Framework;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.AI;
using UnityEngine.SceneManagement;

namespace BizimKedimiz.Tests
{
    public sealed class HouseRoomTests
    {
        [Test]
        public void ApprovedPlanParsesAsTextAsset()
        {
            var builder = System.Type.GetType("BizimKedimiz.Editor.HouseBuilder, Assembly-CSharp-Editor", true);
            var parser = builder.GetMethod("ReadPlan", BindingFlags.Public | BindingFlags.Static);
            var asset = new TextAsset(File.ReadAllText(Path.Combine(Application.dataPath, "../../docs/house-plan.json")));
            try
            {
                Assert.That(parser.Invoke(null, new object[] { asset }).ToString(), Does.Contain("intersecting_gable"));
            }
            finally { Object.DestroyImmediate(asset); }
        }

        [Test]
        public void VillaHasTwentyRoomsAStairVoidAndDoorwayRoutes()
        {
            var scene = EditorSceneManager.OpenScene("Assets/Scenes/Room.unity", OpenSceneMode.Additive);
            try
            {
                var view = scene.GetRootGameObjects().SelectMany(g => g.GetComponentsInChildren<HouseView>()).Single();
                Assert.That(view.rooms.Length, Is.EqualTo(20));
                Assert.That(view.rooms.Select(room => room.id), Is.Unique);
                Assert.That(view.levels.Length, Is.EqualTo(2));
                var upperHall = view.rooms.Single(room => room.id == "hall_up");
                var ray = new Ray(new(10.45f, 3.3f, 17.1f), Vector3.down);
                Assert.That(upperHall.surfaces.Any(s => s.Raycast(ray, out _, .65f)), Is.False);
                var agent = view.cat.GetComponent<NavMeshAgent>();
                var filter = new NavMeshQueryFilter { agentTypeID = agent.agentTypeID, areaMask = agent.areaMask };
                CheckRoute(new(8.8f, 0, 9.65f), new(8.8f, 0, 8.6f), filter, true);
                CheckRoute(new(13.50f, 3, 14.62f), new(13.50f, 3, 13.65f), filter, true);
                CheckRoute(new(10.40f, 0, 15.10f), new(11.5f, 3, 15.08f), filter, false);
            }
            finally { EditorSceneManager.CloseScene(scene, true); }
        }

        private static void CheckRoute(Vector3 from, Vector3 to, NavMeshQueryFilter filter, bool direct)
        {
            var path = new NavMeshPath();
            Assert.That(NavMesh.SamplePosition(from, out var a, .4f, filter), Is.True, $"NavMesh at {from}");
            Assert.That(NavMesh.SamplePosition(to, out var b, .4f, filter), Is.True, $"NavMesh at {to}");
            Assert.That(NavMesh.CalculatePath(a.position, b.position, filter, path), Is.True);
            Assert.That(path.status, Is.EqualTo(NavMeshPathStatus.PathComplete), $"{from} → {to}");
            if (direct)
                Assert.That(path.corners.Length, Is.EqualTo(2));
        }

        [Test]
        public void ConcavePolygonExcludesTheMissingCorner()
        {
            var polygon = new Vector2[] { new(0, 0), new(2, 0), new(2, 1), new(1, 1), new(1, 2), new(0, 2) };
            Assert.That(HouseRoom.InPolygon(polygon, new(.4f, 1.4f)), Is.True);
            Assert.That(HouseRoom.InPolygon(polygon, new(1.6f, 1.4f)), Is.False);
        }
    }
}
