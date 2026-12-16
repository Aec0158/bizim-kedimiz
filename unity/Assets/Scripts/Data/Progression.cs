using System;
using System.Collections.Generic;
using System.Linq;

namespace BizimKedimiz.Data
{
    /// <summary>
    /// Eski uygulamanın ilerleme kuralları (progression.js, homeExperience.js, petLife.js, partnerStreak.js,
    /// todayCard.js). Hepsi bakım kayıtlarından (careLog) ve ev durumundan türetilir; hiçbir şey biriktirmez.
    /// Bu yüzden sayfa kaç kez açılırsa açılsın aynı bakım ikinci kez ödül vermez.
    /// Saf mantık: JSON, Unity veya ağ bağımlılığı yoktur.
    /// </summary>
    public static class Progression
    {
        public const long DayMs = 86400000;
        /// <summary>İstanbul saati (UTC+3): gün 00.00'da yenilenir.</summary>
        public const long IstanbulOffsetMs = 10800000;
        public const int CareXp = 10, DailyBonusXp = 30, XpPerLevel = 100;
        public const long WaterFreshMs = 12 * 3600000L, LitterFreshMs = 24 * 3600000L, BowlFreshMs = 24 * 3600000L;
        public const int NeedLow = 60, NeedUrgent = 30;

        private static readonly string[] StreakActions = { "feed", "pet", "sleep", "play" };

        public readonly struct CareEvent
        {
            public readonly string Id, Actor, Action;
            public readonly long At;

            public CareEvent(string id, string actor, string action, long at)
            {
                Id = id;
                Actor = actor;
                Action = action;
                At = at;
            }

            /// <summary>Aynı bakım iki kez yazılmış ya da iki kaynaktan gelmişse tek sayılır.</summary>
            public string Key => !string.IsNullOrEmpty(Id) ? Id : $"{Actor}:{At}:{Action}";
        }

        /// <summary>İstanbul gününün sıra numarası (1970-01-01 = 0).</summary>
        public static long DayOf(long at) => (long)Math.Floor((at + IstanbulOffsetMs) / (double)DayMs);

        /// <summary>Gün numarasının İstanbul takvim tarihi (saat bilgisi yok).</summary>
        public static DateTime DateOf(long day) => new DateTime(1970, 1, 1).AddDays(day);

        /// <summary>Gelecekteki ve tekrarlanan kayıtları ayıklar.</summary>
        public static List<CareEvent> Unique(IEnumerable<CareEvent> events, long now)
        {
            var seen = new HashSet<string>();
            var list = new List<CareEvent>();
            foreach (var e in events ?? Enumerable.Empty<CareEvent>())
            {
                if (e.At <= 0 || e.At > now || !seen.Add(e.Key)) continue;
                list.Add(e);
            }
            return list;
        }

        /// <summary>Ortak gün: aynı gün en az üç bakım, en az iki farklı kişi.</summary>
        public static bool TeamDay(IReadOnlyCollection<CareEvent> day) =>
            day.Count >= 3 && day.Select(e => e.Actor).Where(a => !string.IsNullOrEmpty(a)).Distinct().Count() >= 2;

        // ---------- Deneyim, seviye ve günlük ortak görev ----------

        public sealed class Summary
        {
            public int Total, Xp, Level, Remainder, TeamDays;
            public int Today, TodayPartners, WeekDays;
            public bool DailyComplete;
            public HashSet<string> Actions = new();
            public HashSet<string> Actors = new();
        }

        public static Summary Summarize(IEnumerable<CareEvent> events, long now)
        {
            var unique = Unique(events, now);
            var days = unique.GroupBy(e => DayOf(e.At)).ToDictionary(g => g.Key, g => (IReadOnlyCollection<CareEvent>)g.ToList());
            var todayKey = DayOf(now);
            var today = days.TryGetValue(todayKey, out var list) ? list : Array.Empty<CareEvent>();
            var teamDays = days.Values.Count(TeamDay);
            var xp = unique.Count * CareXp + teamDays * DailyBonusXp;
            return new Summary
            {
                Total = unique.Count,
                TeamDays = teamDays,
                Xp = xp,
                Level = xp / XpPerLevel + 1,
                Remainder = xp % XpPerLevel,
                Today = today.Count,
                TodayPartners = today.Select(e => e.Actor).Where(a => !string.IsNullOrEmpty(a)).Distinct().Count(),
                DailyComplete = TeamDay(today),
                WeekDays = unique.Where(e => e.At >= now - 7 * DayMs).Select(e => DayOf(e.At)).Distinct().Count(),
                Actions = new HashSet<string>(unique.Select(e => e.Action).Where(a => !string.IsNullOrEmpty(a))),
                Actors = new HashSet<string>(unique.Select(e => e.Actor).Where(a => !string.IsNullOrEmpty(a)))
            };
        }

