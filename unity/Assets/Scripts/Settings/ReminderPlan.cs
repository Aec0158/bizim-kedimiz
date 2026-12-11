using System;
using System.Collections.Generic;

namespace BizimKedimiz
{
    /// <summary>
    /// Cihaz içi bakım hatırlatmalarının zamanlaması (saf mantık). Kedinin tokluğu saatte 4 puan düşer
    /// (CatBond.Need); %25'in altına indiğinde, su 12 saatte, kum kabı 24 saatte bir hatırlatılır
    /// (ev kartındaki eşiklerle aynı). Gece 22:00–09:00 arası düşen hatırlatma sabah 09:00'a kayar.
    /// </summary>
    public static class ReminderPlan
    {
        public const int HungerId = 41001, WaterId = 41002, LitterId = 41003;
        public const int HungryBelow = 25;
        private const double HungerPerHour = 4;
        private const long Hour = 3600000, Minute = 60000;
        private const long WaterEvery = 12 * Hour, LitterEvery = 24 * Hour, Horizon = 7 * 24 * Hour;
        private const int QuietFrom = 22, QuietUntil = 9;

        public readonly struct Reminder
        {
            public readonly int Id;
            public readonly long FireAt;
            public readonly string Title, Text;

            public Reminder(int id, long fireAt, string title, string text)
            {
                Id = id;
                FireAt = fireAt;
                Title = title;
                Text = text;
            }
        }

        /// <param name="hunger">Kayıtlı tokluk (pet.hunger), <paramref name="petUpdatedAt"/> anındaki değer.</param>
        /// <param name="waterAt">Su kabının son tazelendiği an (0: hiç bilinmiyor, hatırlatılmaz).</param>
        /// <param name="localOffset">Cihazın yerel saat farkı (sessiz saatler için).</param>
        public static List<Reminder> Plan(string catName, double? hunger, long petUpdatedAt, long waterAt, long litterAt,
            long now, TimeSpan localOffset)
        {
            var name = string.IsNullOrWhiteSpace(catName) ? "Misket" : catName.Trim();
            var plan = new List<Reminder>();
            if (hunger.HasValue && petUpdatedAt > 0 && hunger.Value > HungryBelow)
            {
                var at = petUpdatedAt + (long)((hunger.Value - HungryBelow) / HungerPerHour * Hour);
                Add(plan, HungerId, at, now, localOffset, $"{name} acıktı 🐾", "Biraz mama ve sevgi zamanı.");
            }
            if (waterAt > 0)
                Add(plan, WaterId, waterAt + WaterEvery, now, localOffset, "Su kabı tazelenmeli 💧", $"{name} taze su bekliyor.");
            if (litterAt > 0)
                Add(plan, LitterId, litterAt + LitterEvery, now, localOffset, "Kum kabı temizlenmeli ✨", $"{name} temiz bir kum kabı bekliyor.");
            return plan;
        }

        private static void Add(List<Reminder> plan, int id, long at, long now, TimeSpan offset, string title, string text)
        {
            // Zamanı geçmiş ya da çok uzak bakımlar için bildirim kurulmaz (uygulama açıkken kart zaten söyler).
            if (at <= now + Minute || at > now + Horizon) return;
            plan.Add(new Reminder(id, OutsideQuietHours(at, offset), title, text));
        }

        /// <summary>Gece sessiz saatlerine düşen anı ertesi (ya da aynı) sabah 09:00'a taşır.</summary>
        public static long OutsideQuietHours(long at, TimeSpan offset)
        {
            var local = DateTimeOffset.FromUnixTimeMilliseconds(at).ToOffset(offset);
            if (local.Hour >= QuietUntil && local.Hour < QuietFrom) return at;
            var morning = new DateTimeOffset(local.Year, local.Month, local.Day, QuietUntil, 0, 0, offset);
            if (local.Hour >= QuietFrom) morning = morning.AddDays(1);
            return morning.ToUnixTimeMilliseconds();
        }

        /// <summary>Planın değişip değişmediğini anlamak için dakika hassasiyetinde özet.</summary>
        public static string Signature(IEnumerable<Reminder> plan)
        {
            var parts = new List<string>();
            foreach (var r in plan) parts.Add($"{r.Id}:{r.FireAt / Minute}:{r.Title}");
            return string.Join("|", parts);
        }
    }
}
