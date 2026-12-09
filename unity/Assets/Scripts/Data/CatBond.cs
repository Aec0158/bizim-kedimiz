using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;

namespace BizimKedimiz.Data
{
    /// <summary>
    /// Kedinin kendi kişiliği ve iki oda sahibine karşı ayrı duyguları. Tamamen bakım geçmişinden (careLog)
    /// hesaplanır; ayrıca veri yazmaz, bu yüzden iki telefonda da aynı sonucu verir.
    /// </summary>
    public static class CatBond
    {
        public enum Mood { Meeting, Love, Happy, Warming, Missing, Angry, Sulking, MakingUp }

        public sealed class Bond
        {
            public string Uid;
            public int Score;             // 0–100 bağ puanı
            public Mood Mood;
            public double HoursSince;      // bu kişinin son bakımından beri geçen saat
            public string Side;            // bu kişiyle ortaya çıkan yanı: "oyunbaz", "kucak kedisi"…
            public bool Favorite;
            public string Title => Titles[Mood];
            public string Detail;
        }

        public sealed class Personality
        {
            public int Affection, Playfulness, Curiosity, Independence, Sociability;
            public string Summary;
            public int Samples;
        }

        private static readonly Dictionary<Mood, string> Titles = new()
        {
            [Mood.Meeting] = "Seninle tanışmak istiyor",
            [Mood.Love] = "Seni çok seviyor",
            [Mood.Happy] = "Seninle mutlu",
            [Mood.Warming] = "Sana ısınıyor",
            [Mood.Missing] = "Seni özledi",
            [Mood.Angry] = "Sana kızgın",
            [Mood.Sulking] = "Sana küs",
            [Mood.MakingUp] = "Barışmaya yakın"
        };

        private static readonly Dictionary<string, double> Weights = new()
        {
            ["pet"] = 6, ["play"] = 5, ["feed"] = 4, ["sleep"] = 3, ["water"] = 2, ["litter"] = 2
        };

        private readonly struct Care
        {
            public readonly string Uid, Action;
            public readonly long At;
            public Care(string uid, string action, long at) { Uid = uid; Action = action; At = at; }
        }

        private static List<Care> Events(JToken log, long now) =>
            HouseJson.Entries(log).Select(e => e.Value)
                .Where(e => e != null && e["at"] != null && Weights.ContainsKey((string)e["action"] ?? ""))
                .GroupBy(e => (string)e["id"] ?? $"{e["actorUid"]}:{e["at"]}:{e["action"]}").Select(g => g.First())
                .Select(e => new Care((string)e["actorUid"] ?? (string)e["actor"] ?? "", (string)e["action"], (long)e["at"]))
                .Where(c => c.At <= now).OrderBy(c => c.At).ToList();

        /// <summary>Kedinin herkese karşı aynı olan kendi kişiliği (eski uygulamadaki personalityFor ile aynı ölçek).</summary>
        public static Personality PersonalityOf(JToken log, long now)
        {
            var events = Events(log, now);
            int Count(string action) => events.Count(e => e.Action == action);
            int Limit(double v) => (int)Math.Round(Math.Max(20, Math.Min(80, v)));
            var p = new Personality
            {
                Affection = Limit(50 + Count("pet") * .7 + Count("feed") * .15),
                Playfulness = Limit(50 + Count("play") * .8),
                Curiosity = Limit(50 + Count("play") * .25 + Count("feed") * .1),
                Independence = Limit(50 + Count("sleep") * .35),
                Sociability = Limit(50 + Count("pet") * .3 + Count("play") * .3),
                Samples = events.Count
            };
            var traits = new (int Value, string Text)[]
            {
                (p.Affection, "sevgi pıtırcığı"), (p.Playfulness, "oyunbaz"), (p.Curiosity, "meraklı"),
                (p.Independence, "bağımsız ruhlu"), (p.Sociability, "sosyal")
            }.OrderByDescending(t => t.Value).ToArray();
            p.Summary = events.Count == 0 ? "Henüz kişiliğini keşfediyorsunuz" :
                traits[0].Value - traits[1].Value < 3 ? $"Hem {traits[0].Text} hem {traits[1].Text}" :
                char.ToUpper(traits[0].Text[0]) + traits[0].Text.Substring(1) + " bir kedi";
            return p;
        }