        // ---------- Görevler ----------

        public sealed class Quest
        {
            public string Id, Title, Detail, Reward;
            public int Value, Max;
            public bool Done;
        }

        public static Quest[] Quests(Summary summary, bool waterFresh, bool litterFresh, int pairedGames)
        {
            return new[]
            {
                new Quest
                {
                    Id = "care", Title = "İki el, bir pati", Detail = "Bugün ikiniz de katılın ve toplam 3 bakım yapın.",
                    Value = Math.Min(3, summary.Today), Max = 3, Done = summary.DailyComplete,
                    Reward = "Ödül: +20 yıldız · +30 deneyim" +
                             (!summary.DailyComplete && summary.TodayPartners < 2 ? " · Partnerin de bakım yapmalı" : "")
                },
                new Quest
                {
                    Id = "home", Title = "Tertemiz ev", Detail = "Su kabını tazeleyin ve kum kabını temiz tutun.",
                    Value = (waterFresh ? 1 : 0) + (litterFresh ? 1 : 0), Max = 2, Done = waterFresh && litterFresh,
                    Reward = "Yıldız vermez · ev bakımı kedinin keyfini korur, durumu evde takip edin"
                },
                new Quest
                {
                    Id = "arcade", Title = "Birlikte oyun turu",
                    Detail = "Aynı oyunda ikinizin de en az bir skoru olsun. Dört oyunu tamamlayın.",
                    Value = Math.Min(4, pairedGames), Max = 4, Done = pairedGames >= 4,
                    Reward = "Görev ayrıca ödül vermez · oyun rekorlarının her 20 puanı 1 yıldızdır"
                },
                new Quest
                {
                    Id = "week", Title = "Haftalık pati rutini", Detail = "Son 7 günde 5 farklı gün bakım yapın.",
                    Value = Math.Min(5, summary.WeekDays), Max = 5, Done = summary.WeekDays >= 5,
                    Reward = "Yıldız vermez · her bakım zaten 5 yıldız ve 10 deneyim kazandırır"
                }
            };
        }

        // ---------- Rozetler ----------

        public sealed class Badge
        {
            public string Id, Title, Icon, Detail;
            public bool Earned;
        }

        public static Badge[] Badges(Summary summary) => new[]
        {
            new Badge { Id = "first", Title = "İlk pati", Icon = "paw", Detail = "İlk bakımınızı yapın", Earned = summary.Total >= 1 },
            new Badge { Id = "together", Title = "İki kalp", Icon = "users", Detail = "İkiniz de bakım yapın", Earned = summary.Actors.Count >= 2 },
            new Badge { Id = "routine", Title = "Dört dörtlük", Icon = "sparkle", Detail = "Dört bakım türünü deneyin", Earned = summary.Actions.Count >= 4 },
            new Badge { Id = "grown", Title = "Birlikte büyüdük", Icon = "trophy", Detail = "30 bakıma ulaşın", Earned = summary.Total >= 30 }
        };

        // ---------- Kedinin büyümesi ----------

        public sealed class Stage
        {
            public string Id, Title;
            /// <summary>Yetişkin boyuna göre oran (yetişkin = 1).</summary>
            public float Scale;
            /// <summary>Sonraki aşamanın eşiği; yetişkinde null.</summary>
            public int? NextAt;
            public string NextTitle;
        }

        public const int YoungAt = 10, AdultAt = 30;

        /// <summary>petLife.js growthStage: 10 bakımda genç, 30 bakımda yetişkin. Ölçek web'in .78/.9/1.05 oranıdır.</summary>
        public static Stage GrowthStage(int careCount)
        {
            if (careCount < YoungAt)
                return new Stage { Id = "kitten", Title = "Yavru", Scale = .78f / 1.05f, NextAt = YoungAt, NextTitle = "Genç kedi" };
            if (careCount < AdultAt)
                return new Stage { Id = "young", Title = "Genç kedi", Scale = .9f / 1.05f, NextAt = AdultAt, NextTitle = "Yetişkin" };
            return new Stage { Id = "adult", Title = "Yetişkin", Scale = 1f };
        }

