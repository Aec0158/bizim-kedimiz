using System.Collections.Generic;
using System.Linq;
using BizimKedimiz.Data;
using NUnit.Framework;

namespace BizimKedimiz.Tests
{
    /// <summary>Eski uygulamanın ilerleme kuralları: deneyim, günlük ortak görev, rozetler, büyüme, seri ve Bugün kartı.</summary>
    public sealed class ProgressionTests
    {
        private const long Hour = 3600000;
        private const long Day = Progression.DayMs;
        // 2027-01-15 12:00 İstanbul (09:00 UTC).
        private const long Now = 1800000000000 - 1800000000000 % Day + 9 * Hour;

        private static Progression.CareEvent Care(string actor, string action, long at, string id = null) =>
            new(id, actor, action, at);

        [Test]
        public void DailyQuestNeedsThreeCaresByTwoPeople()
        {
            var events = new[] { Care("a", "feed", Now - 3 * Hour), Care("a", "pet", Now - 2 * Hour) };
            var two = Progression.Summarize(events, Now);
            Assert.That(two.DailyComplete, Is.False);
            Assert.That(two.Xp, Is.EqualTo(20));

            var oneActor = events.Append(Care("a", "play", Now - Hour)).ToArray();
            Assert.That(Progression.Summarize(oneActor, Now).DailyComplete, Is.False, "tek kişi üç bakım yetmez");

            var together = events.Append(Care("b", "sleep", Now - Hour)).ToArray();
            var summary = Progression.Summarize(together, Now);
            Assert.That(summary.DailyComplete, Is.True);
            Assert.That(summary.Xp, Is.EqualTo(3 * 10 + 30));
            Assert.That(summary.Level, Is.EqualTo(1));
            Assert.That(summary.Remainder, Is.EqualTo(60));
            Assert.That(summary.TodayPartners, Is.EqualTo(2));
        }

        [Test]
        public void RepeatedAndFutureRecordsDoNotAddRewards()
        {
            var events = new[]
            {
                Care("a", "feed", Now - Hour, "1"), Care("a", "feed", Now - Hour, "1"),
                Care("b", "pet", Now - 2 * Hour), Care("b", "pet", Now - 2 * Hour),
                Care("a", "play", Now + Hour)
            };
            var summary = Progression.Summarize(events, Now);
            Assert.That(summary.Total, Is.EqualTo(2));
            Assert.That(summary.Xp, Is.EqualTo(20));
            // Aynı kayıtlarla tekrar hesaplamak aynı sonucu verir; ödül birikmez.
            Assert.That(Progression.Summarize(events, Now).Xp, Is.EqualTo(summary.Xp));
        }

        [Test]
        public void DaysFollowIstanbulMidnight()
        {
            var midnightUtc = Now - Now % Day; // 03:00 İstanbul
            Assert.That(Progression.DayOf(midnightUtc - 3 * Hour), Is.EqualTo(Progression.DayOf(midnightUtc)));
            Assert.That(Progression.DayOf(midnightUtc - 3 * Hour - 1), Is.EqualTo(Progression.DayOf(midnightUtc) - 1));
            Assert.That(Progression.DateOf(Progression.DayOf(Now)).ToString("yyyy-MM-dd"),
                Is.EqualTo(System.DateTimeOffset.FromUnixTimeMilliseconds(Now).ToOffset(System.TimeSpan.FromHours(3)).ToString("yyyy-MM-dd")));
        }

        [Test]
        public void WeeklyRoutineCountsDistinctDays()
        {
            var events = Enumerable.Range(0, 5).Select(i => Care("a", "feed", Now - i * Day)).ToList();
            events.Add(Care("a", "pet", Now - Hour));
            var summary = Progression.Summarize(events, Now);
            Assert.That(summary.WeekDays, Is.EqualTo(5));
            var week = Progression.Quests(summary, false, false, 0).Single(q => q.Id == "week");
            Assert.That(week.Done, Is.True);
            Assert.That(week.Reward, Does.Contain("Yıldız vermez"));
        }