        /// <summary>Her üyeye karşı ayrı duygu. Hiç bakım yapmamış üyeler de listede yer alır.</summary>
        public static List<Bond> Bonds(JToken log, IEnumerable<string> members, long now)
        {
            var events = Events(log, now);
            var bonds = new List<Bond>();
            foreach (var uid in members.Where(m => !string.IsNullOrEmpty(m)).Distinct())
            {
                var mine = events.Where(e => e.Uid == uid).ToList();
                var bond = new Bond { Uid = uid };
                if (mine.Count == 0)
                {
                    bond.Mood = Mood.Meeting;
                    bond.HoursSince = double.PositiveInfinity;
                    bond.Detail = "Onu sev, besle ya da onunla oyna; seni tanısın.";
                    bonds.Add(bond);
                    continue;
                }

                var affection = mine.Where(e => now - e.At < 14 * 86400000L)
                    .Sum(e => Weights[e.Action] * Math.Exp(-(now - e.At) / (7d * 86400000d)));
                bond.Score = (int)Math.Round(Math.Min(100, 15 + affection * 2.2));
                bond.HoursSince = (now - mine[^1].At) / 3600000d;
                var favourite = mine.Where(e => now - e.At < 14 * 86400000L).GroupBy(e => e.Action)
                    .OrderByDescending(g => g.Count()).FirstOrDefault()?.Key ?? mine[^1].Action;
                bond.Side = favourite switch
                {
                    "play" => "seninle oyunbaz", "pet" => "seninle tam bir kucak kedisi", "feed" => "senin mama saatini bekliyor",
                    "sleep" => "seninle uykucu", _ => "seninle huzurlu"
                };

                // Make-up: after a long silence the cat needs a few attentions before it forgives.
                var gapBeforeReturn = 0d;
                var sinceReturn = 0;
                for (var i = mine.Count - 1; i > 0; i--)
                {
                    sinceReturn++;
                    var gap = (mine[i].At - mine[i - 1].At) / 3600000d;
                    if (gap > 72) { gapBeforeReturn = gap; break; }
                    if (mine[^1].At - mine[i - 1].At > 6 * 3600000L) break;
                }
                var partnerActive = events.Any(e => e.Uid != uid && now - e.At < 24 * 3600000L);

                if (bond.HoursSince > 72)
                {
                    bond.Mood = Mood.Sulking;
                    bond.Detail = $"{(int)(bond.HoursSince / 24)} gündür ilgilenmedin. Barışmak için onu sev, onunla oyna ve ödül ver.";
                }
                else if (gapBeforeReturn > 0 && sinceReturn < 3)
                {
                    bond.Mood = Mood.MakingUp;
                    bond.Detail = $"Küslüğü geçiyor. {3 - sinceReturn} kez daha ilgilenince barışacak.";
                }
                else if (bond.HoursSince > 36)
                {
                    bond.Mood = partnerActive ? Mood.Angry : Mood.Missing;
                    bond.Detail = partnerActive ? "Son günlerde hep diğeriniz ilgileniyor; sana biraz kırgın." :
                        "Bir buçuk gündür seni görmedi. Biraz sevgi iyi gelir.";
                }
                else if (bond.Score >= 75)
                {
                    bond.Mood = Mood.Love;
                    bond.Detail = "Seni görünce mırlıyor. Böyle devam!";
                }
                else if (bond.Score >= 45)
                {
                    bond.Mood = Mood.Happy;
                    bond.Detail = "Seninle vakit geçirmeyi seviyor.";
                }
                else
                {
                    bond.Mood = Mood.Warming;
                    bond.Detail = "Birkaç gün düzenli ilgilenirsen sana iyice bağlanacak.";
                }
                bonds.Add(bond);
            }
            var best = bonds.Where(b => b.Mood is Mood.Love or Mood.Happy or Mood.Warming).OrderByDescending(b => b.Score).FirstOrDefault();
            if (best != null && bonds.Count > 1 && bonds.Where(b => b != best).All(b => b.Score < best.Score)) best.Favorite = true;
            return bonds;
        }

        /// <summary>Eski uygulamadaki ihtiyaç düşüşü: yemek saatte 4, mutluluk 2, enerji 3 puan azalır.</summary>
        public static int Need(JToken pet, string key, long now)
        {
            var rate = key switch { "hunger" => 4, "joy" => 2, _ => 3 };
            var hours = Math.Max(0, now - ((long?)pet?["updatedAt"] ?? now)) / 3600000d;
            return (int)Math.Round(Math.Max(0, Math.Min(100, ((double?)pet?[key] ?? 70) - hours * rate)));
        }
    }
}