        // ---------- Partner serisi ----------

        public sealed class StreakDay
        {
            public long Day;
            public bool Complete;
            public int Count;
        }

        public sealed class Streak
        {
            public int Current, Best;
            public bool Ready, Complete;
            public long Today;
            public string[] Members = Array.Empty<string>();
            public HashSet<string> DoneToday = new();
            public StreakDay[] Week = Array.Empty<StreakDay>();
        }

        /// <summary>partnerStreak.js: ikiniz de aynı gün en az bir bakım yaptıysanız o gün seriye eklenir.</summary>
        public static Streak PartnerStreak(IEnumerable<CareEvent> events, IReadOnlyList<string> members, long now)
        {
            var ids = (members ?? Array.Empty<string>()).Where(m => !string.IsNullOrEmpty(m)).Distinct().ToArray();
            var ready = ids.Length == 2;
            var days = new Dictionary<long, HashSet<string>>();
            foreach (var e in Unique(events, now))
            {
                if (Array.IndexOf(StreakActions, e.Action) < 0 || Array.IndexOf(ids, e.Actor) < 0) continue;
                var day = DayOf(e.At);
                if (!days.TryGetValue(day, out var set)) days[day] = set = new HashSet<string>();
                set.Add(e.Actor);
            }
            bool Complete(long day) => ready && days.TryGetValue(day, out var set) && ids.All(set.Contains);

            var today = DayOf(now);
            int best = 0, run = 0;
            var previous = long.MinValue;
            foreach (var day in days.Keys.OrderBy(d => d))
            {
                if (!Complete(day)) continue;
                run = previous != long.MinValue && day == previous + 1 ? run + 1 : 1;
                best = Math.Max(best, run);
                previous = day;
            }
            var current = 0;
            for (var cursor = Complete(today) ? today : today - 1; Complete(cursor); cursor--) current++;
            return new Streak
            {
                Current = current, Best = best, Ready = ready, Complete = Complete(today), Today = today, Members = ids,
                DoneToday = days.TryGetValue(today, out var done) ? new HashSet<string>(done) : new HashSet<string>(),
                Week = Enumerable.Range(0, 7).Select(i => today - 6 + i).Select(day => new StreakDay
                {
                    Day = day, Complete = Complete(day), Count = days.TryGetValue(day, out var set) ? set.Count : 0
                }).ToArray()
            };
        }

        // ---------- Bugün kartı ----------

        public sealed class TodayInput
        {
            public long Now;
            public string PetName = "Misket";
            /// <summary>hunger, joy, energy (0–100).</summary>
            public Dictionary<string, int> Needs = new();
            /// <summary>feed, pet, play, sleep: bakımın yeniden yapılabileceği an (ms).</summary>
            public Dictionary<string, long> ReadyAt = new();
            /// <summary>Ev bakımlarının son zamanı (ms); hiç yapılmadıysa 0.</summary>
            public long WaterAt, LitterAt, BowlAt;
            public bool QuestionAnswered, PartnerAnswered, Shared;
            public string PartnerName = "Partnerin";
            public Summary Summary;
            public Streak Streak;
            public string Me;
        }

        public sealed class TodayItem
        {
            public string Id, Kind, Care, Icon, Title, Detail, Action;
            public double Priority;
        }

        private static readonly (string Need, string Care, string Icon, string Label, string Urgent, string Mild, string Action)[] NeedRows =
        {
            ("hunger", "feed", "coin", "Yemek", "{0} acıktı", "Mama zamanı", "Besle"),
            ("joy", "pet", "heartfill", "Mutluluk", "{0} sevgi bekliyor", "Biraz sevgi iyi gelir", "Sev"),
            ("energy", "sleep", "moon", "Enerji", "{0} yorgun", "Kısa bir uyku iyi gelir", "Uyut")
        };

        public static bool WaterFresh(long at, long now) => at > 0 && now - at < WaterFreshMs;
        public static bool LitterFresh(long at, long now) => at > 0 && now - at < LitterFreshMs;
        public static bool BowlFresh(long at, long now) => at > 0 && now - at < BowlFreshMs;

