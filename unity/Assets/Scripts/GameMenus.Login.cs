using System;
using System.Threading.Tasks;
using BizimKedimiz.Data;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    // Opening screen when nobody is signed in: Google first, e-mail as a fallback (original app's welcome card).
    internal sealed partial class GameMenus
    {
        private const string GuestKey = "unity-continue-without-account";

        private async Task StartupAuth()
        {
            cloud ??= new UnityWorld();
            if (!cloud.Configured) return;
            bool restored;
            try { restored = await cloud.TryRestore(); }
            catch (Exception error)
            {
                Debug.LogWarning("Oturum geri yüklenemedi: " + error.Message);
                restored = false;
            }
            if (page.panel == null) return;
            if (restored)
            {
                await EnsureHome();
                avatarLetter.text = ProfileInitial();
                if (!Shared) await ImportLegacy(null);
                return;
            }
            if (PlayerPrefs.GetInt(GuestKey) != 1 && section == null) ShowLogin();
        }

        private void ShowLogin()
        {
            section = "login";
            page.style.display = DisplayStyle.Flex;
            updateInsets.Resume();
            SetSafeArea();
            ResetContent();
            HideHeading();
            SetImmersive(true);

            var welcome = new VisualElement();
            welcome.AddToClassList("login-hero");
            var mark = new VisualElement();
            mark.AddToClassList("login-mark");
            mark.Add(Icon("paw", "login-mark-glyph"));
            welcome.Add(mark);
            welcome.Add(Text("UZAKLAR YAKIN OLSUN", "menu-eyebrow"));
            welcome.Add(Text("Bizim Kedimiz", "login-title"));
            welcome.Add(Text("İki insan, bir pati. Ortak dünyanıza hesabınla giriş yap.", "login-copy"));
            content.Add(welcome);

            var card = Card(null, null, "login-card");
            var status = Text("", "menu-status");
            var google = new Button { name = "login-google" };
            google.AddToClassList("login-google");
            google.Add(Text("G", "login-google-mark"));
            google.Add(Text("Google ile devam et", "login-google-label"));
            google.clicked += async () => await RunCloudAction(card, status, async () =>
            {
                status.text = "Google hesabın açılıyor…";
                var idToken = await GoogleSignIn.RequestIdToken(cloud.GoogleClientId);
                status.text = "Giriş yapılıyor…";
                await cloud.SignInWithGoogle(idToken);
                await FinishLogin(status);
            });
            card.Add(google);
            if (!GoogleSignIn.Available)
                card.Add(Text("Google ile giriş telefondaki uygulamada çalışır.", "menu-list-detail"));

            var divider = Row(card, "login-divider");
            divider.Add(Text("veya e-posta ile", "login-divider-label"));

            var email = new TextField("E-posta adresin") { maxLength = 254, keyboardType = TouchScreenKeyboardType.EmailAddress };
            email.textEdition.placeholder = "ornek@eposta.com";
            var password = new TextField("Şifren") { isPasswordField = true, maxLength = 128 };
            password.textEdition.placeholder = "En az 6 karakter";
            card.Add(email);
            card.Add(password);
            card.Add(status);
            CloudButton(card, "Giriş yap", status, () => EmailLogin(false));
            CloudButton(card, "Hesap oluştur", status, () => EmailLogin(true), "menu-secondary");
            CloudButton(card, "Şifremi unuttum", status, async () =>
            {
                if (string.IsNullOrWhiteSpace(email.value))
                    throw new InvalidOperationException("E-posta adresini yaz.");
                await cloud.ResetPassword(email.value);
                status.text = "Adres kayıtlıysa şifre belirleme e-postası gönderildi.";
            }, "menu-text-button");

            var guest = ActionButton("Şimdilik hesapsız devam et", () =>
            {
                PlayerPrefs.SetInt(GuestKey, 1);
                PlayerPrefs.Save();
                Close();
            }, "menu-text-button");
            guest.name = "login-guest";
            content.Add(guest);
            content.Add(Text("Ücretsiz hesap · Güvenli Google girişi", "menu-footnote"));
            return;

            async Task EmailLogin(bool register)
            {
                if (string.IsNullOrWhiteSpace(email.value) || password.value.Length < 6)
                    throw new InvalidOperationException("E-posta ve en az 6 karakterli bir şifre yaz.");
                status.text = "Giriş yapılıyor…";
                await cloud.SignIn(email.value, password.value, register);
                password.SetValueWithoutNotify("");
                await FinishLogin(status);
            }
        }

        private async Task FinishLogin(Label status)
        {
            PlayerPrefs.DeleteKey(GuestKey);
            avatarLetter.text = ProfileInitial();
            status.text = "Hoş geldin! Evin hazırlanıyor…";
            await EnsureHome();
            if (!Shared) await ImportLegacy(status);
            if (page.panel == null) return;
            // A new account without a room continues to the shared-home setup.
            if (cloud.Room == null)
            {
                Open(5);
                ShowAccount();
            }
            else Close();
        }
    }
}
