using System;

namespace BizimKedimiz.Data
{
    /// <summary>
    /// Partnerin "çevrimiçi" durumu için tek kural: <c>home/presence/{uid}</c> kaydındaki <c>at</c> son 45 saniye
    /// içindeyse ve <c>offline</c> değilse çevrimiçi sayılır. Hem evdeki karakter (GameMenus.People) hem de
    /// sohbet başlığı bu yardımcıyı kullanır.
    /// </summary>
    public static class PresenceStatus
    {
        public const long OnlineWindowMs = 45000;

        public static bool IsOnline(long at, bool offline, long now) =>
            !offline && at > 0 && now - at < OnlineWindowMs;

        /// <summary>"Çevrimiçi", "En son 5 dakika önce görüldü" ya da kayıt yoksa "Çevrimdışı".</summary>
        public static string Describe(long at, bool offline, long now)
        {
            if (IsOnline(at, offline, now)) return "Çevrimiçi";
            if (at <= 0) return "Çevrimdışı";
            return $"En son {Ago(now - at)} önce görüldü";
        }

        /// <summary>Geçen süreyi kısa Türkçe ifade eder: "1 dakika", "3 saat", "2 gün".</summary>
        public static string Ago(long elapsedMs)
        {
            var minutes = Math.Max(0, elapsedMs) / 60000;
            if (minutes < 1) return "1 dakika";
            if (minutes < 60) return $"{minutes} dakika";
            var hours = minutes / 60;
            if (hours < 24) return $"{hours} saat";
            return $"{hours / 24} gün";
        }
    }
}
