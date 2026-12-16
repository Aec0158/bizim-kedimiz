using System;
using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    internal sealed partial class GameMenus
    {
        private UnityWorld cloud;
        private SharedFurnishings sharedFurnishings;
        private IVisualElementScheduledItem sharedLayoutRefresh;

        private void DisconnectSharedLayout()
        {
            if (sharedFurnishings == null) return;
            sharedLayoutRefresh?.Pause();
            sharedFurnishings.Dispose();
            sharedFurnishings = null;
            HouseServices.SetLayout(null);
        }

        private void AddSharedLayoutControl(VisualElement panel)
        {
            var status = Text(sharedFurnishings != null ? "Ortak düzen açık." : "Kişisel düzen açık.", "menu-status");
            panel.Add(status);
            if (sharedFurnishings != null)
            {
                CloudButton(panel, "Kişisel düzene dön", status, () =>
                {
                    if (sharedFurnishings.HasPending)
                        throw new InvalidOperationException("Önce bekleyen ortak değişikliklerin eşitlenmesini bekle.");
                    DisconnectSharedLayout();
                    ShowAccount();
                    return Task.CompletedTask;
                }, "menu-secondary");
                return;
            }

            CloudButton(panel, "Ortak 3B evi aç", status, async () =>
            {
                var store = new SharedFurnishings(cloud, house.rooms.Select(room => room.id));
                try
                {
                    await store.Load();
                    if (panel.panel == null) { store.Dispose(); return; }
                    sharedFurnishings = store;
                    HouseServices.SetLayout(store);
                    sharedLayoutRefresh = page.parent.schedule.Execute(() => _ = store.Tick()).Every(3000);
                    Close();
                }
                catch
                {
                    store.Dispose();
                    throw;
                }
            });
        }

        private void ShowAccount()
        {
            cloud ??= new UnityWorld();
            if (cloud.Configured && !cloud.SignedIn)
            {
                ShowLogin();
                return;
            }
            SettingsDetail("Hesabım ve ortak ev");
            if (!cloud.Configured)
            {
                Card("Ortak ev", "Bu derlemede çevrimiçi hizmet ayarlanmadı.");
                return;
            }
            if (cloud.SignedIn)
            {
                var account = Card("Hesabın", cloud.Email);
                var signOutStatus = Text("", "menu-status");
                account.Add(signOutStatus);
                CloudButton(account, "Çıkış yap", signOutStatus, () =>
                {
                    if (sharedFurnishings?.HasPending == true)
                        throw new InvalidOperationException("Önce bekleyen ortak değişikliklerin eşitlenmesini bekle.");
                    DisconnectSharedLayout();
                    DisconnectHome();
                    cloud.SignOut();
                    avatarLetter.text = ProfileInitial();
                    ShowLogin();
                    return Task.CompletedTask;
                }, "menu-secondary");
                account.Add(ActionButton("Hesabımı sil", ShowDeleteAccount, "menu-secondary"));
                if (cloud.Room == null)
                    ShowWorldSetup();
                else
                {
                    AddNameCard();
                    ShowWorldAccess();
                }
                return;
            }

            var form = Card("Hesabınla devam et", "Ortak ev için e-posta adresini ve şifreni gir.", "menu-card-berry");
            var email = new TextField("E-posta") { maxLength = 254, keyboardType = TouchScreenKeyboardType.EmailAddress };
            var password = new TextField("Şifre") { isPasswordField = true, maxLength = 128 };
            var status = Text("", "menu-status");
            form.Add(email);
            form.Add(password);
            form.Add(status);
            CloudButton(form, "Giriş yap", status, () => Authenticate(false));
            CloudButton(form, "Hesap oluştur", status, () => Authenticate(true), "menu-secondary");
            CloudButton(form, "Şifremi unuttum", status, async () =>
            {
                if (string.IsNullOrWhiteSpace(email.value))
                    throw new InvalidOperationException("E-posta adresini yaz.");
                await cloud.ResetPassword(email.value);
                status.text = "Adres kayıtlıysa şifre sıfırlama e-postası gönderildi.";
            }, "menu-secondary");
            AddLegacySignInHelp(email, status);
            return;

            async Task Authenticate(bool register)
            {
                if (string.IsNullOrWhiteSpace(email.value) || password.value.Length < 6)
                    throw new InvalidOperationException("E-posta ve en az 6 karakterli bir şifre yaz.");
                await cloud.SignIn(email.value, password.value, register);
                password.SetValueWithoutNotify("");
                if (form.parent != null) ShowAccount();
            }
        }

        /// <summary>Partnerinin gördüğü adın (ortak evde saklanır).</summary>
        private async void AddNameCard()
        {
            var card = Card("Adın", "Partnerin seni bu adla görür.");
            var field = new TextField { maxLength = 24 };
            field.textEdition.placeholder = "Örneğin Ahmet";
            card.Add(field);
            var status = Text("", "menu-status");
            card.Add(status);
            CloudButton(card, "Adı kaydet", status, async () =>
            {
                var name = field.value.Trim();
                if (name.Length == 0) throw new InvalidOperationException("Bir ad yaz.");
                await EnsureHome();
                await SaveMyName(name);
                status.text = "Adın kaydedildi.";
            }, "menu-secondary");
            await EnsureHome();
            if (card.panel != null && string.IsNullOrEmpty(field.value)) field.value = MyName;
        }

        private void ShowWorldSetup()
        {
            var create = Card("Yeni ortak ev", "Davet kodunu partnerinle paylaşabilirsin.", "menu-card-sage");
            var status = Text("", "menu-status");
            create.Add(status);
            CloudButton(create, "Ev oluştur", status, async () =>
            {
                await cloud.CreateWorld();
                if (create.parent != null) ShowAccount();
            });

            var join = Card("Davetle katıl", "Ev sahibi isteğini onayladıktan sonra ortak notlara erişebilirsin.", "menu-card-berry");
            var code = new TextField("Davet kodu") { maxLength = 10 };
            var name = new TextField("Görünen adın") { maxLength = 32 };
            var joining = Text("", "menu-status");
            join.Add(code);
            join.Add(name);
            join.Add(joining);
            CloudButton(join, "Katılma isteği gönder", joining, async () =>
            {
                var invite = code.value.Trim().ToUpperInvariant();
                if (invite.Length != 10 || !invite.All(c => c is >= 'A' and <= 'Z' or >= '0' and <= '9'))
                    throw new InvalidOperationException("10 karakterli davet kodunu yaz.");
                var display = name.value.Trim();
                if (display.Length == 0) throw new InvalidOperationException("Görünen adını yaz.");
                await cloud.AskToJoin(invite, display);
                if (join.parent != null) ShowAccount();
            });
        }

        private async void ShowWorldAccess()
        {
            var room = Card("Ortak ev", $"Davet kodu · {cloud.Room}", "menu-card-sage");
            var status = Text("Üyelik kontrol ediliyor…", "menu-status");
            room.Add(status);
            try
            {
                var owner = await cloud.Owner();
                if (room.parent == null) return;
                if (owner == null && await cloud.Role() == UnityWorld.Membership.Gone)
                {
                    if (room.parent == null) return;
                    status.text = "Bu ortak eve artık erişimin yok: ev silinmiş ya da ev sahibi seni evden çıkarmış olabilir.";
                    CloudButton(room, "Bu evle bağlantıyı kaldır", status, async () =>
                    {
                        DisconnectSharedLayout();
                        DisconnectHome();
                        await cloud.ForgetRoom();
                        if (room.parent != null) ShowAccount();
                    });
                    return;
                }
                if (owner == null)
                {
                    status.text = "Ev sahibi katılım isteğini henüz onaylamadı.";
                    room.Add(ActionButton("Durumu yenile", ShowAccount, "menu-secondary"));
                    CloudButton(room, "Katılma isteğini geri çek", status, async () =>
                    {
                        await cloud.ClearRequest();
                        if (room.parent != null) ShowAccount();
                    }, "menu-secondary");
                    return;
                }
                status.text = owner == cloud.UserId ? "Ev sahibisin." : "Ortak eve bağlısın.";
                room.Add(ActionButton("Davet kodunu kopyala", () =>
                {
                    GUIUtility.systemCopyBuffer = cloud.Room;
                    status.text = "Davet kodu kopyalandı.";
                }, "menu-secondary"));
                room.Add(ActionButton("Ortak notlara git", () =>
                {
                    Open(2);
                    ShowSharedNotes();
                }));
                AddSharedLayoutControl(room);
                if (owner != cloud.UserId) return;

                var partner = await cloud.Partner();
                if (room.parent == null) return;
                if (partner != null)
                {
                    room.Add(Text("Partnerin ortak eve bağlı."));
                    return;
                }

                var requests = await cloud.Requests();
                if (room.parent == null) return;
                var queue = HouseJson.Entries(requests).ToArray();
                if (queue.Length == 0) Card("Katılma istekleri", "Bekleyen istek yok.");
                content.Add(ActionButton("İstekleri yenile", ShowAccount, "menu-secondary"));
                foreach (var request in queue)
                {
                    var tile = Card((string)request.Value, "Ortak eve katılmak istiyor.");
                    var result = Text("", "menu-status");
                    tile.Add(result);
                    CloudButton(tile, "Katılımı onayla", result, async () =>
                    {
                        await cloud.Approve(request.Key);
                        if (tile.parent != null) ShowAccount();
                    });
                    CloudButton(tile, "İsteği reddet", result, async () =>
                    {
                        await cloud.Decline(request.Key);
                        if (tile.parent != null) ShowAccount();
                    }, "menu-secondary");
                }
            }
            catch (OperationCanceledException) { }
            catch (Exception error)
            {
                status.text = error.Message;
                if (room.parent != null) room.Add(ActionButton("Yenile", ShowAccount));
            }
        }

        private async void ShowSharedNotes()
        {
            Nested("Ortak notlar", () =>
            {
                ResetContent();
                ShowNotes();
            });
            var panel = Card("Ortak notlar", null, "menu-card-sage");
            var status = Text("", "menu-status");
            panel.Add(status);
            if (cloud?.SignedIn != true || string.IsNullOrEmpty(cloud.Room))
            {
                status.text = "Ortak notlar için hesabınla giriş yap ve bir ortak eve katıl.";
                panel.Add(ActionButton("Hesap ve ortak ev", () => { Open(5); ShowAccount(); }));
                return;
            }
            try
            {
                status.text = "Oda erişimi kontrol ediliyor…";
                if (await cloud.Owner() == null)
                {
                    status.text = "Ev sahibi katılım isteğini onayladığında burada yazışabilirsin.";
                    return;
                }
                if (panel.parent == null) return;
                status.text = "";
                var field = new TextField("Mesajın") { multiline = true, maxLength = 1000 };
                panel.Add(field);
                var messages = new VisualElement();
                content.Add(messages);
                string editingId = null;
                JToken previous = null;
                var loaded = false;
                var loading = false;
                var send = new Button { text = "Gönder" };
                send.AddToClassList("menu-primary");
                panel.Add(send);
                RequireText(field, send);
                send.clicked += async () =>
                {
                    await RunCloudAction(panel, status, async () =>
                    {
                        var value = field.value.Trim();
                        if (string.IsNullOrEmpty(value)) return;
                        if (editingId == null) await cloud.SendNote(value);
                        else await cloud.EditNote(editingId, value);
                        field.value = "";
                        editingId = null;
                        send.text = "Gönder";
                        await Refresh();
                    });
                    send.SetEnabled(!string.IsNullOrWhiteSpace(field.value));
                };
                panel.Add(ActionButton("Taslağı temizle", () =>
                {
                    editingId = null;
                    field.value = "";
                    send.text = "Gönder";
                }, "menu-secondary"));

                await Refresh();
                if (messages.panel != null)
                    messages.schedule.Execute(() => _ = Refresh()).Every(3000);
                return;

                async Task Refresh()
                {
                    if (loading || messages.panel == null) return;
                    loading = true;
                    try
                    {
                        var data = await cloud.Notes();
                        if (messages.panel == null || loaded && JToken.DeepEquals(previous, data)) return;
                        loaded = true;
                        previous = data;
                        messages.Clear();
                        var entries = HouseJson.Entries(data).OrderByDescending(e => (long?)e.Value["at"] ?? 0).ToArray();
                        if (entries.Length == 0) messages.Add(Text("Henüz ortak not yok."));
                        foreach (var entry in entries)
                        {
                            var own = (string)entry.Value["uid"] == cloud.UserId;
                            var time = DateTimeOffset.FromUnixTimeMilliseconds((long?)entry.Value["at"] ?? 0)
                                .ToOffset(TimeSpan.FromHours(3)).ToString("d MMM · HH:mm", Turkish);
                            var text = (string)entry.Value["text"];
                            var note = new VisualElement();
                            note.AddToClassList("menu-card");
                            note.EnableInClassList("menu-card-berry", own);
                            note.Add(Text($"{(own ? "Sen" : "Partnerin")} · {time}", "menu-status"));
                            note.Add(Text(text));
                            messages.Add(note);
                            if (!own) continue;

                            note.Add(ActionButton("Düzenle", () =>
                            {
                                editingId = entry.Key;
                                send.text = "Değişikliği kaydet";
                                field.value = text;
                                field.Focus();
                            }, "menu-secondary"));
                            var delete = ActionButton("Sil", null, "menu-secondary");
                            delete.clicked += async () =>
                            {
                                if (delete.text == "Sil") { delete.text = "Silmeyi onayla"; return; }
                                await RunCloudAction(note, status, async () =>
                                {
                                    await cloud.DeleteNote(entry.Key);
                                    if (editingId == entry.Key)
                                    {
                                        editingId = null;
                                        field.value = "";
                                        send.text = "Gönder";
                                    }
                                    await Refresh();
                                });
                            };
                            note.Add(delete);
                        }
                    }
                    catch (OperationCanceledException) { }
                    catch (Exception error) { status.text = error.Message; }
                    finally { loading = false; }
                }
            }
            catch (OperationCanceledException) { }
            catch (Exception error) { status.text = error.Message; }
        }

        private static void CloudButton(VisualElement panel, string label, Label status, Func<Task> action,
            string style = "menu-primary")
        {
            var button = ActionButton(label, null, style);
            button.clicked += async () => await RunCloudAction(panel, status, action);
            panel.Add(button);
        }

        private static async Task RunCloudAction(VisualElement panel, Label status, Func<Task> action)
        {
            panel.SetEnabled(false);
            status.text = "Bekle…";
            try
            {
                await action();
                if (status.text == "Bekle…") status.text = "";
            }
            catch (OperationCanceledException) { }
            catch (Exception error) { status.text = error.Message; }
            finally { panel.SetEnabled(true); }
        }
    }
}
