using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UIElements;

namespace BizimKedimiz.Editing
{
    /// <summary>Sahne (.unity) değiştirmeden düzenleyiciyi villa sahnesine çalışma zamanında ekler.</summary>
    public sealed class EditingRig : MonoBehaviour
    {
        public HouseView House { get; private set; }
        public LayoutPresenter Presenter { get; private set; }
        public EditModeController Controller { get; private set; }
        public EditHud Hud { get; private set; }
        public EditTools Tools { get; private set; }

        public static EditingRig Current { get; private set; }

        public void Build(HouseView house)
        {
            House = house;
            Current = this;
            Presenter = gameObject.AddComponent<LayoutPresenter>();
            Presenter.Init(house);
            var previews = gameObject.AddComponent<ItemPreviewRenderer>();
            previews.Init(Presenter);
            Hud = gameObject.AddComponent<EditHud>();
            Hud.Init(house.GetComponent<UIDocument>(), previews);
            Controller = gameObject.AddComponent<EditModeController>();
            Controller.Init(house, Presenter, Hud);
            Tools = gameObject.AddComponent<EditTools>();
            Tools.Init(this);
            gameObject.AddComponent<Decor.RoomDecor>().Init(house);
        }

        private void OnDestroy()
        {
            if (Current == this)
                Current = null;
        }
    }

    public static class EditingBootstrap
    {
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        private static void Start()
        {
            SceneManager.sceneLoaded -= OnSceneLoaded;
            SceneManager.sceneLoaded += OnSceneLoaded;
            Attach();
        }

        private static void OnSceneLoaded(Scene scene, LoadSceneMode mode) => Attach();

        public static void Attach()
        {
            var house = Object.FindFirstObjectByType<HouseView>();
            if (house == null || house.rooms == null || house.rooms.Length == 0 || house.cameraRig == null)
                return;
            var existing = EditingRig.Current;
            if (existing != null && existing.House == house)
                return;
            var rig = new GameObject("Oda düzenleyici").AddComponent<EditingRig>();
            rig.Build(house);
        }
    }
}
