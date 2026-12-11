using System;
using System.Globalization;
using System.Threading.Tasks;
using BizimKedimiz.Data;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    // Oda yönetimi (ayrılma, partneri çıkarma, ev sahibinin ortak evi silmesi) ve hesap silme.
    // Sunucu işlevi yok: işlemler istemciden RTDB kurallarının izin verdiği yazmalarla yapılır; yapılamayanı söyleriz.
    internal sealed partial class GameMenus
    {
        private static readonly CultureInfo TurkishCase = CultureInfo.GetCultureInfo("tr-TR");

        private async void ShowRoomManagement()
        {
            SettingsDetail("Oda yönetimi");
            cloud ??= new UnityWorld();
            if (!cloud.Configured || !cloud.SignedIn)
            {
                var local = Card("Kişisel ev", cloud.Configured
                    ? "Bu cihazdaki ev hesapsız çalışır. Ortak ev için hesabınla giriş yap."
                    : "Bu derlemede çevrimiçi hizmet ayarlanmadı; ev yalnız bu cihazda.");
                if (cloud.Configured) local.Add(ActionButton("Giriş yap", ShowAccount));
                return;
            }
            if (string.IsNullOrEmpty(cloud.Room))
            {
                var none = Card("Henüz ortak evin yok", "Yeni bir ortak ev kurabilir ya da davet koduyla katılabilirsin.");
                none.Add(ActionButton("Ortak ev kur veya katıl", ShowAccount));
                return;
            }

            var room = Card("Ortak eviniz", $"Davet kodu · {cloud.Room}", "menu-card-sage");
            var status = Text("Üyelik kontrol ediliyor…", "menu-status");
            room.Add(status);
            var pending = PendingRecords();
            if (pending > 0)
                Card("Bekleyen rekorlar", $"İnternet yokken kurduğun {pending} rekor bu cihazda bekliyor; bağlantı gelince gönderilecek.");
            try
            {
                var role = await cloud.Role();
                if (room.panel == null) return;
                switch (role)
                {
                    case UnityWorld.Membership.Owner:
                        await ShowOwnerManagement(room, status);
                        break;
                    case UnityWorld.Membership.Partner:
                        ShowPartnerManagement(room, status);
                        break;
                    case UnityWorld.Membership.Pending:
                        status.text = "Katılma isteğin ev sahibinin onayını bekliyor.";
                        CloudButton(room, "İsteği geri çek", status, async () =>
                        {
                            await cloud.ClearRequest();
                            if (room.panel != null) ShowRoomManagement();
                        }, "menu-secondary");
                        break;
                    default:
                        status.text = "Bu ortak eve artık erişimin yok: ev silinmiş ya da ev sahibi seni evden çıkarmış olabilir.";
                        CloudButton(room, "Bu evle bağlantıyı kaldır", status, async () =>
                        {
                            DisconnectSharedLayout();
                            DisconnectHome();
                            await cloud.ForgetRoom();
                            if (room.panel != null) ShowRoomManagement();
                        });
                        break;
                }
            }
            catch (OperationCanceledException) { }
            catch (Exception error)
            {
                status.text = error.Message;
                if (room.panel != null) room.Add(ActionButton("Yenile", ShowRoomManagement, "menu-secondary"));
            }
        }

        private async Task ShowOwnerManagement(VisualElement room, Label status)
        {
            status.text = "Ev sahibisin.";
            var partner = (string)await cloud.Partner();
            if (room.panel == null) return;
            if (partner != null)
            {
                var share = Card("Partnerin", $"Bu evi {PartnerName} ile paylaşıyorsun.");
                var result = Text("", "menu-status");
                share.Add(result);
                var remove = ActionButton("Partnerimi evden çıkar", null, "menu-secondary");
                remove.clicked += async () =>
                {
                    if (remove.text != "Çıkarmayı onayla")
                    {
                        remove.text = "Çıkarmayı onayla";
                        result.text = $"{PartnerName} ortak eve erişimini kaybeder; yazdıkları evde kalır. Onaylamak için tekrar dokun.";
                        return;
                    }
                    await RunCloudAction(share, result, async () =>
                    {
                        EnsureNoPendingLayout();
                        await cloud.RemovePartner();
                        DisconnectHome();
                        await EnsureHome();
                        if (share.panel != null) ShowRoomManagement();
                    });
                };
                share.Add(remove);
            }
            else Card("Partnerin", "Henüz partnerin yok. Davet kodunu paylaşabilirsin; istekleri Hesabım sayfasında onaylarsın.");

            var danger = Card("Odadan ayrıl", "Ev sahibi olarak ayrılırsan ortak ev ve içindeki her şey (kedi, kiler, notlar, " +
                                              "fotoğraflar, albüm, rekorlar, eşyalar) kalıcı olarak silinir. Partnerin de erişimini kaybeder.",
                "pref-danger-card");
            var message = Text("", "menu-status");
            danger.Add(message);
            var confirm = new VisualElement { style = { display = DisplayStyle.None } };
            confirm.Add(Text("Bu işlem geri alınamaz. Emin misin?", "pref-note"));
            var delete = ActionButton("Ortak evi kalıcı olarak sil", null);
            delete.AddToClassList("pref-danger");
            delete.clicked += async () => await RunCloudAction(danger, message, async () =>
            {
                EnsureNoPendingLayout();
                DisconnectSharedLayout();
                DisconnectHome();
                await cloud.DeleteWorld();
                avatarLetter.text = ProfileInitial();
                if (danger.panel == null) return;
                ResetContent();
                SettingsDetail("Oda yönetimi");
                var done = Card("Ortak ev silindi", "Ev ve ortak veriler silindi. İstersen yeni bir ortak ev kurabilirsin.");
                done.Add(ActionButton("Hesabım ve ortak ev", ShowAccount));
            });
            confirm.Add(delete);
            confirm.Add(ActionButton("Vazgeç", () => confirm.style.display = DisplayStyle.None, "menu-secondary"));
            danger.Add(ActionButton("Odadan ayrıl", () => confirm.style.display = DisplayStyle.Flex, "menu-secondary"));
            danger.Add(confirm);
        }

        private void ShowPartnerManagement(VisualElement room, Label status)
        {
            status.text = "Ortak eve bağlısın.";
            var leave = Card("Odadan ayrıl", "Ayrıldığında bu eve erişimin sona erer; yazdığın notlar evde kalır. " +
                                             "Tekrar katılmak için ev sahibinin onayı gerekir.", "pref-danger-card");
            var message = Text("", "menu-status");
            leave.Add(message);
            var button = ActionButton("Odadan ayrıl", null, "menu-secondary");
            button.clicked += async () =>
            {
                if (button.text != "Ayrılmayı onayla")
                {
                    button.text = "Ayrılmayı onayla";
                    message.text = "Emin misin? Onaylamak için tekrar dokun.";
                    return;
                }
                await RunCloudAction(leave, message, async () =>
                {
                    EnsureNoPendingLayout();
                    DisconnectSharedLayout();
                    DisconnectHome();
                    await cloud.LeaveAsPartner();
                    avatarLetter.text = ProfileInitial();
                    if (leave.panel != null) ShowRoomManagement();
                });
            };
            leave.Add(button);
        }

        private void EnsureNoPendingLayout()
        {
            if (sharedFurnishings?.HasPending == true)
                throw new InvalidOperationException("Önce bekleyen ortak eşya değişikliklerinin eşitlenmesini bekle.");
        }

        // ---------- Hesap silme ----------

        /// <summary>"Hesabımı sil" sayfası (SİL yazarak onay, yakın zamanda giriş).</summary>
        private void ShowDeleteAccount()
        {
            Nested("Hesabımı sil", ShowAccount);
            if (cloud?.SignedIn != true)
            {
                Card("Hesabımı sil", "Hesap silmek için önce giriş yap.");
                return;
            }
            var card = Card("Hesabımı sil", "Hesabın ve kişisel kayıtların kalıcı olarak silinir. Sahibi olduğun ortak ev " +
                                            "tamamen silinir; partner olduğun evden notların, fotoğrafların, rekorların, " +
                                            "karakterin ve adın kaldırılır, bakım sayıların “Eski üye” olarak kalır. " +
                                            "Partner olduğun evdeki günün sorusu cevapların, ruh hâli işaretlerin ve plan " +
                                            "maddelerin bu sürümde silinemez; ev sahibi evi silerse onlar da silinir. " +
                                            "Onaylamak için SİL yaz.", "pref-danger-card");
            var confirm = new TextField { maxLength = 8 };
            confirm.textEdition.placeholder = "SİL";
            card.Add(confirm);
            var status = Text("", "menu-status");
            card.Add(status);

            card.Add(Text("Güvenlik için son birkaç dakika içinde giriş yapmış olmalısın. Gerekirse önce kimliğini doğrula:", "pref-note"));
            var password = new TextField("Şifren") { isPasswordField = true, maxLength = 128 };
            card.Add(password);
            CloudButton(card, "Şifreyle doğrula", status, async () =>
            {
                if (password.value.Length < 6) throw new InvalidOperationException("Şifreni yaz.");
                await cloud.ConfirmWithPassword(password.value);
                password.SetValueWithoutNotify("");
                status.text = "Kimliğin doğrulandı. Şimdi hesabını silebilirsin.";
            }, "menu-secondary");
            if (GoogleSignIn.Available)
                CloudButton(card, "Google ile doğrula", status, async () =>
                {
                    var idToken = await GoogleSignIn.RequestIdToken(cloud.GoogleClientId);
                    await cloud.ConfirmWithGoogle(idToken);
                    status.text = "Kimliğin doğrulandı. Şimdi hesabını silebilirsin.";
                }, "menu-secondary");

            var delete = ActionButton("Hesabımı kalıcı olarak sil", null);
            delete.AddToClassList("pref-danger");
            delete.SetEnabled(false);
            confirm.RegisterValueChangedCallback(evt => delete.SetEnabled(Confirmed(evt.newValue)));
            delete.clicked += async () => await RunCloudAction(card, status, async () =>
            {
                if (!Confirmed(confirm.value)) throw new InvalidOperationException("Onaylamak için SİL yaz.");
                EnsureNoPendingLayout();
                if (!await cloud.RecentlySignedIn()) throw new InvalidOperationException(UnityWorld.RecentLoginMessage);
                var uid = cloud.UserId;
                DisconnectSharedLayout();
                DisconnectHome();
                await cloud.DeleteAccount(step => status.text = step);
                PlayerPrefs.SetString(ScoreQueue.StorageKey, ScoreQueue.Forget(PlayerPrefs.GetString(ScoreQueue.StorageKey, ""), uid));
                LocalReminders.Disable();
                HomeWidget.Clear();
                PlayerPrefs.Save();
                avatarLetter.text = ProfileInitial();
                if (card.panel == null) return;
                ResetContent();
                SettingsDetail("Hesabım");
                var done = Card("Hesabın silindi", "Hesabın ve ortak evdeki kişisel kayıtların silindi. Bu cihazdaki kişisel ev " +
                                                   "(hesapsız oyun) yerinde duruyor.");
                done.Add(ActionButton("Giriş ekranına dön", ShowLogin));
            });
            card.Add(delete);
        }

        private static bool Confirmed(string value) =>
            value != null && value.Trim().ToUpper(TurkishCase) == "SİL";
    }
}
