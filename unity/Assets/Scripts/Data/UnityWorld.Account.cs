using System;
using System.Text;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;

namespace BizimKedimiz.Data
{
    // Oda yönetimi ve hesap silme. Cloud Functions olmadığı için her şey istemciden, RTDB kurallarının izin
    // verdiği yazmalarla yapılır (unity/Cloud/database.rules.json): ev sahibi partneri çıkarabilir ve ortak evi
    // tamamen silebilir, partner kendini çıkarabilir, herkes kendi worldByUser kaydını silebilir.
    internal sealed partial class UnityWorld
    {
        internal const string RecentLoginMessage =
            "Güvenlik için son birkaç dakika içinde giriş yapmış olmalısın. Aşağıdan kimliğini doğrula ve tekrar dene.";
        private const int RecentLoginSeconds = 290;

        internal enum Membership { None, Pending, Partner, Owner, Gone }

        /// <summary>Bu hesabın kayıtlı ortak evdeki yeri. Gone: ev silinmiş ya da erişim kaldırılmış.</summary>
        internal async Task<Membership> Role()
        {
            if (!SignedIn || string.IsNullOrEmpty(Room)) return Membership.None;
            var owner = await Owner();
            if (owner == UserId) return Membership.Owner;
            if (owner != null) return Membership.Partner;
            JToken request;
            try { request = await Read($"worlds/{Room}/requests/{UserId}"); }
            catch (CloudError error) when (error.Code is 401 or 403) { request = null; }
            return request != null ? Membership.Pending : Membership.Gone;
        }

        /// <summary>Artık erişilemeyen ortak evle bağlantıyı bu hesaptan kaldırır.</summary>
        internal Task ForgetRoom() => RememberRoom(null);

        /// <summary>Partner olarak ortak evden ayrılır: üyelik, katılma isteği, adın ve varlık bilgin silinir.</summary>
        internal async Task LeaveAsPartner()
        {
            var room = Room;
            var uid = UserId;
            if (await Owner() == uid) throw new InvalidOperationException("Ev sahibi ayrılırken ortak ev silinir; o seçeneği kullan.");
            await PatchPath($"worlds/{room}", new JObject
            {
                ["partner"] = JValue.CreateNull(),
                [$"requests/{uid}"] = JValue.CreateNull(),
                ["home/members/partnerUid"] = JValue.CreateNull(),
                [$"home/profiles/{uid}"] = JValue.CreateNull(),
                [$"home/presence/{uid}"] = JValue.CreateNull()
            });
            await RememberRoom(null);
        }

        /// <summary>Ev sahibi partnerini evden çıkarır. Partnerin yazdıkları evde kalır; erişimi biter.</summary>
        internal async Task RemovePartner()
        {
            var room = Room;
            if (await Owner() != UserId) throw new InvalidOperationException("Partneri yalnız ev sahibi çıkarabilir.");
            var partner = (string)await Partner();
            if (string.IsNullOrEmpty(partner)) return;
            await PatchPath($"worlds/{room}", new JObject
            {
                ["partner"] = JValue.CreateNull(),
                [$"requests/{partner}"] = JValue.CreateNull(),
                ["home/members/partnerUid"] = JValue.CreateNull(),
                [$"home/presence/{partner}"] = JValue.CreateNull()
            });
        }

        /// <summary>Ev sahibi ortak evi bütün verileriyle kalıcı olarak siler (geri alınamaz).</summary>
        internal async Task DeleteWorld()
        {
            var room = Room;
            if (await Owner() != UserId) throw new InvalidOperationException("Ortak evi yalnız ev sahibi silebilir.");
            try
            {
                // Fotoğraf parçaları büyük olabilir; REST'te büyük silmeye açıkça izin verilir.
                await Database($"worlds/{room}", "DELETE", null, "writeSizeLimit=unlimited");
            }
            catch (CloudError error) when (error.Code == 400)
            {
                await Database($"worlds/{room}", "DELETE", null);
            }
            await RememberRoom(null);
        }

        /// <summary>Kimlik jetonundaki son giriş zamanı yeterince yeni mi (Firebase hassas işlemler için ister).</summary>
        internal async Task<bool> RecentlySignedIn()
        {
            var jwt = await Token();
            var parts = jwt?.Split('.');
            if (parts == null || parts.Length < 2) return false;
            var payload = parts[1].Replace('-', '+').Replace('_', '/');
            payload = payload.PadRight(payload.Length + (4 - payload.Length % 4) % 4, '=');
            try
            {
                var claims = JObject.Parse(Encoding.UTF8.GetString(Convert.FromBase64String(payload)));
                var authTime = (long?)claims["auth_time"] ?? 0;
                return DateTimeOffset.UtcNow.ToUnixTimeSeconds() - authTime <= RecentLoginSeconds;
            }
            catch (FormatException) { return false; }
            catch (Newtonsoft.Json.JsonException) { return false; }
        }

