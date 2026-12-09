using System;
using System.Threading.Tasks;
using UnityEngine;

namespace BizimKedimiz.Data
{
    /// <summary>Android'in Google hesap seçicisinden (Credential Manager) Google kimlik jetonu alır.</summary>
    internal static class GoogleSignIn
    {
        public static bool Available => Application.platform == RuntimePlatform.Android;

        public static Task<string> RequestIdToken(string webClientId)
        {
            if (string.IsNullOrWhiteSpace(webClientId))
                return Task.FromException<string>(new InvalidOperationException("Google girişi bu derlemede ayarlanmadı."));
#if UNITY_ANDROID && !UNITY_EDITOR
            var result = new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
            try
            {
                using var player = new AndroidJavaClass("com.unity3d.player.UnityPlayer");
                using var activity = player.GetStatic<AndroidJavaObject>("currentActivity");
                using var bridge = new AndroidJavaClass("com.bizimkedimiz.auth.GoogleSignInBridge");
                bridge.CallStatic("signIn", activity, webClientId, new Callback(result));
            }
            catch (Exception error)
            {
                result.TrySetException(new InvalidOperationException("Google girişi açılamadı: " + error.Message));
            }
            return result.Task;
#else
            return Task.FromException<string>(new InvalidOperationException("Google ile giriş yalnızca telefondaki uygulamada çalışır."));
#endif
        }

#if UNITY_ANDROID && !UNITY_EDITOR
        private sealed class Callback : AndroidJavaProxy
        {
            private readonly TaskCompletionSource<string> result;

            public Callback(TaskCompletionSource<string> result) : base("com.bizimkedimiz.auth.GoogleSignInBridge$Callback") =>
                this.result = result;

            public void onToken(string idToken) => result.TrySetResult(idToken);

            public void onError(string code, string message)
            {
                Debug.LogWarning($"Google girişi: {code} {message}");
                result.TrySetException(new InvalidOperationException(code switch
                {
                    "cancelled" => "Google girişi iptal edildi.",
                    "no_account" => "Telefonda kullanılabilir bir Google hesabı bulunamadı.",
                    _ => "Google girişi tamamlanamadı. Tekrar dene."
                }));
            }
        }
#endif
    }
}
