using System;
using System.Linq;
using NUnit.Framework;

namespace BizimKedimiz.Tests
{
    public sealed class ScoreQueueTests
    {
        private static ScoreQueue.Entry Entry(int score, string game = "stack", int level = 1, string room = "ROOM000001", string uid = "u1") =>
            new() { room = room, uid = uid, game = game, level = level, score = score, at = 1 };

        [Test]
        public void KeepsOnlyTheHighestScorePerSlot()
        {
            var json = ScoreQueue.Add("", Entry(40));
            json = ScoreQueue.Add(json, Entry(25));
            json = ScoreQueue.Add(json, Entry(55));
            json = ScoreQueue.Add(json, Entry(10, level: 2));
            var entries = ScoreQueue.Read(json);
            Assert.That(entries.Count, Is.EqualTo(2));
            Assert.That(entries.Single(e => e.level == 1).score, Is.EqualTo(55));
        }

        [Test]
        public void AnOlderAcknowledgementDoesNotDropANewerRecord()
        {
            var json = ScoreQueue.Add("", Entry(40));
            var sent = ScoreQueue.Read(json).Single();
            json = ScoreQueue.Add(json, Entry(70));
            json = ScoreQueue.Acknowledge(json, sent);
            Assert.That(ScoreQueue.Read(json).Single().score, Is.EqualTo(70));
            json = ScoreQueue.Acknowledge(json, Entry(70));
            Assert.That(ScoreQueue.Read(json), Is.Empty);
        }

        [Test]
        public void PendingIsScopedToRoomAndPerson()
        {
            var json = ScoreQueue.Add("", Entry(10));
            json = ScoreQueue.Add(json, Entry(20, uid: "u2"));
            json = ScoreQueue.Add(json, Entry(30, room: "ROOM000002"));
            Assert.That(ScoreQueue.Pending(json, "ROOM000001", "u1").Select(e => e.score), Is.EqualTo(new[] { 10 }));
            Assert.That(ScoreQueue.Read(ScoreQueue.Forget(json, "u1")).Select(e => e.uid), Is.EqualTo(new[] { "u2" }));
        }

        [Test]
        public void RejectsInvalidEntriesAndSurvivesBrokenStorage()
        {
            Assert.Throws<ArgumentException>(() => ScoreQueue.Add("", Entry(5, game: "chess")));
            Assert.Throws<ArgumentException>(() => ScoreQueue.Add("", Entry(-1)));
            Assert.Throws<ArgumentException>(() => ScoreQueue.Add("", Entry(5, level: 3)));
            Assert.That(ScoreQueue.Read("{bozuk"), Is.Empty);
            Assert.That(ScoreQueue.Read(null), Is.Empty);
        }

        [Test]
        public void QueueIsBounded()
        {
            var json = "";
            var games = new[] { "stack", "catch", "memory", "number" };
            for (var i = 0; i < 20; i++)
                json = ScoreQueue.Add(json, Entry(i, games[i % 4], i % 3, "ROOM" + i.ToString("000000")));
            Assert.That(ScoreQueue.Read(json).Count, Is.EqualTo(ScoreQueue.MaxEntries));
        }
    }

    public sealed class ReminderPlanTests
    {
        private const long Hour = 3600000;
        private static readonly TimeSpan Istanbul = TimeSpan.FromHours(3);
        // 2026-12-11 12:00 İstanbul.
        private static readonly long Noon = new DateTimeOffset(2026, 12, 11, 12, 0, 0, Istanbul).ToUnixTimeMilliseconds();

        [Test]
        public void HungerReminderFiresWhenFullnessDropsBelowTheCardThreshold()
        {
            // 65 → 25 at 4 points an hour: ten hours later, 22:00 falls in quiet hours and moves to 09:00.
            var plan = ReminderPlan.Plan("Misket", 65, Noon, 0, 0, Noon, Istanbul);
            var hunger = plan.Single(r => r.Id == ReminderPlan.HungerId);
            Assert.That(hunger.FireAt, Is.EqualTo(new DateTimeOffset(2026, 12, 12, 9, 0, 0, Istanbul).ToUnixTimeMilliseconds()));
            Assert.That(hunger.Title, Does.Contain("Misket"));

            var daytime = ReminderPlan.Plan("Pamuk", 45, Noon, 0, 0, Noon, Istanbul).Single();
            Assert.That(daytime.FireAt, Is.EqualTo(Noon + 5 * Hour));
        }