        [Test]
        public void QuestsExplainRewardsAndClampValues()
        {
            var summary = Progression.Summarize(new[] { Care("a", "feed", Now - Hour) }, Now);
            var quests = Progression.Quests(summary, true, false, 6);
            Assert.That(quests.Select(q => q.Id), Is.EqualTo(new[] { "care", "home", "arcade", "week" }));
            Assert.That(quests[0].Reward, Does.Contain("+30 deneyim").And.Contain("Partnerin de bakım yapmalı"));
            Assert.That(quests[1].Value, Is.EqualTo(1));
            Assert.That(quests[1].Done, Is.False);
            Assert.That(quests[2].Value, Is.EqualTo(4));
            Assert.That(quests[2].Done, Is.True);
            Assert.That(quests.All(q => !string.IsNullOrEmpty(q.Reward)), Is.True);
        }

        [Test]
        public void FourBadges()
        {
            Assert.That(Progression.Badges(Progression.Summarize(new Progression.CareEvent[0], Now)).Any(b => b.Earned), Is.False);
            var events = new List<Progression.CareEvent>
            {
                Care("a", "feed", Now - 5 * Hour), Care("b", "pet", Now - 4 * Hour),
                Care("a", "play", Now - 3 * Hour), Care("a", "sleep", Now - 2 * Hour)
            };
            var earned = Progression.Badges(Progression.Summarize(events, Now)).Where(b => b.Earned).Select(b => b.Id);
            Assert.That(earned, Is.EqualTo(new[] { "first", "together", "routine" }));
            for (var i = 0; i < 26; i++) events.Add(Care("a", "pet", Now - (i + 10) * Hour));
            Assert.That(Progression.Badges(Progression.Summarize(events, Now)).All(b => b.Earned), Is.True);
        }

        [TestCase(0, "kitten")]
        [TestCase(9, "kitten")]
        [TestCase(10, "young")]
        [TestCase(29, "young")]
        [TestCase(30, "adult")]
        public void GrowthStages(int count, string stage)
        {
            var result = Progression.GrowthStage(count);
            Assert.That(result.Id, Is.EqualTo(stage));
            Assert.That(result.Scale, Is.InRange(.7f, 1f));
            Assert.That(result.NextAt.HasValue, Is.EqualTo(stage != "adult"));
            if (result.NextAt.HasValue) Assert.That(result.NextAt.Value, Is.GreaterThan(count));
        }

        [Test]
        public void KittenIsSmallerThanYoungIsSmallerThanAdult()
        {
            Assert.That(Progression.GrowthStage(0).Scale, Is.LessThan(Progression.GrowthStage(10).Scale));
            Assert.That(Progression.GrowthStage(10).Scale, Is.LessThan(Progression.GrowthStage(30).Scale));
        }

        [Test]
        public void PartnerStreakCountsConsecutiveSharedDays()
        {
            var members = new[] { "a", "b" };
            var events = new List<Progression.CareEvent>();
            foreach (var daysAgo in new[] { 1, 2, 3, 6, 7 })
            {
                events.Add(Care("a", "feed", Now - daysAgo * Day));
                events.Add(Care("b", "pet", Now - daysAgo * Day + Hour));
            }
            events.Add(Care("a", "pet", Now - Hour));
            events.Add(Care("x", "pet", Now - Hour)); // üye değil

            var streak = Progression.PartnerStreak(events, members, Now);
            Assert.That(streak.Ready, Is.True);
            Assert.That(streak.Complete, Is.False);
            Assert.That(streak.Current, Is.EqualTo(3), "bugün henüz tamam değilken dünden geriye sayılır");
            Assert.That(streak.Best, Is.EqualTo(3));
            Assert.That(streak.DoneToday, Is.EquivalentTo(new[] { "a" }));
            Assert.That(streak.Week.Length, Is.EqualTo(7));
            Assert.That(streak.Week.Last().Count, Is.EqualTo(1));

            events.Add(Care("b", "sleep", Now - Hour / 2));
            var complete = Progression.PartnerStreak(events, members, Now);
            Assert.That(complete.Complete, Is.True);
            Assert.That(complete.Current, Is.EqualTo(4));
            Assert.That(complete.Best, Is.EqualTo(4));
        }

