using System;
using UnityEngine;

namespace BizimKedimiz
{
    /// <summary>
    /// Android ana ekran widget'ına (Plugins/Android/CatWidget.androidlib) veri yazar: yalnızca kedinin adı,
    /// kayıtlı tokluk ve zamanı, son bakım zamanı. Hesap, e-posta, oda kodu veya mesaj yazılmaz.
    /// Widget tokluğu kendi saatine göre (saatte 4 puan) düşürür; oyun açıldıkça veri tazelenir.
    /// </summary>
    internal static class HomeWidget
    {
        private const string Bridge = "com.bizimkedimiz.widget.CatWidgetBridge";
        private static string last;

        public static bool Supported
        {
            get
            {
#if UNITY_ANDROID && !UNITY_EDITOR
                return true;
#else
                return false;
#endif
            }
        }

        /// <param name="hunger">pet.hunger (tokluk, 0–100), <paramref name="hungerAt"/> anındaki değer.</param>
        public static void Publish(string catName, double hunger, long hungerAt, long lastCareAt, long now)
        {
            if (!Supported) return;
            var name = string.IsNullOrWhiteSpace(catName) ? "Misket" : catName.Trim();
            if (name.Length > 24) name = name.Substring(0, 24);
            var level = (float)Math.Max(0, Math.Min(100, hunger));
            // Aynı veriyi tekrar tekrar yazma (ev kartı 10 sn'de bir yenilenir).
            var key = $"{name}|{Mathf.RoundToInt(level)}|{hungerAt}|{lastCareAt}";
            if (key == last) return;
#if UNITY_ANDROID && !UNITY_EDITOR
            try
            {
                using var player = new AndroidJavaClass("com.unity3d.player.UnityPlayer");
                using var activity = player.GetStatic<AndroidJavaObject>("currentActivity");
                using var bridge = new AndroidJavaClass(Bridge);
                bridge.CallStatic("update", activity, name, level, hungerAt, lastCareAt, now);
                last = key;
            }
            catch (Exception error) { Debug.LogWarning("Widget güncellenemedi: " + error.Message); }
#endif
        }

        /// <summary>Hesap silinince widget verisini siler; widget boş haline döner.</summary>
        public static void Clear()
        {
            last = null;
            if (!Supported) return;
#if UNITY_ANDROID && !UNITY_EDITOR
            try
            {
                using var player = new AndroidJavaClass("com.unity3d.player.UnityPlayer");
                using var activity = player.GetStatic<AndroidJavaObject>("currentActivity");
                using var bridge = new AndroidJavaClass(Bridge);
                bridge.CallStatic("clear", activity);
            }
            catch (Exception error) { Debug.LogWarning("Widget temizlenemedi: " + error.Message); }
#endif
        }
    }
}