        /// <summary>todayCard.js todayItems: günün işlerini önceliğe göre sıralar (en önemlisi üstte).</summary>
        public static List<TodayItem> Today(TodayInput input, int limit = int.MaxValue)
        {
            var items = new List<TodayItem>();
            var now = input.Now;
            long Ready(string care) => input.ReadyAt != null && input.ReadyAt.TryGetValue(care, out var at) ? at : 0;

            foreach (var row in NeedRows)
            {
                var value = input.Needs != null && input.Needs.TryGetValue(row.Need, out var v) ? v : 100;
                if (value >= NeedLow || Ready(row.Care) > now) continue;
                items.Add(new TodayItem
                {
                    Id = "care-" + row.Care, Kind = "care", Care = row.Care, Icon = row.Icon,
                    Title = value < NeedUrgent ? string.Format(row.Urgent, input.PetName) : row.Mild,
                    Detail = $"{row.Label} %{value}", Action = row.Action,
                    Priority = value < NeedUrgent ? 100 - value / 100d : 40 + (NeedLow - value) / 3d
                });
            }

            if (!WaterFresh(input.WaterAt, now))
                items.Add(new TodayItem { Id = "water", Kind = "house", Care = "water", Icon = "sparkle", Title = "Su kabını tazele",
                    Detail = input.WaterAt > 0 ? "Su bayatladı · su kabına dokun" : "Taze su · su kabına dokun", Action = "Göster", Priority = 55 });
            if (!LitterFresh(input.LitterAt, now))
                items.Add(new TodayItem { Id = "litter", Kind = "house", Care = "litter", Icon = "sparkle", Title = "Kum kabını temizle",
                    Detail = "Günde bir temizlik · kum kabına dokun", Action = "Göster", Priority = 50 });
            if (!BowlFresh(input.BowlAt, now))
                items.Add(new TodayItem { Id = "bowl", Kind = "house", Care = "bowl", Icon = "sparkle", Title = "Mama kabını yıka",
                    Detail = "Günde bir yıkama · mama kabına dokun", Action = "Göster", Priority = 48 });

            if (!input.QuestionAnswered)
                items.Add(new TodayItem
                {
                    Id = "question", Kind = "question", Icon = "chat",
                    Title = input.PartnerAnswered ? $"{input.PartnerName} günün sorusunu yanıtladı" : "Günün sorusu seni bekliyor",
                    Detail = input.PartnerAnswered ? "Sen de yaz, cevaplar açılsın" : "İkiniz için", Action = "Yanıtla",
                    Priority = input.PartnerAnswered ? 75 : 45
                });

            var summary = input.Summary;
            if (summary != null && !summary.DailyComplete)
                items.Add(new TodayItem
                {
                    Id = "quest", Kind = "quest", Icon = "trophy", Title = $"İki el, bir pati · {Math.Min(3, summary.Today)}/3",
                    Detail = !input.Shared ? "Ortak evde partnerinle tamamlanır" :
                        summary.TodayPartners < 2 ? "İkiniz de bakım yapın · +30 deneyim" : "Bir bakım daha · +30 deneyim",
                    Action = "Görev", Priority = 35
                });

            // Seri: ben bugün bakım yapmadıysam ilk bakım satırı seriyi de sürdürür.
            var streak = input.Streak;
            if (streak != null && streak.Ready && !string.IsNullOrEmpty(input.Me) && !streak.DoneToday.Contains(input.Me))
            {
                var care = items.Where(i => i.Kind == "care").OrderByDescending(i => i.Priority).FirstOrDefault();
                if (care != null)
                {
                    care.Detail += " · seriyi sürdürür";
                    care.Priority += 5;
                }
                else
                {
                    var ready = new[] { "pet", "feed", "sleep" }.FirstOrDefault(id => Ready(id) <= now);
                    if (ready != null)
                    {
                        var row = NeedRows.First(r => r.Care == ready);
                        items.Add(new TodayItem
                        {
                            Id = "streak", Kind = "care", Care = ready, Icon = "trend",
                            Title = streak.Current > 0 ? $"{streak.Current} günlük seriyi sürdür" : "Ortak seriyi başlat",
                            Detail = "Bugün bir bakım yap", Action = row.Action, Priority = 80
                        });
                    }
                }
            }
            return items.OrderByDescending(i => i.Priority).Take(limit).ToList();
        }

        /// <summary>"12 dk", "1 sa 5 dk" gibi kısa bekleme süresi.</summary>
        public static string WaitLabel(long ms)
        {
            var minutes = (long)Math.Ceiling(Math.Max(0, ms) / 60000d);
            if (minutes < 60) return $"{Math.Max(1, minutes)} dk";
            var hours = minutes / 60;
            var rest = minutes % 60;
            return rest == 0 ? $"{hours} sa" : $"{hours} sa {rest} dk";
        }
    }
}