        [Test]
        public void StreakNeedsTwoMembers()
        {
            var streak = Progression.PartnerStreak(new[] { Care("a", "feed", Now - Hour) }, new[] { "a" }, Now);
            Assert.That(streak.Ready, Is.False);
            Assert.That(streak.Current, Is.EqualTo(0));
        }

        [Test]
        public void TodayListsNeedsHouseCareQuestionAndQuest()
        {
            var summary = Progression.Summarize(new[] { Care("a", "feed", Now - Hour) }, Now);
            var input = new Progression.TodayInput
            {
                Now = Now, PetName = "Misket",
                Needs = new Dictionary<string, int> { ["hunger"] = 20, ["joy"] = 50, ["energy"] = 90 },
                ReadyAt = new Dictionary<string, long> { ["feed"] = 0, ["pet"] = Now + Hour, ["sleep"] = 0 },
                WaterAt = Now - 2 * Hour, LitterAt = Now - 30 * Hour, BowlAt = 0,
                QuestionAnswered = false, PartnerAnswered = true, PartnerName = "Eda", Shared = true,
                Summary = summary
            };
            var items = Progression.Today(input);
            var ids = items.Select(i => i.Id).ToArray();
            Assert.That(ids.First(), Is.EqualTo("care-feed"), "acil açlık en üstte");
            Assert.That(items.First().Title, Is.EqualTo("Misket acıktı"));
            Assert.That(ids, Does.Not.Contain("care-pet"), "bekleme süresi dolmayan bakım listelenmez");
            Assert.That(ids, Does.Not.Contain("water"), "su taze");
            Assert.That(ids, Does.Contain("litter").And.Contain("bowl").And.Contain("question").And.Contain("quest"));
            Assert.That(items.Single(i => i.Id == "question").Title, Does.Contain("Eda"));
            Assert.That(items.Select(i => i.Priority), Is.Ordered.Descending);
            Assert.That(Progression.Today(input, 3).Count, Is.EqualTo(3));
        }

        [Test]
        public void TodayIsEmptyWhenEverythingIsDone()
        {
            var events = new[] { Care("a", "feed", Now - 3 * Hour), Care("b", "pet", Now - 2 * Hour), Care("a", "play", Now - Hour) };
            var summary = Progression.Summarize(events, Now);
            var input = new Progression.TodayInput
            {
                Now = Now, Needs = new Dictionary<string, int> { ["hunger"] = 80, ["joy"] = 80, ["energy"] = 80 },
                WaterAt = Now - Hour, LitterAt = Now - Hour, BowlAt = Now - Hour, QuestionAnswered = true, Shared = true,
                Summary = summary, Streak = Progression.PartnerStreak(events, new[] { "a", "b" }, Now), Me = "a"
            };
            Assert.That(Progression.Today(input), Is.Empty);
        }

        [Test]
        public void StreakRowAppearsWhenIHaveNotCaredToday()
        {
            var events = new[] { Care("b", "pet", Now - Hour) };
            var input = new Progression.TodayInput
            {
                Now = Now, Needs = new Dictionary<string, int> { ["hunger"] = 80, ["joy"] = 80, ["energy"] = 80 },
                WaterAt = Now - Hour, LitterAt = Now - Hour, BowlAt = Now - Hour, QuestionAnswered = true,
                Streak = Progression.PartnerStreak(events, new[] { "a", "b" }, Now), Me = "a"
            };
            var streak = Progression.Today(input).Single();
            Assert.That(streak.Id, Is.EqualTo("streak"));
            Assert.That(streak.Care, Is.EqualTo("pet"));
        }

        [TestCase(0, "1 dk")]
        [TestCase(59000, "1 dk")]
        [TestCase(12 * 60000, "12 dk")]
        [TestCase(60 * 60000, "1 sa")]
        [TestCase(65 * 60000, "1 sa 5 dk")]
        public void WaitLabels(long ms, string label) => Assert.That(Progression.WaitLabel(ms), Is.EqualTo(label));
    }
}
