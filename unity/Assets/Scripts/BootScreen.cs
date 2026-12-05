using System;
using Firebase;
using Firebase.Auth;
using UnityEngine;
using UnityEngine.UIElements;
using UnityEngine.SceneManagement;

namespace BizimKedimiz
{
    [RequireComponent(typeof(UIDocument))]
    public sealed class BootScreen : MonoBehaviour
    {
        private FirebaseAuth auth;
        private TextField email;
        private TextField password;
        private Button signIn;
        private Label status;
        private Label result;
        private bool loadingRoom;

        private async void Start()
        {
            Application.targetFrameRate = Application.isMobilePlatform ? 30 : 60;

            var root = GetComponent<UIDocument>().rootVisualElement;
            email = root.Q<TextField>("email");
            password = root.Q<TextField>("password");
            signIn = root.Q<Button>("sign-in");
            status = root.Q<Label>("firebase-status");
            result = root.Q<Label>("result");
            signIn.SetEnabled(false);
            signIn.clicked += SignIn;
#if DEVELOPMENT_BUILD
            var preview = new Button(OpenRoom) { text = "Odayı önizle" };
            preview.AddToClassList("submit");
            signIn.parent.Insert(signIn.parent.IndexOf(signIn) + 1, preview);
#endif

            try
            {
                var dependencies = await FirebaseApp.CheckAndFixDependenciesAsync();
                if (this == null)
                    return;

                if (dependencies != DependencyStatus.Available)
                {
                    status.text = $"Firebase hatası ({dependencies}).";
                    return;
                }

                auth = FirebaseAuth.DefaultInstance;
                if (auth.CurrentUser != null)
                {
                    OpenRoom();
                    return;
                }

                status.text = "Firebase hazır";
                signIn.SetEnabled(true);
            }
            catch (Exception)
            {
                if (this != null)
                    status.text = "Firebase başlatılamadı.";
            }
        }

        private async void SignIn()
        {
            var address = email.value.Trim();
            var secret = password.value;
            if (address.Length == 0 || secret.Length == 0)
            {
                result.text = "E-posta ve şifreni gir.";
                return;
            }

            signIn.SetEnabled(false);
            result.text = "Giriş yapılıyor…";
            try
            {
                await auth.SignInWithEmailAndPasswordAsync(address, secret);
                if (this == null)
                    return;

                password.value = string.Empty;
                OpenRoom();
            }
            catch (Exception)
            {
                if (this != null)
                    result.text = "Giriş yapılamadı. Bilgilerini ve bağlantını kontrol et.";
            }
            finally
            {
                if (this != null)
                    signIn.SetEnabled(true);
            }
        }

        private void OpenRoom()
        {
            if (loadingRoom)
                return;

            loadingRoom = true;
            SceneManager.LoadScene("Room");
        }
    }
}
