using System;
using System.Threading.Tasks;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    // Brings the old app's room (cat, pantry, care log, shop, scores) onto this device once per account.
    internal sealed partial class GameMenus
    {
        private static string LegacyKey(string uid, string room) => $"legacy-imported-{uid}-{room}";

        private async Task ImportLegacy(Label status)
        {
            // With a shared home the cat and pantry come from the room itself, not from a device copy.
            if (cloud?.SignedIn != true || cloud.Room == null || Shared) return;
            var uid = cloud.UserId;
            var key = LegacyKey(uid, cloud.Room);
            if (PlayerPrefs.GetInt(key) == 1) return;
            try
            {
                if (await cloud.ReadLegacy() is not JObject legacy || !legacy.HasValues) return;
                if (cloud?.UserId != uid) return;
                var room = (JObject)legacy.DeepClone();
                var name = (string)room["profiles"]?[uid]?["name"];
                if (name != null && room["profiles"] is JObject profiles)
                    profiles[LocalPantryDatabase.UserId] = new JObject { ["name"] = name };
                await PantryAccess.LocalDatabase.ImportRoom(room);

                // The old app had one difficulty ("normal"); it matches Unity's "Orta".
                foreach (var game in ArcadeGames)
                {
                    var best = (int?)room["gameScores"]?[game.Id]?["normal"]?[uid]?["score"];
                    if (best.HasValue && best > (BestScore(game.Id, 1) ?? -1))
                        PlayerPrefs.SetInt(RecordKey(game.Id, 1), best.Value);
                }
                PlayerPrefs.SetInt(key, 1);
                PlayerPrefs.Save();
                if (status != null && status.panel != null)
                    status.text = "Eski evindeki kedi, kiler, bakım geçmişi ve rekorların bu telefona aktarıldı.";
            }
            catch (OperationCanceledException) { }
            catch (Exception error)
            {
                Debug.LogWarning("Eski oda aktarılamadı: " + error.Message);
                if (status != null && status.panel != null)
                    status.text = "Eski evin aktarılamadı. Bağlantını kontrol edip hesabı yeniden aç.";
            }
        }

        private void AddLegacySignInHelp(TextField email, Label status)
        {
            var help = Card("Eski hesabın mı var?", null, "menu-card-sage");
            help.Add(Text("Eski uygulamada Google ile giriş yaptıysan aynı Gmail adresini yukarıya yaz ve şifre belirleme e-postası iste. " +
                          "E-postadaki bağlantıyla bir şifre seç, sonra burada giriş yap. Odan, notların ve evin otomatik gelir."));
            CloudButton(help, "Şifre belirleme e-postası gönder", status, async () =>
            {
                if (string.IsNullOrWhiteSpace(email.value))
                    throw new InvalidOperationException("Önce eski hesabının e-posta adresini yaz.");
                await cloud.ResetPassword(email.value);
                status.text = "E-posta gönderildi. Gelen kutunu (ve gereksiz klasörünü) kontrol et.";
            }, "menu-secondary");
        }
    }
}
