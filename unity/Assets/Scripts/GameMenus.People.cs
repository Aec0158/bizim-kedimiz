using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Data;
using BizimKedimiz.Editing;
using BizimKedimiz.Pantry;
using BizimKedimiz.Human;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.AI;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    // Evdeki insanlar. Kendi karakterini yere dokunarak yürütürsün; eşyalara dokununca o eşyaya uygun
    // eylemler, partnerine dokununca ikili hareketler çıkar. Partnerin karakteri yalnız uygulaması açıkken
    // görünür. Her iki telefon da home/presence/{uid} kaydını izler; hareketler oradan eşlenir.
    internal sealed partial class GameMenus
    {
        private const long HeartbeatMs = 15000;

        private sealed class Person
        {
            public string Uid;
            public HumanAvatar Avatar;
            public HumanWalker Walker;
            public HumanMotion Motion;
            public string LookJson;
            public long Seq = -1;
            public bool Mine;
        }

        private sealed class PeopleDriver : MonoBehaviour
        {
            public Action Tick, Paused, Resumed;
            private void Update() => Tick?.Invoke();
            private void OnApplicationPause(bool paused) { if (paused) Paused?.Invoke(); else Resumed?.Invoke(); }
            private void OnApplicationQuit() => Paused?.Invoke();
        }

        private readonly Dictionary<string, Person> people = new();
        private readonly Dictionary<string, bool> lampsOn = new();
        private readonly Dictionary<string, Light> lampLights = new();
        private Transform peopleRoot;
        private PeopleDriver peopleDriver;
        private bool peopleLoading;
        private IDisposable partnerWatch, lightsWatch;
        private string watchedPartner;
        private JObject partnerPresence;
        private long mySeq, lastBeat;
        private JObject myState = new();
        private VisualElement actionSheet;
        private int pairToken;

        private Person Me => people.TryGetValue(MyUid, out var me) ? me : null;
        private Person Partner => partnerUid != null && people.TryGetValue(partnerUid, out var p) ? p : null;

        private long NowMs => HouseServices.Session?.ServerNow ?? DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

        private bool PartnerOnline => partnerPresence != null && PresenceStatus.IsOnline(
            (long?)partnerPresence["at"] ?? 0, (bool?)partnerPresence["offline"] == true, NowMs);

        /// <summary>"Çevrimiçi" ya da "En son 5 dakika önce görüldü"; partnerin kaydı yoksa null. Sohbet başlığı gösterir.</summary>
        private string PartnerPresenceText => partnerPresence == null ? null : PresenceStatus.Describe(
            (long?)partnerPresence["at"] ?? 0, (bool?)partnerPresence["offline"] == true, NowMs);

        // ---------- Kurulum ----------

        private void ConnectPeople()
        {
            house.tapHandlers.Insert(0, TapPeopleAndThings);
            house.GroundTapped += TapGroundForMe;
            house.RoomPicked += WalkToRoom;
            house.pointerBlockers.Add(BlocksSheet);
            CharacterSaved += OnCharacterSaved;
            peopleRoot = new GameObject("Evdeki insanlar").transform;
            UnityEngine.SceneManagement.SceneManager.MoveGameObjectToScene(peopleRoot.gameObject, house.gameObject.scene);
            peopleDriver = peopleRoot.gameObject.AddComponent<PeopleDriver>();
            peopleDriver.Tick = TickPeople;
            peopleDriver.Paused = () => _ = PushPresence(true);
            peopleDriver.Resumed = () => { lastBeat = 0; _ = RefreshPeople(); };
            _ = RefreshPeople();
        }

        private void DisposePeople()
        {
            _ = PushPresence(true);
            CharacterSaved -= OnCharacterSaved;
            if (house != null)
            {
                house.tapHandlers.Remove(TapPeopleAndThings);
                house.GroundTapped -= TapGroundForMe;
                house.RoomPicked -= WalkToRoom;
                house.pointerBlockers.Remove(BlocksSheet);
            }
            partnerWatch?.Dispose();
            lightsWatch?.Dispose();
            CloseSheet();
            if (peopleRoot != null) UnityEngine.Object.Destroy(peopleRoot.gameObject);
            people.Clear();
        }

        private void OnCharacterSaved(string uid, HumanLook look) => _ = RefreshPeople();

        /// <summary>Karakterleri kayıtlarla eşler; partner yalnız çevrimiçiyse görünür.</summary>
        private async Task RefreshPeople()
        {
            if (peopleLoading || house == null || peopleRoot == null) return;
            peopleLoading = true;
            try
            {
                await HumanData.WarmAsync();
                WatchPartner();
                var me = MyUid;
                var records = await HomeDb.Read(HomePath + "/avatars");
                if (peopleRoot == null) return;

                if (Me == null)
                {
                    var saved = me == "local" ? null : await HomeDb.Read($"{HomePath}/presence/{me}");
                    var person = await Spawn(me, HumanLook.FromRecord(records?[me]) ?? HumanLook.Default(false), true);
                    if (saved?["x"] != null && TryPoint(saved, out var at)) person.Walker.Teleport(at, Quaternion.Euler(0, (float?)saved["yaw"] ?? 0, 0));
                    else Place(person.Avatar, 0);
                    lastBeat = 0;
                }
                else Restyle(Me, HumanLook.FromRecord(records?[me]) ?? HumanLook.Default(false));

                var partnerLook = Shared && partnerUid != null ? HumanLook.FromRecord(records?[partnerUid]) : null;
                if (Partner != null && (!Shared || !PartnerOnline))
                {
                    UnityEngine.Object.Destroy(Partner.Avatar.gameObject);
                    people.Remove(Partner.Uid);
                }
                else if (Shared && partnerUid != null && PartnerOnline)
                {
                    partnerLook ??= HumanLook.Default(!(Me?.Avatar.Look.Male ?? false));
                    if (Partner == null)
                    {
                        var person = await Spawn(partnerUid, partnerLook, false);
                        if (TryPoint(partnerPresence, out var at)) person.Walker.Teleport(at, Quaternion.Euler(0, (float?)partnerPresence["yaw"] ?? 0, 0));
                        else Place(person.Avatar, 1);
                        ApplyPartnerState(true);
                    }
                    else Restyle(Partner, partnerLook);
                }
            }
            catch (Exception error) { Debug.LogWarning("Karakterler yüklenemedi: " + error.Message); }
            finally { peopleLoading = false; }
        }

        private async Task<Person> Spawn(string uid, HumanLook look, bool mine)
        {
            await Task.Yield();
            var avatar = HumanAvatar.Create(look, peopleRoot, mine ? "Ben" : "Partnerim");
            var collider = avatar.gameObject.AddComponent<CapsuleCollider>();
            collider.height = avatar.HeightMeters;
            collider.center = new Vector3(0, avatar.HeightMeters / 2, 0);
            collider.radius = 0.3f;
            var person = new Person
            {
                Uid = uid, Avatar = avatar, Mine = mine, Motion = avatar.GetComponent<HumanMotion>(),
                Walker = avatar.gameObject.AddComponent<HumanWalker>(), LookJson = look.ToJson().ToString(Newtonsoft.Json.Formatting.None)
            };
            people[uid] = person;
            return person;
        }

        private static void Restyle(Person person, HumanLook look)
        {
            var json = look.ToJson().ToString(Newtonsoft.Json.Formatting.None);
            if (person.LookJson == json) return;
            person.LookJson = json;
            person.Avatar.Build(look);
            var collider = person.Avatar.GetComponent<CapsuleCollider>();
            collider.height = person.Avatar.HeightMeters;
            collider.center = new Vector3(0, person.Avatar.HeightMeters / 2, 0);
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
            var face = Vector3.ProjectOnPlane(anchor + toCamera * 3 - spot, Vector3.up);
            avatar.transform.SetPositionAndRotation(spot, face.sqrMagnitude > 0.01f ? Quaternion.LookRotation(face) : Quaternion.identity);
        }

        private static bool TryPoint(JToken state, out Vector3 point)
        {
            point = default;
            if (state?["x"] == null || state["z"] == null) return false;
            point = new Vector3((float)state["x"], (float?)state["y"] ?? 0, (float)state["z"]);
            return true;
        }

        // ---------- Her kare ----------

        private void TickPeople()
        {
            if (house == null) return;
            foreach (var person in people.Values)
            {
                if (person.Avatar == null) continue;
                var visible = IsOnVisibleLevel(person.Avatar.transform.position);
                foreach (var r in person.Avatar.GetComponentsInChildren<Renderer>())
                    if (r.forceRenderingOff == visible) r.forceRenderingOff = !visible;
            }
            if (Me != null && NowMs - lastBeat > HeartbeatMs) _ = PushPresence(false);
            if (Partner != null && !PartnerOnline) _ = RefreshPeople();
        }

        private bool IsOnVisibleLevel(Vector3 position)
        {
            if (house.ActiveLevel < 0) return true;
            HouseRoom best = null;
            var gap = float.MaxValue;
            foreach (var room in house.rooms)
            {
                if (!HouseRoom.InPolygon(room.polygon, new Vector2(position.x, position.z))) continue;
                var dy = Mathf.Abs(position.y - room.transform.position.y);
                if (dy < gap) { gap = dy; best = room; }
            }
            return best == null || best.level == house.ActiveLevel;
        }

        // ---------- Eşleme ----------

        private void WatchPartner()
        {
            if (!Shared || string.IsNullOrEmpty(partnerUid) || home == null)
            {
                partnerWatch?.Dispose();
                partnerWatch = null;
                watchedPartner = null;
                return;
            }
            if (watchedPartner == partnerUid && partnerWatch != null) return;
            partnerWatch?.Dispose();
            watchedPartner = partnerUid;
            partnerWatch = HomeDb.Watch($"{HomePath}/presence/{partnerUid}", value =>
            {
                partnerPresence = value as JObject;
                var online = PartnerOnline;
                if ((Partner == null) == online) _ = RefreshPeople();
                else ApplyPartnerState(false);
            }, error => Debug.LogWarning("Partner durumu okunamadı: " + error));
            lightsWatch?.Dispose();
            lightsWatch = HomeDb.Watch($"{HomePath}/lights", value =>
            {
                foreach (var key in lampsOn.Keys.ToList()) if (value?[key] == null) SetLamp(key, false, false);
                if (value is JObject lamps)
                    foreach (var p in lamps.Properties()) SetLamp(p.Name, (bool?)p.Value["on"] == true, false);
            }, _ => { });
        }

        private async Task PushPresence(bool offline)
        {
            var me = Me;
            if (me?.Avatar == null || MyUid == "local" || home == null) return;
            lastBeat = NowMs;
            var anchor = me.Walker.Moving ? me.Walker.Destination : me.Walker.Anchor != null ? me.Walker.Destination : me.Avatar.transform.position;
            var state = new Dictionary<string, object>(myState.Properties().ToDictionary(p => p.Name, p => (object)p.Value))
            {
                ["at"] = NowMs, ["offline"] = offline, ["seq"] = mySeq,
                ["x"] = Math.Round(anchor.x, 3), ["y"] = Math.Round(anchor.y, 3), ["z"] = Math.Round(anchor.z, 3),
                ["yaw"] = Math.Round(me.Avatar.transform.eulerAngles.y, 1)
            };
            try { await HomeDb.Update($"{HomePath}/presence/{MyUid}", state); }
            catch (Exception error) { Debug.LogWarning("Durum yazılamadı: " + error.Message); }
        }

        /// <summary>Kendi yaptığımı kaydeder: partnerin telefonu aynı hareketi oynatır.</summary>
        private void Announce(string kind, Dictionary<string, object> values = null)
        {
            mySeq++;
            myState = new JObject { ["kind"] = kind, ["actAt"] = NowMs };
            if (values != null) foreach (var (k, v) in values) myState[k] = JToken.FromObject(v);
            _ = PushPresence(false);
        }

        /// <summary>Partnerin son hareketini bu telefondaki partner karakterine uygular.</summary>
        private void ApplyPartnerState(bool initial)
        {
            var partner = Partner;
            var state = partnerPresence;
            if (partner == null || state == null) return;
            var seq = (long?)state["seq"] ?? 0;
            if (seq == partner.Seq) return;
            partner.Seq = seq;
            var kind = (string)state["kind"] ?? "idle";
            var fresh = NowMs - ((long?)state["actAt"] ?? 0) < 20000;
            TryPoint(state, out var at);
            switch (kind)
            {
                case "move":
                    if (initial) partner.Walker.Teleport(at, Quaternion.Euler(0, (float?)state["yaw"] ?? 0, 0));
                    else partner.Walker.WalkTo(at);
                    partner.Motion.Play(HumanMotion.Act.Idle);
                    break;
                case "item":
                    var visual = EditingRig.Current?.Presenter?.Visual((string)state["item"]);
                    if (visual != null || (string)state["action"] == "dance") DoItem(partner, visual, (string)state["action"], initial, false);
                    break;
                case "wave":
                    if (fresh) partner.Motion.Wave();
                    break;
                case "pair":
                    if ((string)state["with"] == MyUid && fresh && Me != null) DoPair(partner, Me, (string)state["action"], false);
                    else if (initial && at != default) partner.Walker.Teleport(at, Quaternion.Euler(0, (float?)state["yaw"] ?? 0, 0));
                    else if (at != default) partner.Walker.WalkTo(at);
                    break;
                default:
                    if (at != default && (partner.Avatar.transform.position - at).sqrMagnitude > 0.25f) partner.Walker.WalkTo(at);
                    break;
            }
        }

        // ---------- Dokunma ----------

        private bool Editing => UnityEngine.Object.FindFirstObjectByType<EditModeController>()?.Active == true;

        private bool TapGroundForMe(Vector3 point)
        {
            var me = Me;
            if (me == null || Editing) return false;
            CloseSheet();
            if (!me.Walker.WalkTo(point)) return false;
            me.Motion.EyesClosed = false;
            Announce("move");
            return true;
        }

        /// <summary>Seçilen odaya karakter yürür (dokunulan noktaya ya da odanın ortasına).</summary>
        private void WalkToRoom(HouseRoom room, Vector3? point)
        {
            var me = Me;
            if (me == null || Editing || room == null) return;
            if (point == null && room.Contains(me.Avatar.transform.position)) return;
            CloseSheet();
            var target = point ?? RoomPoint(room);
            if (target == null) return;
            if (!me.Walker.WalkTo(target.Value))
            {
                HomeToast($"{room.title} odasına yürüyerek ulaşılamıyor.");
                return;
            }
            me.Motion.EyesClosed = false;
            Announce("move");
        }

        /// <summary>Odanın içinde yürünebilir bir nokta: önce ortası, olmazsa köşelere doğru.</summary>
        private static Vector3? RoomPoint(HouseRoom room)
        {
            var y = room.transform.position.y;
            var center = new Vector3(room.planBounds.center.x, y, room.planBounds.center.y);
            var candidates = new List<Vector3> { center };
            if (room.polygon != null)
            {
                var mean = Vector2.zero;
                foreach (var p in room.polygon) mean += p;
                mean /= Mathf.Max(1, room.polygon.Length);
                candidates.Add(new Vector3(mean.x, y, mean.y));
                foreach (var p in room.polygon) candidates.Add(Vector3.Lerp(new Vector3(mean.x, y, mean.y), new Vector3(p.x, y, p.y), 0.5f));
            }
            foreach (var c in candidates)
                if (NavMesh.SamplePosition(c, out var hit, 1.2f, NavMesh.AllAreas) && room.Contains(hit.position)) return hit.position;
            return null;
        }

        private bool TapPeopleAndThings(Ray ray)
        {
            if (Editing || house.ActiveLevel < 0 || Me == null) return false;
            if (Physics.Raycast(ray, out var hit, 200) && hit.collider.GetComponent<HumanAvatar>() is { } avatar)
            {
                var person = people.Values.FirstOrDefault(p => p.Avatar == avatar);
                if (person == null) return false;
                actionSheetTarget = person;
                if (person.Mine) ShowSheet("Ben", "Ne yapmak istersin?", MyActions());
                else ShowSheet(PartnerName, "Birlikte bir şey yapın", PairActions(person));
                return true;
            }
            var visual = EditingRig.Current?.Presenter?.Pick(ray);
            if (visual == null || visual.Def == null || IsPantry(visual)) return false;
            var actions = ItemActions(visual);
            if (actions.Count == 0) return false;
            ShowItemSheet(visual, actions);
            return true;
        }

        private static bool IsPantry(ItemVisual v) => v.Def.id is "stock_feed_fridge" or "fridge" or "stock_laundry_pantry_shelf";

        // ---------- Eylem listeleri ----------

        private static readonly CultureInfo TrCulture = new("tr-TR");

        private static string Words(ItemVisual v) =>
            (v.Def.title + (StockCatalog.IsProduct(v.Def.id) ? "" : $" {v.Def.id} {v.Def.baseId}")).ToLower(TrCulture);

        private static bool Has(string text, params string[] words) => words.Any(text.Contains);

        private static List<(string Id, string Label)> ItemActions(ItemVisual v)
        {
            var w = Words(v);
            var list = new List<(string, string)>();
            if (v.ArtId != null) { list.Add(("art", "Yakından bak")); return list; }
            if (v.Def.anchor == AnchorKind.Food || Has(w, "mama kab")) { list.Add(("bowl", "Mama kabını temizle")); list.Add(("feed", "Mama koy")); }
            else if (v.Def.anchor == AnchorKind.Water || Has(w, "su kab")) list.Add(("water", "Suyunu değiştir"));
            else if (v.Def.anchor == AnchorKind.Litter || Has(w, "kum kab", "litter")) list.Add(("litter", "Kumunu değiştir"));
            else if (Has(w, "kedi yata", "cat_bed", "cushion")) list.Add(("catsleep", "Kediyi yatır"));
            else if (Has(w, "kedi ağac", "cat_tree", "tırmalama", "yumağ", "yumak", "oyuncak", "peluş")) list.Add(("catplay", "Kediyle oyna"));
            else if (Has(w, "yatak", "bed") ) { list.Add(("lie", "Uzan")); list.Add(("sleep", "Uyu")); }
            else if (Has(w, "kanepe", "sofa", "berjer", "koltuk", "chair", "bench", "bank", "puf", "pouf", "minder", "bean", "recliner", "takım"))
                list.Add(("sit", "Otur"));
            else if (Has(w, "yemek masa", "dining")) list.Add(("sit", "Masaya otur"));
            else if (Has(w, "çalışma masa", "desk")) list.Add(("sit", "Çalış"));
            else if (Has(w, "piyano", "piano")) list.Add(("play", "Piyano çal"));
            else if (Has(w, "lambader", "lamba", "lamp")) list.Add(("lamp", "Işığı aç / kapat"));
            else if (Has(w, "ateş")) list.Add(("lamp", "Ateşi yak / söndür"));
            else if (Has(w, "tv", "televizyon", "projekt", "projeksiyon")) list.Add(("tv", "Televizyonu aç / kapat"));
            else if (Has(w, "kitaplık", "bookshelf", "kitap")) list.Add(("read", "Kitap oku"));
            else if (Has(w, "monstera", "palm", "kaktüs", "cactus", "saksı", "plant", "çiçek", "bitki", "flowers", "bostan", "ağaç", "çalı")) list.Add(("plant", "Çiçeği sula"));
            else if (Has(w, "ocak", "hob", "tezgâh", "tezgah", "counter", "adası", "island", "evye")) list.Add(("cook", "Yemek yap"));
            else if (Has(w, "gardırop", "wardrobe", "şifonyer", "dresser")) list.Add(("dress", "Kıyafet değiştir"));
            else if (Has(w, "lavabo", "vanity", "ayna")) list.Add(("wash", "Elini yüzünü yıka"));
            else if (Has(w, "çamaşır", "washer")) list.Add(("laundry", "Çamaşır yıka"));
            else if (Has(w, "küvet", "bath", "duş")) list.Add(("bath", "Banyoyu temizle"));
            return list;
        }

        private List<(string Id, string Label)> MyActions() => new()
        {
            ("wave", "El salla"), ("dance", "Dans et"), ("stand", "Ayağa kalk"), ("outfit", "Karakterimi düzenle")
        };

        private List<(string Id, string Label)> PairActions(Person partner) => new()
        {
            ("hug", "Sarıl"), ("kiss", "Öp"), ("highfive", "Beşlik çak"), ("dance", "Birlikte dans et"), ("wave", "El salla")
        };

        // ---------- Alt sayfa ----------

        private void ShowItemSheet(ItemVisual visual, List<(string Id, string Label)> actions)
        {
            var title = visual.Def.title;
            ShowSheet(title, "", actions.Select(a => (a.Id, a.Label)).ToList(), id =>
            {
                CloseSheet();
                if (id == "feed") { PantryDirector.Current?.OpenCabinet("fridge"); return; }
                if (id == "art") { ShowArtViewer(visual.ArtId, title); return; }
                DoItem(Me, visual, id, false, true);
            });
            if (actions.Any(a => a.Id is "bowl" or "water" or "litter")) _ = FillCareDetail(actions.First().Id);
        }

        private async Task FillCareDetail(string kind)
        {
            try
            {
                var care = await HomeDb.Read($"{HomePath}/houseCare/{kind}");
                var at = (long?)care?["at"] ?? 0;
                var label = actionSheet?.Q<Label>(className: "people-sheet-detail");
                if (label == null) return;
                label.text = at <= 0 ? "Henüz hiç yapılmadı." : $"Son kez {Ago(at)} yapıldı.";
            }
            catch { /* ayrıntı isteğe bağlı */ }
        }

        private string Ago(long at)
        {
            var minutes = Math.Max(0, (NowMs - at) / 60000);
            return minutes < 1 ? "az önce" : minutes < 60 ? $"{minutes} dakika önce" : minutes < 48 * 60 ? $"{minutes / 60} saat önce" : $"{minutes / 1440} gün önce";
        }

        private void ShowSheet(string title, string detail, List<(string Id, string Label)> actions, Action<string> picked = null)
        {
            CloseSheet();
            var root = house.GetComponent<UIDocument>().rootVisualElement;
            actionSheet = new VisualElement { name = "people-sheet" };
            actionSheet.AddToClassList("people-sheet");
            var head = new VisualElement();
            head.AddToClassList("people-sheet-head");
            head.Add(Text(title, "people-sheet-title"));
            var close = new Button(CloseSheet) { text = "Kapat" };
            close.AddToClassList("people-sheet-close");
            head.Add(close);
            actionSheet.Add(head);
            actionSheet.Add(Text(detail, "people-sheet-detail"));
            var row = new VisualElement();
            row.AddToClassList("people-sheet-actions");
            foreach (var (id, label) in actions)
            {
                var button = new Button(() =>
                {
                    if (picked != null) picked(id);
                    else RunPersonAction(id);
                }) { text = label };
                button.AddToClassList("people-sheet-action");
                row.Add(button);
            }
            actionSheet.Add(row);
            root.Add(actionSheet);
        }

        private void CloseSheet()
        {
            actionSheet?.RemoveFromHierarchy();
            actionSheet = null;
        }

        private bool BlocksSheet(Vector2 screen)
        {
            if (actionSheet?.panel == null) return false;
            var point = RuntimePanelUtils.ScreenToPanel(actionSheet.panel, new Vector2(screen.x, Screen.height - screen.y));
            return actionSheet.worldBound.Contains(point);
        }

        private void RunPersonAction(string id)
        {
            CloseSheet();
            var me = Me;
            if (me == null) return;
            switch (id)
            {
                case "wave": me.Motion.Wave(); Announce("wave"); break;
                case "dance":
                    if (Partner != null && actionSheetTarget == Partner) DoPair(me, Partner, "dance", true);
                    else { me.Walker.Stop(); me.Motion.Play(HumanMotion.Act.Dance); Announce("item", new() { ["item"] = "", ["action"] = "dance" }); }
                    break;
                case "stand": me.Walker.WalkTo(me.Avatar.transform.position); me.Motion.Play(HumanMotion.Act.Idle); me.Motion.EyesClosed = false; Announce("move"); break;
                case "outfit": Open(5); ShowCharacter(); break;
                case "hug": case "kiss": case "highfive":
                    if (Partner != null) DoPair(me, Partner, id, true);
                    break;
            }
            actionSheetTarget = null;
        }

        private Person actionSheetTarget;

        // ---------- Eşya eylemleri ----------

        /// <summary>
        /// Karakteri eşyaya yürütür ve eylemi yapar. own: benim karakterimse bakım kaydı da yazılır ve
        /// partnere duyurulur; değilse yalnız görünüm oynatılır.
        /// </summary>
        private void DoItem(Person person, ItemVisual visual, string action, bool instant, bool own)
        {
            if (person == null) return;
            if (action == "dance") { person.Walker.Stop(); person.Motion.Play(HumanMotion.Act.Dance); return; }
            if (visual == null) return;
            var bounds = WorldBounds(visual);
            var center = bounds.center;
            var floorY = bounds.min.y;
            // Eşyanın önü: dört yandan boş zemine en iyi oturanı (önce modelin önü, sonra karaktere yakın taraf).
            var from = person.Avatar.transform.position;
            var itemRoom = EditingRig.Current?.Presenter?.HouseRoomOf(visual.Data.room);
            var outward = visual.transform.forward;
            var approach = center;
            var best = float.MaxValue;
            var forward = Vector3.ProjectOnPlane(visual.transform.forward, Vector3.up).normalized;
            var right = Vector3.ProjectOnPlane(visual.transform.right, Vector3.up).normalized;
            foreach (var (dir, bias) in new[] { (forward, 0f), (right, 0.15f), (-right, 0.15f), (-forward, 0.3f) })
            {
                var extent = Mathf.Abs(Vector3.Dot(dir, right)) > 0.5f ? Mathf.Abs(Vector3.Dot(bounds.extents, new Vector3(Mathf.Abs(right.x), 0, Mathf.Abs(right.z))))
                    : Mathf.Abs(Vector3.Dot(bounds.extents, new Vector3(Mathf.Abs(forward.x), 0, Mathf.Abs(forward.z))));
                var candidate = new Vector3(center.x, floorY, center.z) + dir * (extent + 0.4f);
                if (!NavMesh.SamplePosition(candidate, out var near, 1.2f, NavMesh.AllAreas)) continue;
                var miss = Vector3.Distance(near.position, candidate);
                if (miss > 0.45f) continue;
                if (itemRoom != null && !itemRoom.Contains(near.position)) continue;
                var score = miss + bias + Vector3.Distance(near.position, from) * 0.05f;
                if (score < best) { best = score; approach = near.position; outward = dir; }
            }
            if (best == float.MaxValue)
            {
                outward = Vector3.ProjectOnPlane(from - center, Vector3.up).normalized;
                if (NavMesh.SamplePosition(center + outward, out var near, 2f, NavMesh.AllAreas)) approach = near.position;
            }
            var reach = Mathf.Max(bounds.extents.x, bounds.extents.z);
            var faceItem = Quaternion.LookRotation(Vector3.ProjectOnPlane(center - approach, Vector3.up).normalized);
            var faceAway = Quaternion.LookRotation(Vector3.ProjectOnPlane(approach - center, Vector3.up).normalized);

            person.Motion.EyesClosed = false;
            Vector3? settle = null;
            Quaternion face = faceItem;
            HumanMotion.Act pose;
            float hold = 0;
            switch (action)
            {
                case "sit":
                    pose = HumanMotion.Act.Sit;
                    face = faceAway;
                    var seat = Mathf.Clamp(bounds.size.y * 0.52f, 0.3f, 0.55f);
                    if (Has(Words(visual), "masa", "dining", "desk")) { seat = 0.47f; face = faceItem; settle = approach; }
                    else settle = new Vector3(center.x, floorY, center.z) + outward * Mathf.Min(reach * 0.25f, 0.25f);
                    person.Motion.SeatHeight = seat + (settle.Value.y - floorY);
                    break;
                case "lie":
                case "sleep":
                {
                    pose = HumanMotion.Act.Lie;
                    // Yatağın uzun ekseni boyunca, baş yatak başına; karakter sırtüstü.
                    var axis = bounds.size.x > bounds.size.z ? visual.transform.right : visual.transform.forward;
                    axis = Vector3.ProjectOnPlane(axis, Vector3.up).normalized;
                    if (Vector3.Dot(axis, -visual.transform.forward) < 0) axis = -axis;
                    var length = person.Avatar.HeightMeters;
                    var top = floorY + Mathf.Clamp(bounds.size.y * 0.55f, 0.35f, 0.65f);
                    settle = new Vector3(center.x, top, center.z) - axis * (length * 0.5f) + Vector3.up * 0.12f;
                    face = Quaternion.LookRotation(Vector3.up, axis);
                    if (action == "sleep") person.Motion.EyesClosed = true;
                    break;
                }
                case "bowl": case "water": case "litter": case "plant": case "laundry": case "bath":
                    pose = HumanMotion.Act.Kneel; hold = 2.6f; break;
                case "read": pose = HumanMotion.Act.Read; break;
                case "play": pose = HumanMotion.Act.Play; break;
                case "catplay": case "catsleep": pose = HumanMotion.Act.Kneel; hold = 2.2f; break;
                default: pose = HumanMotion.Act.Reach; hold = action is "lamp" or "tv" or "dress" ? 0.9f : action is "cook" or "wash" ? 0 : 1.5f; break;
            }

            void Act()
            {
                person.Motion.Play(pose);
                if (hold > 0) peopleDriver.StartCoroutine(Finish(hold));
                else if (own) Complete(person, visual, action);
            }

            System.Collections.IEnumerator Finish(float seconds)
            {
                yield return new WaitForSeconds(seconds);
                if (person.Motion.Current != pose) yield break;
                if (own) Complete(person, visual, action);
                person.Motion.Play(HumanMotion.Act.Idle);
            }

            if (instant)
            {
                person.Walker.Teleport(settle ?? approach, face);
                person.Motion.Play(pose is HumanMotion.Act.Kneel ? HumanMotion.Act.Idle : pose);
                return;
            }
            if (!person.Walker.WalkTo(approach, Act, settle, face)) return;
            if (own) Announce("item", new() { ["item"] = visual.Data.id, ["action"] = action });
        }

        private static Bounds WorldBounds(ItemVisual visual)
        {
            var b = visual.LocalBounds;
            var world = new Bounds(visual.transform.TransformPoint(b.center), Vector3.zero);
            for (var i = 0; i < 8; i++)
            {
                var corner = b.center + Vector3.Scale(b.extents, new Vector3((i & 1) == 0 ? -1 : 1, (i & 2) == 0 ? -1 : 1, (i & 4) == 0 ? -1 : 1));
                world.Encapsulate(visual.transform.TransformPoint(corner));
            }
            return world;
        }

        /// <summary>Eylemin evdeki sonucu: bakım kaydı, ışık, kıyafet ekranı…</summary>
        private async void Complete(Person person, ItemVisual visual, string action)
        {
            try
            {
                switch (action)
                {
                    case "bowl": case "water": case "litter":
                        var applied = await ReportHouseCare(action);
                        HomeToast(applied ? action switch
                        {
                            "bowl" => "Mama kabı tertemiz.", "water" => "Misket'in suyu tazelendi.", _ => "Kum kabı yenilendi."
                        } : "Bunu az önce yaptınız; biraz sonra tekrar dene.");
                        break;
                    case "catplay":
                        house.cat?.GetComponent<Cats.CatBehaviour>()?.Care("play");
                        if (HouseServices.Care != null) await HouseServices.Care.Report("play");
                        HomeToast("Misket'le oynadın.");
                        break;
                    case "catsleep":
                        house.cat?.GetComponent<Cats.CatBehaviour>()?.Care("sleep");
                        if (HouseServices.Care != null) await HouseServices.Care.Report("sleep");
                        HomeToast("Misket yatağına kıvrıldı.");
                        break;
                    case "lamp": case "tv":
                        var on = !(lampsOn.TryGetValue(visual.Data.id, out var current) && current);
                        SetLamp(visual.Data.id, on, action == "tv");
                        if (home != null)
                            await HomeDb.Update($"{HomePath}/lights", new Dictionary<string, object>
                            {
                                [visual.Data.id] = on ? new Dictionary<string, object> { ["on"] = true, ["tv"] = action == "tv" } : null
                            });
                        break;
                    case "dress": Open(5); ShowCharacter(); break;
                    case "plant": HomeToast("Çiçekler sulandı."); break;
                    case "laundry": HomeToast("Çamaşırlar makinede."); break;
                    case "bath": HomeToast("Banyo pırıl pırıl."); break;
                }
            }
            catch (Exception error) { HomeToast(error.Message); }
        }

        private async Task<bool> ReportHouseCare(string kind)
        {
            if (HouseServices.Care != null) return await HouseServices.Care.Report(kind);
            await HomeDb.Update(HomePath, new Dictionary<string, object>
            {
                [$"houseCare/{kind}"] = new Dictionary<string, object> { ["at"] = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), ["uid"] = MyUid }
            });
            return true;
        }

        private void SetLamp(string itemId, bool on, bool tv)
        {
            lampsOn[itemId] = on;
            var visual = EditingRig.Current?.Presenter?.Visual(itemId);
            if (!lampLights.TryGetValue(itemId, out var light) || light == null)
            {
                if (!on || visual == null) return;
                var bounds = WorldBounds(visual);
                var go = new GameObject("Lamba ışığı");
                go.transform.SetParent(visual.transform, false);
                go.transform.position = tv ? bounds.center + visual.transform.forward * (bounds.extents.z + 0.3f) : new Vector3(bounds.center.x, bounds.max.y - 0.15f, bounds.center.z);
                light = go.AddComponent<Light>();
                light.type = LightType.Point;
                light.color = tv ? new Color(0.62f, 0.75f, 1f) : new Color(1f, 0.82f, 0.6f);
                light.range = tv ? 3.5f : 4.5f;
                light.intensity = tv ? 1.6f : 2.4f;
                light.shadows = LightShadows.None;
                lampLights[itemId] = light;
            }
            light.enabled = on;
        }

        // ---------- İkili hareketler ----------

        /// <summary>Kişi diğerine yürür, yüz yüze gelirler ve ikisi birlikte hareketi yapar.</summary>
        private void DoPair(Person actor, Person other, string action, bool own)
        {
            if (actor?.Avatar == null || other?.Avatar == null) return;
            var token = ++pairToken;
            var distance = action switch { "hug" => 0.38f, "kiss" => 0.34f, "highfive" => 0.75f, _ => 0.9f };
            var otherPos = other.Avatar.transform.position;
            var toActor = Vector3.ProjectOnPlane(actor.Avatar.transform.position - otherPos, Vector3.up);
            if (toActor.sqrMagnitude < 0.01f) toActor = other.Avatar.transform.forward;
            toActor.Normalize();
            var spot = otherPos + toActor * distance;
            var faceOther = Quaternion.LookRotation(-toActor);
            var otherFace = Quaternion.LookRotation(toActor);
            var pose = action switch
            {
                "hug" => HumanMotion.Act.Hug, "kiss" => HumanMotion.Act.Kiss, "highfive" => HumanMotion.Act.HighFive, _ => HumanMotion.Act.Dance
            };
            other.Walker.Stop();
            other.Motion.EyesClosed = actor.Motion.EyesClosed = false;
            actor.Walker.WalkTo(spot, () =>
            {
                if (token != pairToken) return;
                other.Walker.Face(otherFace);
                actor.Motion.Play(pose);
                other.Motion.Play(pose);
                actor.Motion.LookAt(other.Avatar.transform.position + Vector3.up * 1.55f);
                other.Motion.LookAt(actor.Avatar.transform.position + Vector3.up * 1.55f);
                peopleDriver.StartCoroutine(EndPair(token, actor, other, action == "dance" ? 6f : action == "highfive" ? 1.6f : 3.5f));
                if (own && action == "hug") HomeToast($"{PartnerName} ile sarıldınız.");
            }, null, faceOther);
            if (own) Announce("pair", new() { ["with"] = other.Uid, ["action"] = action });
        }

        private System.Collections.IEnumerator EndPair(int token, Person a, Person b, float seconds)
        {
            yield return new WaitForSeconds(seconds);
            if (token != pairToken) yield break;
            foreach (var p in new[] { a, b })
            {
                if (p?.Motion == null) continue;
                p.Motion.Play(HumanMotion.Act.Idle);
                p.Motion.ClearLook();
            }
        }

        // ---------- Bildirim ----------

        private void HomeToast(string text)
        {
            var root = house?.GetComponent<UIDocument>()?.rootVisualElement;
            if (root == null) return;
            var toast = new Label(text);
            toast.AddToClassList("people-toast");
            root.Add(toast);
            toast.schedule.Execute(() => toast.RemoveFromHierarchy()).StartingIn(2400);
        }
    }
}
