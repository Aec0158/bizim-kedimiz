using System;
using Firebase;
using Firebase.Auth;
using Firebase.Database;
using UnityEngine;
using UnityEngine.Scripting;

namespace BizimKedimiz.Data
{
    [Preserve]
    internal sealed class HouseBootstrap : MonoBehaviour
    {
        private FirebaseAuth auth;
        private IHouseDatabase database;
        private FirebaseLayoutStore remoteLayout;
        private string roomId;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
        private static void Create()
        {
            var services = new GameObject("HouseServices");
            DontDestroyOnLoad(services);
            services.AddComponent<HouseBootstrap>();
        }

        private async void Start()
        {
            try
            {
                var status = await FirebaseApp.CheckAndFixDependenciesAsync();
                if (this == null || status != DependencyStatus.Available) return;
                auth = FirebaseAuth.DefaultInstance;
                auth.StateChanged += AuthChanged;
                AuthChanged(auth, EventArgs.Empty);
            }
            catch (Exception error) { Warn(error.Message); }
        }

        private void AuthChanged(object sender, EventArgs args)
        {
            if (this == null) return;
            var uid = auth.CurrentUser?.UserId;
            if (HouseServices.Session?.UserId == uid) return;
            ClearSession();
            if (uid != null)
            {
                try
                {
                    database ??= new FirebaseHouseDatabase(FirebaseDatabase.DefaultInstance);
                    var session = new HouseSession(database, uid);
                    HouseServices.Session = session;
                    session.Changed += SessionChanged;
                    session.Failed += Warn;
                    SessionChanged();
                    return;
                }
                catch (Exception error) { Warn(error.Message); }
            }
            HouseServices.Notify();
        }

        private void SessionChanged()
        {
            var session = HouseServices.Session;
            if (roomId != session?.RoomId)
            {
                ClearRoom();
                roomId = session?.RoomId;
                if (roomId != null)
                {
                    var currentRoom = roomId;
                    bool Online() => session.IsConnected && session.RoomId == currentRoom &&
                        auth.CurrentUser?.UserId == session.UserId;
                    var care = new CareService(database, roomId, session.UserId, Online, () => session.ServerNow);
                    HouseServices.Care = care;
                    HouseServices.RemoteCats = new CatProfileStore(database, roomId, session.UserId, Online, () => session.ServerNow);
                    HouseServices.Pantry = new PantryStore(database, $"rooms/{roomId}", care);
                    HouseServices.Album = new AlbumService(database, roomId, session.UserId, Online);
                    remoteLayout = new FirebaseLayoutStore(database, roomId, session.UserId, Online);
                    remoteLayout.Failed += Warn;
                    HouseServices.SetLayout(remoteLayout);
                }
            }
            HouseServices.Notify();
        }

        private void ClearRoom()
        {
            roomId = null;
            var pantry = HouseServices.Pantry;
            var care = HouseServices.Care;
            var album = HouseServices.Album;
            HouseServices.Pantry = null;
            HouseServices.Care = null;
            HouseServices.RemoteCats?.Dispose();
            HouseServices.RemoteCats = null;
            HouseServices.Album = null;
            HouseServices.SetLayout(null);
            pantry?.Dispose();
            care?.Dispose();
            album?.Dispose();
            remoteLayout?.Dispose();
            remoteLayout = null;
        }

        private void ClearSession()
        {
            var session = HouseServices.Session;
            HouseServices.Session = null;
            ClearRoom();
            if (session == null) return;
            session.Changed -= SessionChanged;
            session.Dispose();
        }

        private static void Warn(string message) => Debug.LogWarning($"Ev verisi: {message}");

        private void OnDestroy()
        {
            if (auth != null) auth.StateChanged -= AuthChanged;
            ClearSession();
        }
    }
}
