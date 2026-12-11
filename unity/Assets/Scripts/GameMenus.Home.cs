using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Data;
using BizimKedimiz.Editing;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace BizimKedimiz
{
    // Ortak ev: hesap ve oda açıkken kedi, bakım, kiler, albüm, mağaza cüzdanı, oyun rekorları ve isimler
    // iki telefonda aynı veriyi kullanır. Hesapsızken aynı servisler cihazdaki yerel ev kaydıyla çalışır.
    internal sealed partial class GameMenus
    {
        private static readonly string[] LevelKeys = { "easy", "normal", "hard" };
        private static readonly HashSet<string> SharedOwned = new();

        private CloudHouseDatabase home;
        private string homeRoom, partnerUid;
        private readonly Dictionary<string, string> names = new();
        private bool connecting;

        private IHouseDatabase HomeDb => home != null ? home : PantryAccess.LocalDatabase;
        private string HomePath => "rooms/" + (home != null ? home.RoomId : LocalPantryDatabase.RoomId);
        private string HomeUser => home != null ? cloud.UserId : LocalPantryDatabase.UserId;
        private bool Shared => home != null;

        private string NameOf(string uid, string fallback) =>
            uid != null && names.TryGetValue(uid, out var name) && !string.IsNullOrWhiteSpace(name) ? name : fallback;

        private string MyName => NameOf(cloud?.UserId, cloud?.SignedIn == true ? EmailName(cloud.Email) : "Sen");
        private string PartnerName => NameOf(partnerUid, "Partnerin");

        private static string EmailName(string email)
        {
            if (string.IsNullOrEmpty(email)) return "Sen";
            var local = email.Split('@')[0].Split('.', '_', '-', '+')[0];
            return local.Length == 0 ? "Sen" : char.ToUpper(local[0], new System.Globalization.CultureInfo("tr-TR")) + local.Substring(1);
        }

        /// <summary>Hesap ve onaylı oda varsa ortak eve bağlanır; zaten bağlıysa hiçbir şey yapmaz.</summary>
        private async Task EnsureHome()
        {
            if (cloud?.SignedIn != true || string.IsNullOrEmpty(cloud.Room))
            {
                DisconnectHome();
                return;
            }
            if (connecting || home != null && homeRoom == cloud.Room) return;
            connecting = true;
            try
            {
                var room = cloud.Room;
                var uid = cloud.UserId;
                var owner = await cloud.Owner();
                if (owner == null || cloud.Room != room) return;
                var partner = owner == uid ? (string)await cloud.Partner() : owner;
                DisconnectHome();
                home = new CloudHouseDatabase(cloud, room);
                homeRoom = room;
                partnerUid = partner;
                await SeedHome(owner, partner);

                bool Online() => Application.internetReachability != NetworkReachability.NotReachable;
                long Now() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                var care = new CareService(home, room, uid, Online, Now);
                HouseServices.Care = care;
                HouseServices.RemoteCats = new CatProfileStore(home, room, uid, Online, Now);
                HouseServices.Pantry = new PantryStore(home, "rooms/" + room, care);
                HouseServices.Album = new AlbumService(home, room, uid, Online);
                await LoadNames();
                await RefreshOwned();
                avatarLetter.text = ProfileInitial();
                HouseServices.Notify();
            }
            catch (OperationCanceledException) { }
            catch (Exception error) { Debug.LogWarning("Ortak eve bağlanılamadı: " + error.Message); }
            finally { connecting = false; }
        }

        /// <summary>Yeni ortak evde kedi kaydı, üyeler ve isim yoksa oluşturur; mevcut verilere dokunmaz.</summary>
        private async Task SeedHome(string owner, string partner)
        {
            var pet = await home.Read(HomePath + "/pet");
            var members = await home.Read(HomePath + "/members");
            var me = await home.Read($"{HomePath}/profiles/{cloud.UserId}/name");
            var patch = new Dictionary<string, object>();
            if (pet == null)
                patch["pet"] = new Dictionary<string, object>
                {
                    ["hunger"] = 40, ["joy"] = 80, ["energy"] = 76, ["careCount"] = 0, ["updatedAt"] = HouseJson.Timestamp
                };
            if ((string)members?["ownerUid"] != owner) patch["members/ownerUid"] = owner;
            if (partner != null && (string)members?["partnerUid"] != partner) patch["members/partnerUid"] = partner;
            if (me == null || string.IsNullOrWhiteSpace((string)me))
                patch[$"profiles/{cloud.UserId}/name"] = string.IsNullOrWhiteSpace(cloud.DisplayName) ? EmailName(cloud.Email) : cloud.DisplayName.Trim();
            if (patch.Count > 0) await home.Update(HomePath, patch);
        }

        private async Task LoadNames()
        {
            names.Clear();
            var profiles = await HomeDb.Read(HomePath + "/profiles");
            foreach (var (uid, profile) in HouseJson.Entries(profiles))
                if ((string)profile["name"] is { Length: > 0 } name) names[uid] = name;
        }

        private async Task SaveMyName(string name)
        {
            if (!Shared) throw new InvalidOperationException("İsim ortak evde saklanır; önce ortak eve katıl.");
            await home.Update(HomePath, new Dictionary<string, object> { [$"profiles/{cloud.UserId}/name"] = name });
            names[cloud.UserId] = name;
            avatarLetter.text = ProfileInitial();
        }

        private void DisconnectHome()
        {
            if (home == null) return;
            var care = HouseServices.Care;
            var pantry = HouseServices.Pantry;
            var album = HouseServices.Album;
            var cats = HouseServices.RemoteCats;
            HouseServices.Care = null;
            HouseServices.Pantry = null;
            HouseServices.Album = null;
            HouseServices.RemoteCats = null;
            pantry?.Dispose();
            care?.Dispose();
            album?.Dispose();
            cats?.Dispose();
            home.Dispose();
            home = null;
            homeRoom = partnerUid = null;
            names.Clear();
            SharedOwned.Clear();
            HouseServices.Notify();
        }

        // ---------- Ortak cüzdan ----------

        /// <summary>Eski uygulamanın Pati Parası formülü (shopModel.js): bakım 3, ortak gün 15, oyun yıldızı 1,
        /// Elmas takasından gelen Pati Parası eklenir, harcanan düşülür. Yıldızlar: bakım 5, ortak gün 20, oyun.</summary>
        private sealed class Ledger
        {
            public int Cares, TeamDays, GameStars, ElmasCoins, Spent, Count;
            /// <summary>İkinizin de skoru olan oyun sayısı ("Birlikte oyun turu" görevi).</summary>
            public int PairedGames;
            public JToken Purchases, Log, Members;
            public readonly HashSet<string> Owned = new();
            public readonly Dictionary<string, int> Stock = new();   // shop/stock: hediye gibi tüketilen ürünler
            public int Coins => Math.Max(0, Cares * 3 + TeamDays * 15 + GameStars + ElmasCoins - Spent);
            public int Stars => Cares * 5 + TeamDays * 20 + GameStars;
        }

        private async Task<Ledger> LoadLedger()
        {
            var ledger = new Ledger();
            var log = await HomeDb.Read(HomePath + "/careLog");
            var shop = await HomeDb.Read(HomePath + "/shop");
            var scores = await HomeDb.Read(HomePath + "/gameScores");
            var elmas = await HomeDb.Read(HomePath + "/elmas/meta/coins");
            var members = await HomeDb.Read(HomePath + "/members");

            var unique = HouseJson.Entries(log).Select(e => e.Value).Where(e => e != null && e["at"] != null)
                .GroupBy(e => (string)e["id"] ?? $"{(string)e["actorUid"] ?? (string)e["actor"]}:{e["at"]}:{e["action"]}")
                .Select(g => g.First()).ToArray();
            ledger.Cares = unique.Length;
            // A shared day: at least three cares that day by at least two different people (Istanbul time).
            ledger.TeamDays = unique.GroupBy(e => DateTimeOffset.FromUnixTimeMilliseconds((long)e["at"]).ToOffset(TimeSpan.FromHours(3)).Date)
                .Count(day => day.Count() >= 3 && day.Select(e => (string)e["actorUid"] ?? (string)e["actor"]).Where(a => a != null).Distinct().Count() >= 2);

            var memberIds = new HashSet<string>(HouseJson.Entries(members).Select(m => (string)m.Value).Where(v => v != null));
            foreach (var (_, levels) in HouseJson.Entries(scores))
            {
                var players = new HashSet<string>();
                foreach (var (_, scored) in HouseJson.Entries(levels))
                foreach (var (uid, record) in HouseJson.Entries(scored))
                    if (memberIds.Count == 0 || memberIds.Contains(uid))
                    {
                        var score = (int?)record?["score"] ?? 0;
                        ledger.GameStars += Math.Min(100, score / 20);
                        if (score > 0) players.Add(uid);
                    }
                if (players.Count >= 2) ledger.PairedGames++;
            }
            ledger.Log = log;
            ledger.Members = members;

            ledger.ElmasCoins = Math.Max(0, (int?)elmas ?? 0);
            ledger.Purchases = shop?["purchases"];
            var listed = HouseJson.Entries(ledger.Purchases).Sum(e => (int?)e.Value?["price"] ?? 0);
            ledger.Spent = Math.Max((int?)shop?["meta"]?["spent"] ?? 0, listed);
            ledger.Count = Math.Max((int?)shop?["meta"]?["count"] ?? 0, HouseJson.Entries(ledger.Purchases).Count());
            foreach (var (id, value) in HouseJson.Entries(shop?["owned"]))
                if (value.Type == JTokenType.Boolean && (bool)value) ledger.Owned.Add(id);
            foreach (var kind in GiftCatalog.Shop)
                ledger.Stock[kind.Id] = GiftModel.StockOf(shop?["stock"], kind.Id);
            if (!Shared)
            {
                // Purchases made before the shared wallet existed stay valid on this device.
                var legacy = Wallet();
                ledger.Spent += legacy.purchases.Sum(p => p.paid);
                foreach (var p in legacy.purchases) ledger.Owned.Add(p.id);
            }
            return ledger;
        }

        private async Task RefreshOwned()
        {
            var ledger = await LoadLedger();
            SharedOwned.Clear();
            SharedOwned.UnionWith(ledger.Owned);
        }

        private async Task Buy(ItemDef item)
        {
            var ledger = await LoadLedger();
            if (ledger.Owned.Contains(item.id)) return;
            if (ledger.Stars < item.stars) throw new InvalidOperationException($"{item.stars} yıldızda açılır.");
            if (ledger.Coins < item.price) throw new InvalidOperationException($"{item.price - ledger.Coins} Pati Parası eksik.");
            await HomeDb.Update(HomePath, new Dictionary<string, object>
            {
                [$"shop/owned/{item.id}"] = true,
                ["shop/meta/spent"] = ledger.Spent - (Shared ? 0 : Wallet().purchases.Sum(p => p.paid)) + item.price,
                ["shop/meta/count"] = ledger.Count + 1,
                [$"shop/purchases/{ledger.Count}"] = new Dictionary<string, object>
                {
                    ["item"] = item.id, ["price"] = item.price, ["at"] = HouseJson.Timestamp, ["by"] = HomeUser, ["source"] = "coins"
                }
            });
            SharedOwned.Add(item.id);
        }

        // ---------- Ortak oyun rekorları ----------

        /// <summary>Rekor kişi başına, oyun ve zorluk bazında ortak evde tutulur (eski uygulamanın gameScores şeması).</summary>
        private async Task SaveRecord(string game, int level, int score)
        {
            // Ortak eve yazılamayan rekor cihazda bekler, bağlantı gelince gönderilir (GameMenus.Preferences.cs).
            var room = Shared ? home.RoomId : null;
            var uid = HomeUser;
            if (room != null && Application.internetReachability == NetworkReachability.NotReachable)
            {
                QueueRecord(room, uid, game, level, score);
                return;
            }
            try { await WriteRecord(game, level, score); }
            catch (Exception error)
            {
                if (room != null) QueueRecord(room, uid, game, level, score);
                Debug.LogWarning("Rekor kaydedilemedi: " + error.Message);
            }
        }

        private async Task WriteRecord(string game, int level, int score)
        {
            var path = $"{HomePath}/gameScores/{game}/{LevelKeys[level]}/{HomeUser}";
            var previous = (int?)(await HomeDb.Read(path))?["score"];
            if (previous.HasValue && previous.Value >= score) return;
            await HomeDb.Update(HomePath, new Dictionary<string, object>
            {
                [$"gameScores/{game}/{LevelKeys[level]}/{HomeUser}"] = new Dictionary<string, object>
                {
                    ["score"] = score, ["at"] = HouseJson.Timestamp
                }
            });
        }

        /// <summary>Senin ve partnerinin bu oyun/zorluktaki rekoru.</summary>
        private async Task<(int? Mine, int? Partner)> Records(string game, int level)
        {
            var players = await HomeDb.Read($"{HomePath}/gameScores/{game}/{LevelKeys[level]}");
            int? mine = (int?)players?[HomeUser]?["score"];
            int? partner = partnerUid != null ? (int?)players?[partnerUid]?["score"] : null;
            var local = BestScore(game, level);
            if (local.HasValue && (!mine.HasValue || local > mine)) mine = local;
            return (mine, partner);
        }
    }
}
