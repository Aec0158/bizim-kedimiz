using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using UnityEngine;
#if UNITY_ANDROID && !UNITY_EDITOR
using Unity.Notifications.Android;
#endif

namespace BizimKedimiz
{
    /// <summary>
    /// Cihaz içi bakım hatırlatmaları (Unity Mobile Notifications). Sunucu bildirimi (FCM) ücretli plan gerektirdiği
    /// için hatırlatmalar bu telefonda, ortak evdeki son bakım zamanlarına göre kurulur ve her güncellemede yenilenir.
    /// Yalnız Android'de çalışır; editörde ve diğer platformlarda dürüstçe "desteklenmiyor" der.
    /// </summary>
    internal static class LocalReminders
    {
        private const string EnabledKey = "unity-care-reminders";
        private static string scheduled;
#if UNITY_ANDROID && !UNITY_EDITOR
        private const string ChannelId = "bakim";
        private static bool channelReady;
#endif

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

        /// <summary>Kullanıcı hatırlatmaları açtı mı (izin ayrıca gerekir).</summary>
        public static bool Enabled
        {
            get => PlayerPrefs.GetInt(EnabledKey, 0) != 0;
            private set
            {
                PlayerPrefs.SetInt(EnabledKey, value ? 1 : 0);
                PlayerPrefs.Save();
            }
        }

        /// <summary>Ayarlar sayfasında gösterilecek durum cümlesi.</summary>
        public static string Describe()
        {
            if (!Supported) return "Bakım hatırlatmaları telefondaki Android uygulamasında çalışır.";
#if UNITY_ANDROID && !UNITY_EDITOR
            var permission = AndroidNotificationCenter.UserPermissionToPost;
            if (permission == PermissionStatus.NotificationsBlockedForApp)
                return "Bildirimler telefon ayarlarında kapalı. Ayarlardan Bizim Kedimiz bildirimlerine izin ver.";
            if (!Enabled) return "Hatırlatmalar kapalı.";
            if (permission == PermissionStatus.Denied)
                return "Bildirim izni verilmedi. Telefon ayarlarından izin verebilirsin.";
            return "Hatırlatmalar bu telefonda açık.";
#else
            return Enabled ? "Hatırlatmalar açık." : "Hatırlatmalar kapalı.";
#endif
        }

        /// <summary>Hatırlatmaları açar; Android 13 ve üzerinde bildirim iznini ister. İzin yoksa açılmaz.</summary>
        public static async Task<bool> Enable()
        {
            if (!Supported) throw new InvalidOperationException("Bakım hatırlatmaları telefondaki Android uygulamasında çalışır.");
#if UNITY_ANDROID && !UNITY_EDITOR
            if (!AndroidNotificationCenter.Initialize())
                throw new InvalidOperationException("Bildirim hizmeti başlatılamadı.");
            var request = new PermissionRequest();
            var waited = 0;
            while (request.Status == PermissionStatus.RequestPending && waited < 120000)
            {
                await Task.Delay(200);
                waited += 200;
            }
            if (request.Status != PermissionStatus.Allowed)
            {
                Enabled = false;
                return false;
            }
            Enabled = true;
            scheduled = null;
            return true;
#else
            await Task.CompletedTask;
            return false;
#endif
        }

        public static void Disable()
        {
            Enabled = false;
            scheduled = null;
#if UNITY_ANDROID && !UNITY_EDITOR
            if (AndroidNotificationCenter.Initialize())
                foreach (var id in new[] { ReminderPlan.HungerId, ReminderPlan.WaterId, ReminderPlan.LitterId })
                    AndroidNotificationCenter.CancelScheduledNotification(id);
#endif
        }

        /// <summary>Planı kurar; değişmediyse hiçbir şey yapmaz. Kapalıyken çağrı yok sayılır.</summary>
        public static void Schedule(IReadOnlyList<ReminderPlan.Reminder> plan)
        {
            if (!Supported || !Enabled) return;
            var signature = ReminderPlan.Signature(plan);
            if (signature == scheduled) return;
#if UNITY_ANDROID && !UNITY_EDITOR
            try
            {
                if (!AndroidNotificationCenter.Initialize()) return;
                if (AndroidNotificationCenter.UserPermissionToPost != PermissionStatus.Allowed) return;
                if (!channelReady)
                {
                    AndroidNotificationCenter.RegisterNotificationChannel(new AndroidNotificationChannel(ChannelId,
                        "Bakım hatırlatmaları", "Kedin acıktığında, su ve kum kabı bakımı geldiğinde", Importance.Default));
                    channelReady = true;
                }
                foreach (var id in new[] { ReminderPlan.HungerId, ReminderPlan.WaterId, ReminderPlan.LitterId })
                    AndroidNotificationCenter.CancelScheduledNotification(id);
                foreach (var reminder in plan)
                {
                    var notification = new AndroidNotification(reminder.Title, reminder.Text,
                        DateTimeOffset.FromUnixTimeMilliseconds(reminder.FireAt).UtcDateTime)
                    {
                        ShouldAutoCancel = true
                    };
                    AndroidNotificationCenter.SendNotificationWithExplicitID(notification, ChannelId, reminder.Id);
                }
                scheduled = signature;
            }
            catch (Exception error) { Debug.LogWarning("Hatırlatma kurulamadı: " + error.Message); }
#endif
        }
    }
}