        [Test]
        public void NoReminderForAnAlreadyHungryCatOrUnknownBowls()
        {
            Assert.That(ReminderPlan.Plan("Misket", 20, Noon, 0, 0, Noon, Istanbul), Is.Empty);
            Assert.That(ReminderPlan.Plan("Misket", null, 0, 0, 0, Noon, Istanbul), Is.Empty);
        }

        [Test]
        public void WaterAndLitterFollowTheHomeCardIntervals()
        {
            var plan = ReminderPlan.Plan("Misket", null, 0, Noon - 2 * Hour, Noon - 4 * Hour, Noon, Istanbul);
            var nextMorning = new DateTimeOffset(2026, 12, 12, 9, 0, 0, Istanbul).ToUnixTimeMilliseconds();
            // Water: 10:00 + 12 h = 22:00 (quiet) → 09:00. Litter: 08:00 + 24 h = 08:00 (quiet) → 09:00.
            Assert.That(plan.Single(r => r.Id == ReminderPlan.WaterId).FireAt, Is.EqualTo(nextMorning));
            Assert.That(plan.Single(r => r.Id == ReminderPlan.LitterId).FireAt, Is.EqualTo(nextMorning));
            var afternoon = ReminderPlan.Plan("Misket", null, 0, Noon - 8 * Hour, 0, Noon, Istanbul).Single();
            Assert.That(afternoon.FireAt, Is.EqualTo(Noon + 4 * Hour));
            // Overdue bowls are shown on the card instead of a notification.
            Assert.That(ReminderPlan.Plan("Misket", null, 0, Noon - 13 * Hour, 0, Noon, Istanbul), Is.Empty);
        }

        [Test]
        public void EarlyMorningMovesToNineTheSameDay()
        {
            var early = new DateTimeOffset(2026, 12, 11, 4, 30, 0, Istanbul).ToUnixTimeMilliseconds();
            Assert.That(ReminderPlan.OutsideQuietHours(early, Istanbul),
                Is.EqualTo(new DateTimeOffset(2026, 12, 11, 9, 0, 0, Istanbul).ToUnixTimeMilliseconds()));
            Assert.That(ReminderPlan.OutsideQuietHours(Noon, Istanbul), Is.EqualTo(Noon));
        }

        [Test]
        public void SignatureChangesOnlyWhenTheMinuteChanges()
        {
            var a = ReminderPlan.Plan("Misket", 45, Noon, 0, 0, Noon, Istanbul);
            var b = ReminderPlan.Plan("Misket", 45, Noon + 10_000, 0, 0, Noon + 10_000, Istanbul);
            var c = ReminderPlan.Plan("Misket", 49, Noon, 0, 0, Noon, Istanbul);
            Assert.That(ReminderPlan.Signature(a), Is.EqualTo(ReminderPlan.Signature(b)));
            Assert.That(ReminderPlan.Signature(a), Is.Not.EqualTo(ReminderPlan.Signature(c)));
        }
    }

    public sealed class AppearanceSettingsTests
    {
        [Test]
        public void ThemesMatchTheOriginalAppAndLegacyNamesMigrate()
        {
            Assert.That(AppTheme.All.Select(t => t.Name),
                Is.EqualTo(new[] { "Pamuk", "Bahçe", "Gece Masalı", "Şeftali Gün Batımı", "Lavanta Bulut" }));
            Assert.That(AppTheme.Normalize("rose"), Is.EqualTo("pamuk"));
            Assert.That(AppTheme.Normalize("sage"), Is.EqualTo("bahce"));
            Assert.That(AppTheme.Normalize("blue"), Is.EqualTo("lavanta"));
            Assert.That(AppTheme.Normalize("yok"), Is.EqualTo(AppTheme.Default));
            Assert.That(AppTheme.Normalize("gece"), Is.EqualTo("gece"));
        }

        [Test]
        public void AutomaticMusicFollowsTheClockAndNightTheme()
        {
            Assert.That(BackgroundMusic.Resolve(BackgroundMusic.Auto, 12, "pamuk"), Is.EqualTo("home-day"));
            Assert.That(BackgroundMusic.Resolve(BackgroundMusic.Auto, 21, "pamuk"), Is.EqualTo("home-night"));
            Assert.That(BackgroundMusic.Resolve(BackgroundMusic.Auto, 6, "bahce"), Is.EqualTo("home-night"));
            Assert.That(BackgroundMusic.Resolve(BackgroundMusic.Auto, 12, "gece"), Is.EqualTo("home-night"));
            Assert.That(BackgroundMusic.Resolve("games", 23, "gece"), Is.EqualTo("games"));
        }
    }
}
