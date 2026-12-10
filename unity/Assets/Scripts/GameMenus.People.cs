using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Human;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.AI;

namespace BizimKedimiz
{
    // Evdeki insanlar: ikinizin karakteri kedinin yanında durur, nefes alır, göz kırpar; dokununca el sallar.
    // Eski uygulamadaki gibi kayıtlar avatars/{uid} altında; partnerin değişikliği birkaç saniyede gelir.
    internal sealed partial class GameMenus
    {
        private readonly Dictionary<string, (HumanAvatar Avatar, string Json)> people = new();
        private Transform peopleRoot;
        private bool peopleLoading;

        private async Task RefreshPeople()
        {
            if (peopleLoading || house == null) return;
            peopleLoading = true;
            try
            {
                var me = MyUid;
                var members = new List<string> { me };
                if (Shared && !string.IsNullOrEmpty(partnerUid)) members.Add(partnerUid);
                await HumanData.WarmAsync();
                var records = await HomeDb.Read(HomePath + "/avatars");
                if (house == null) return;
                if (peopleRoot == null)
                {
                    peopleRoot = new GameObject("Evdeki insanlar").transform;
                    UnityEngine.SceneManagement.SceneManager.MoveGameObjectToScene(peopleRoot.gameObject, house.gameObject.scene);
                }

                foreach (var gone in people.Keys.Where(k => !members.Contains(k)).ToList())
                {
                    if (people[gone].Avatar != null) UnityEngine.Object.Destroy(people[gone].Avatar.gameObject);
                    people.Remove(gone);
                }

                var index = 0;
                foreach (var uid in members)
                {
                    var look = HumanLook.FromRecord(records?[uid]);
                    if (look == null)
                    {
                        // Partner karakter yapmadıysa görünmez; sen yapmadıysan varsayılan karakterin durur.
                        if (uid != me) { index++; continue; }
                        look = HumanLook.Default(false);
                    }
                    var json = look.ToJson().ToString(Newtonsoft.Json.Formatting.None);
                    if (people.TryGetValue(uid, out var existing) && existing.Avatar != null)
                    {
                        if (existing.Json != json)
                        {
                            existing.Avatar.Build(look);
                            people[uid] = (existing.Avatar, json);
                        }
                    }
                    else
                    {
                        await Task.Yield();
                        var avatar = HumanAvatar.Create(look, peopleRoot, uid == me ? "Ben" : "Partnerim");
                        var collider = avatar.gameObject.AddComponent<CapsuleCollider>();
                        collider.height = avatar.HeightMeters;
                        collider.center = new Vector3(0, avatar.HeightMeters / 2, 0);
                        collider.radius = 0.3f;
                        Place(avatar, index);
                        people[uid] = (avatar, json);
                    }
                    index++;
                }
            }
            catch (Exception error) { Debug.LogWarning("Karakterler yüklenemedi: " + error.Message); }
            finally { peopleLoading = false; }
        }

        private void Place(HumanAvatar avatar, int index)
        {
            var cat = UnityEngine.Object.FindFirstObjectByType<CatWalker>();
            var cam = Camera.main;
            var anchor = cat != null ? cat.transform.position : Vector3.zero;
            var toCamera = cam != null ? Vector3.ProjectOnPlane(cam.transform.position - anchor, Vector3.up).normalized : Vector3.back;
            if (toCamera.sqrMagnitude < 0.01f) toCamera = Vector3.back;
            var right = Vector3.Cross(Vector3.up, toCamera);
            var spot = anchor + right * (index == 0 ? -1.1f : 1.1f) + toCamera * 0.5f;
            if (NavMesh.SamplePosition(spot, out var hit, 2.5f, NavMesh.AllAreas)) spot = hit.position;
            avatar.transform.position = spot;
            var face = Vector3.ProjectOnPlane((anchor + toCamera * 3) - spot, Vector3.up);
            if (face.sqrMagnitude > 0.01f) avatar.transform.rotation = Quaternion.LookRotation(face);
        }

        private bool TapPerson(Ray ray)
        {
            if (!Physics.Raycast(ray, out var hit, 200)) return false;
            var avatar = hit.collider.GetComponent<HumanAvatar>();
            if (avatar == null) return false;
            var motion = avatar.GetComponent<HumanMotion>();
            motion?.Wave();
            if (Camera.main != null) motion?.LookAt(Camera.main.transform.position);
            avatar.StartCoroutine(StopLooking(motion));
            return true;
        }

        private static System.Collections.IEnumerator StopLooking(HumanMotion motion)
        {
            yield return new WaitForSeconds(3.2f);
            if (motion != null) motion.ClearLook();
        }

        private void OnCharacterSaved(string uid, HumanLook look) => _ = RefreshPeople();

        private void ConnectPeople()
        {
            house.tapHandlers.Insert(0, TapPerson);
            CharacterSaved += OnCharacterSaved;
            _ = RefreshPeople();
        }

        private void DisposePeople()
        {
            CharacterSaved -= OnCharacterSaved;
            house?.tapHandlers.Remove(TapPerson);
            if (peopleRoot != null) UnityEngine.Object.Destroy(peopleRoot.gameObject);
            people.Clear();
        }
    }
}