        /// <summary>E-posta hesabı için şifreyle yeniden doğrular; başka bir hesaba geçilirse oturum kapatılır.</summary>
        internal async Task ConfirmWithPassword(string password)
        {
            var uid = UserId;
            if (string.IsNullOrEmpty(Email)) throw new InvalidOperationException("Bu hesap e-posta ile açılmamış; Google ile doğrula.");
            await SignIn(Email, password, false);
            if (UserId != uid)
            {
                SignOut();
                throw new InvalidOperationException("Farklı bir hesapla doğrulandı; işlem iptal edildi.");
            }
        }

        /// <summary>Google hesabı için yeniden doğrular; başka bir hesaba geçilirse oturum kapatılır.</summary>
        internal async Task ConfirmWithGoogle(string idToken)
        {
            var uid = UserId;
            await SignInWithGoogle(idToken);
            if (UserId != uid)
            {
                SignOut();
                throw new InvalidOperationException("Farklı bir Google hesabı seçildi; işlem iptal edildi. Yeniden giriş yap.");
            }
        }

        /// <summary>
        /// Hesabı siler: sahibi olduğun ortak ev tamamen silinir; partner olduğun evden notların, fotoğrafların,
        /// rekorların, karakterin ve adın silinir, bakım kayıtların "Eski üye" olarak kalır; sonra Firebase hesabı silinir.
        /// </summary>
        internal async Task DeleteAccount(Action<string> progress)
        {
            if (!await RecentlySignedIn()) throw new InvalidOperationException(RecentLoginMessage);
            var uid = UserId;
            progress?.Invoke("Ortak ev verilerin siliniyor…");
            switch (await Role())
            {
                case Membership.Owner:
                    await DeleteWorld();
                    break;
                case Membership.Partner:
                    await RemovePersonalData(Room, uid);
                    await LeaveAsPartner();
                    break;
                case Membership.Pending:
                    await ClearRequest();
                    break;
            }
            await Write($"worldByUser/{uid}", null);
            Room = null;

            progress?.Invoke("Hesabın siliniyor…");
            try
            {
                await Auth("delete", new JObject { ["idToken"] = await Token() });
            }
            catch (Exception error) when (error is not OperationCanceledException)
            {
                throw new InvalidOperationException("Ortak ev verilerin silindi ama hesabın silinemedi: " + error.Message +
                                                    " Tekrar dene.");
            }
            SignOut();
        }

        /// <summary>Partner olduğun evde sana ait kayıtları tek bir çok yollu güncellemeyle siler.</summary>
        private async Task RemovePersonalData(string room, string uid)
        {
            var patch = new JObject();
            var notes = await Read($"worlds/{room}/notes");
            foreach (var (id, note) in HouseJson.Entries(notes))
                if (note is JObject item && (string)item["uid"] == uid) patch[$"notes/{id}"] = JValue.CreateNull();

            var media = await Read($"worlds/{room}/mediaIndex");
            foreach (var (id, info) in HouseJson.Entries(media))
            {
                if (info is not JObject || (string)info["sender"] != uid) continue;
                patch[$"mediaIndex/{id}"] = JValue.CreateNull();
                var count = info["count"]?.Type == JTokenType.Integer ? (int)info["count"] : 0;
                for (var i = 0; i < Math.Min(count, 120); i++)
                    patch[$"media/{id}/chunks/{i}"] = JValue.CreateNull();
            }

            var home = $"worlds/{room}/home";
            foreach (var key in new[] { "avatars", "profiles", "presence" })
                patch[$"home/{key}/{uid}"] = JValue.CreateNull();
            var scores = await Read(home + "/gameScores");
            foreach (var (game, levels) in HouseJson.Entries(scores))
            foreach (var (level, players) in HouseJson.Entries(levels))
                if (players is JObject list && list.ContainsKey(uid))
                    patch[$"home/gameScores/{game}/{level}/{uid}"] = JValue.CreateNull();
            // Bakım sayıları partnerin ilerlemesi için kalır, kim yaptığı bilgisi silinir.
            var log = await Read(home + "/careLog");
            foreach (var (id, entry) in HouseJson.Entries(log))
            {
                if (entry is not JObject care || (string)care["actorUid"] != uid && (string)care["uid"] != uid) continue;
                patch[$"home/careLog/{id}/actorUid"] = JValue.CreateNull();
                patch[$"home/careLog/{id}/uid"] = JValue.CreateNull();
                patch[$"home/careLog/{id}/actor"] = "Eski üye";
            }
            await PatchPath($"worlds/{room}", patch);
        }
    }
}
