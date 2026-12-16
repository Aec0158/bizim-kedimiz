using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Cats;
using BizimKedimiz.Data;
using BizimKedimiz.Editing;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    // İlerleme (eski "Kedimiz > Görevler"): Bugün kartı, partner serisi, deneyim/seviye, yıldızlar, ortak görevler,
    // kedinin büyümesi ve rozetler. Hepsi bakım kayıtlarından türetilir (Data/Progression.cs); yalnızca hangi
    // rozet/görev kutlamasının gösterildiği ev altında "progress/seen/{kişi}" olarak saklanır.
    internal sealed partial class GameMenus
    {
        private static readonly (string Id, string Label, string Icon)[] CareChips =
        {
            ("feed", "Besle", "coin"), ("pet", "Sev", "heartfill"), ("play", "Oyna", "yarn"), ("sleep", "Uyut", "moon")
        };

        private sealed class ProgressSnapshot
        {
            public long Now;
            public string PetName;
            public int CareCount;
            public Progression.Summary Summary;
            public Progression.Streak Streak;
            public Progression.Stage Stage;
            public Progression.TodayInput Today;
            public List<Progression.TodayItem> Items;
            public Dictionary<string, long> ReadyAt;
        }

        // ---------- Veri ----------

        private static long Millis(JToken token) =>
            token != null && (token.Type == JTokenType.Integer || token.Type == JTokenType.Float) ? (long)token : 0;

        private static string Str(JToken token) => token != null && token.Type == JTokenType.String ? (string)token : null;

        /// <summary>careLog kayıtlarını saf modele çevirir (web: actorUid yoksa actor adı kişi sayılır).</summary>
        private static List<Progression.CareEvent> CareEvents(JToken log) =>
            HouseJson.Entries(log).Select(e => e.Value as JObject).Where(e => e != null)
                .Select(e => new Progression.CareEvent(Str(e["id"]), Str(e["actorUid"]) ?? Str(e["uid"]) ?? Str(e["actor"]),
                    Str(e["action"]), Millis(e["at"])))
                .Where(e => e.At > 0).ToList();

        private string[] StreakMembers(JToken members)
        {
            var owner = Str(members?.Type == JTokenType.Object ? members["ownerUid"] : null);
            var partner = Str(members?.Type == JTokenType.Object ? members["partnerUid"] : null);
            if (owner == null && Shared) owner = HomeUser;
            if (partner == null && Shared) partner = partnerUid != HomeUser ? partnerUid : null;
            return new[] { owner, partner }.Where(id => !string.IsNullOrEmpty(id)).ToArray();
        }

        private ProgressSnapshot BuildProgress(JToken pet, JToken log, JToken houseCare, JToken members, long now,
            bool answered, bool partnerAnswered)
        {
            var events = CareEvents(log);
            var summary = Progression.Summarize(events, now);
            var count = Math.Max(summary.Total, pet?.Type == JTokenType.Object ? (int)Millis(pet["careCount"]) : 0);
            var ready = new Dictionary<string, long>();
            foreach (var (id, _, _) in CareChips)
            {
                var deadline = pet?.Type == JTokenType.Object && pet["actions"] is JObject actions ? Millis(actions[id]) : 0;
                // CareService: eski kayıtlarda besleme 60 dk beklerdi; yeni süre 15 dk.
                if (id == "feed" && deadline > 0 && Millis(pet["feedCooldownMs"]) != 900000) deadline -= 2700000;
                ready[id] = deadline;
            }
            var petName = Str(pet?.Type == JTokenType.Object ? pet["name"] : null) ?? "Misket";
            var streak = Progression.PartnerStreak(events, StreakMembers(members), now);
            long CareAt(string key) =>
                houseCare?.Type == JTokenType.Object && houseCare[key] is JObject entry ? Millis(entry["at"]) : 0;
            var input = new Progression.TodayInput
            {
                Now = now, PetName = petName,
                Needs = new Dictionary<string, int>
                {
                    ["hunger"] = CatBond.Need(pet, "hunger", now), ["joy"] = CatBond.Need(pet, "joy", now),
                    ["energy"] = CatBond.Need(pet, "energy", now)
                },
                ReadyAt = ready, WaterAt = CareAt("water"), LitterAt = CareAt("litter"), BowlAt = CareAt("bowl"),
                QuestionAnswered = answered, PartnerAnswered = partnerAnswered, Shared = Shared && streak.Ready,
                PartnerName = PartnerName, Summary = summary, Streak = streak, Me = HomeUser
            };
            return new ProgressSnapshot
            {
                Now = now, PetName = petName, CareCount = count, Summary = summary, Streak = streak,
                Stage = Progression.GrowthStage(count), Today = input, Items = Progression.Today(input), ReadyAt = ready
            };
        }

        private string questionScope;
        private float questionCheckedAt = -1000;
        private bool questionMine, questionPartner;

        private static bool Answered(JToken entry) => entry?.Type switch
        {
            JTokenType.String => !string.IsNullOrWhiteSpace((string)entry),
            JTokenType.Object => !string.IsNullOrWhiteSpace(Str(entry["answer"])),
            _ => false
        };

        /// <summary>Günün sorusu bugün cevaplandı mı? Ağ okuması dakikada bir yapılır.</summary>
        private async Task<(bool Mine, bool Partner)> QuestionState(bool force)
        {
            var today = IstanbulToday;
            var key = today.ToString(DatePattern, CultureInfo.InvariantCulture);
            var scope = HomePath + "|" + key;
            if (!force && scope == questionScope && Time.realtimeSinceStartup - questionCheckedAt < 60)
                return (questionMine, questionPartner);
            var mine = !string.IsNullOrWhiteSpace(GetDaily(ReadTogether(), today).answer);
            var partner = false;
            try
            {
                if (Shared && cloud?.SignedIn == true && !string.IsNullOrEmpty(cloud.Room))
                {
                    mine |= Answered(await cloud.DailyAnswer(key, cloud.UserId));
                    if (!string.IsNullOrEmpty(partnerUid)) partner = Answered(await cloud.DailyAnswer(key, partnerUid));
                }
            }
            catch (Exception error) { Debug.LogWarning("Günün sorusu okunamadı: " + error.Message); }
            (questionScope, questionCheckedAt, questionMine, questionPartner) = (scope, Time.realtimeSinceStartup, mine, partner);
            return (mine, partner);
        }

        // ---------- Görev eylemleri ----------

        private void RunTodayItem(Progression.TodayItem item)
        {
            SetTodaySheet(false);
            switch (item.Kind)
            {
                case "care":
                    OpenCare(item.Care);
                    break;
                case "house":
                    Close();
                    HomeToast(item.Care switch
                    {
                        "water" => "Su kabına dokun, tazele.",
                        "litter" => "Kum kabına dokun, temizle.",
                        _ => "Mama kabına dokun, yıka."
                    });
                    break;
                case "question":
                    togetherTab = 0;
                    Open(3);
                    break;
                default:
                    Open(5);
                    ShowQuests();
                    break;
            }
        }

        private void OpenCare(string care)
        {
            SetTodaySheet(false);
            Close();
            var hud = CatHud.Current;
            if (hud != null && hud.Ready) hud.ShowCareMenu(true);
            else HomeToast("Kedine dokunarak bakım seçeneklerini açabilirsin.");
        }

        // ---------- Görevler ve rozetler sayfası ----------

        private async void ShowQuests()
        {
            SettingsDetail("Görevler ve rozetler");
            var status = Text("İlerleme yükleniyor…", "menu-status");
            content.Add(status);
            ProgressSnapshot p;
            Ledger ledger;
            try
            {
                await EnsureHome();
                ledger = await LoadLedger();
                var pet = await HomeDb.Read(HomePath + "/pet");
                var houseCare = await HomeDb.Read(HomePath + "/houseCare");
                var (mine, partner) = await QuestionState(true);
                if (status.panel == null) return;
                p = BuildProgress(pet, ledger.Log, houseCare, ledger.Members, DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), mine, partner);
            }
            catch (Exception error)
            {
                if (status.panel != null) status.text = "İlerleme açılamadı. Bağlantını kontrol edip yeniden dene.";
                Debug.LogWarning("Görevler açılamadı: " + error.Message);
                return;
            }
            status.RemoveFromHierarchy();

            ShowJourney(p, ledger);
            ShowTodaySection(p);
            ShowStreakSection(p);
            ShowQuestSection(p, ledger);
            ShowGrowthSection(p, null);
            ShowBadgeSection(p);

            var help = new Foldout { text = "Yıldız ve deneyim nasıl kazanılır?", value = false };
            help.AddToClassList("menu-fold");
            help.Add(Text("Her bakım 5 yıldız ve 10 deneyim kazandırır. İkinizin aynı gün toplam üç bakım yaptığı her gün " +
                          "ortak görev tamamlanır: +20 yıldız ve +30 deneyim. Oyun rekorlarının her 20 puanı 1 yıldızdır; " +
                          "rekor başına en fazla 100. Her 100 deneyim bir seviye. Ödüller bakım kayıtlarından hesaplanır; " +
                          "aynı bakım iki kez sayılmaz, sayfayı yeniden açmak ödül eklemez."));
            content.Add(help);
            _ = CheckMilestones(p);
        }

        private void ShowJourney(ProgressSnapshot p, Ledger ledger)
        {
            var s = p.Summary;
            var hero = Card(null, null, "menu-hero-card");
            hero.Add(Text("ORTAK PATİ YOLCULUĞU", "menu-eyebrow"));
            var top = Row(hero, "menu-profile-row");
            var badge = new VisualElement();
            badge.AddToClassList("quest-level-badge");
            badge.Add(Text(s.Level.ToString(CultureInfo.InvariantCulture), "quest-level-number"));
            top.Add(badge);
            var copy = new VisualElement();
            copy.AddToClassList("menu-list-copy");
            copy.Add(Text($"Seviye {s.Level} · {p.Stage.Title}", "menu-list-title"));
            copy.Add(Text($"{s.Xp} deneyim · {p.CareCount} bakım · {s.TeamDays} ortak gün", "menu-list-detail"));
            top.Add(copy);
            hero.Add(new ProgressBar
            {
                lowValue = 0, highValue = Progression.XpPerLevel, value = s.Remainder,
                title = $"Seviye {s.Level + 1} için {Progression.XpPerLevel - s.Remainder} deneyim"
            });
            var chips = Row(hero, "menu-chip-row");
            chips.Add(Chip($"{ledger.Stars} yıldız", "star", "menu-chip-soft"));
            chips.Add(Chip($"{s.Xp} deneyim", "sparkle", "menu-chip-soft"));
            // Yıldızlar mağazadaki hesapla aynıdır (Ledger.Stars); sonraki yıldızla açılan eşya gösterilir.
            var next = ItemCatalog.All.Where(item => item.stars > ledger.Stars).OrderBy(item => item.stars).FirstOrDefault();
            if (next != null)
                hero.Add(new ProgressBar
                {
                    lowValue = 0, highValue = next.stars, value = ledger.Stars,
                    title = $"{next.title} için {next.stars - ledger.Stars} yıldız kaldı"
                });
            else hero.Add(Text("Yıldızla açılan bütün eşyalar açıldı.", "menu-list-detail"));
        }

        private void ShowTodaySection(ProgressSnapshot p)
        {
            Section("Bugün", "Günün yapılacakları", p.Items.Count == 0 ? "Hepsi tamam" : $"{p.Items.Count} küçük iş");
            var card = Card(null, null, "quest-today-card");
            card.Add(CareWaitRow(p, "quest-care-row", "quest-care-chip"));
            if (p.Items.Count == 0)
            {
                var done = Row(card, "quest-today-done");
                done.Add(Icon("check", "quest-today-done-icon"));
                var text = new VisualElement();
                text.AddToClassList("menu-list-copy");
                text.Add(Text("Bugün her şey tamam", "menu-list-title"));
                text.Add(Text($"{p.PetName} mutlu, siz de dinlenin.", "menu-list-detail"));
                done.Add(text);
                return;
            }
            foreach (var item in p.Items) card.Add(TodayRow(item, "quest-today"));
        }

        /// <summary>Besle/Sev/Oyna/Uyut: hazırsa dokununca bakım menüsü açılır, değilse kalan süre görünür.</summary>
        private VisualElement CareWaitRow(ProgressSnapshot p, string rowStyle, string chipStyle)
        {
            var row = Row(null, rowStyle);
            foreach (var (id, label, icon) in CareChips)
            {
                var wait = Math.Max(0, p.ReadyAt.TryGetValue(id, out var at) ? at - p.Now : 0);
                var chip = new Button(() => OpenCare(id)) { tooltip = wait > 0 ? $"{label} · {Progression.WaitLabel(wait)} sonra" : label };
                AddClasses(chip, chipStyle);
                chip.EnableInClassList(chipStyle + "-wait", wait > 0);
                chip.Add(Icon(icon, chipStyle + "-icon"));
                chip.Add(Text(label, chipStyle + "-label"));
                chip.Add(Text(wait > 0 ? Progression.WaitLabel(wait) : "Hazır", chipStyle + "-time"));
                chip.SetEnabled(wait == 0);
                row.Add(chip);
            }
            return row;
        }

        private VisualElement TodayRow(Progression.TodayItem item, string prefix)
        {
            var row = Row(null, prefix + "-item");
            row.AddToClassList(prefix + "-" + item.Kind);
            var badge = new VisualElement();
            badge.AddToClassList(prefix + "-badge");
            badge.Add(Icon(item.Icon, prefix + "-icon"));
            row.Add(badge);
            var copy = new VisualElement();
            copy.AddToClassList(prefix + "-copy");
            copy.Add(Text(item.Title, prefix + "-title"));
            copy.Add(Text(item.Detail, prefix + "-detail"));
            row.Add(copy);
            var action = new Button(() => RunTodayItem(item)) { text = item.Action };
            action.AddToClassList(prefix + "-action");
            row.Add(action);
            return row;
        }

        private void ShowStreakSection(ProgressSnapshot p)
        {
            var streak = p.Streak;
            Section("Partner serisi", $"{streak.Current} günlük seri", $"En uzun: {streak.Best} gün");
            var card = Card(null, null, "quest-streak-card");
            card.EnableInClassList("quest-streak-complete", streak.Complete);
            card.Add(Text("Her gün ikiniz de en az bir bakım yapın. Gün İstanbul saatiyle 00.00'da yenilenir.", "menu-list-detail"));
            if (!streak.Ready)
            {
                card.Add(Text("Ortak evinize partnerin katıldığında seri başlayacak.", "menu-copy"));
                return;
            }
            var people = Row(card, "quest-streak-people");
            foreach (var id in streak.Members)
            {
                var done = streak.DoneToday.Contains(id);
                var person = Row(people, done ? "quest-streak-person quest-streak-done" : "quest-streak-person");
                person.Add(Icon(done ? "check" : "timer", "quest-streak-person-icon"));
                var copy = new VisualElement();
                copy.AddToClassList("menu-list-copy");
                copy.Add(Text(id == HomeUser ? "Sen" : NameOf(id, "Partnerin"), "menu-list-title"));
                copy.Add(Text(done ? "Bugün tamam" : "Bakım bekliyor", "menu-list-detail"));
                person.Add(copy);
            }
            var week = Row(card, "quest-streak-week");
            foreach (var day in streak.Week)
            {
                var cell = Row(week, day.Complete ? "quest-streak-day quest-streak-day-done" : "quest-streak-day");
                cell.Add(Text(Progression.DateOf(day.Day).ToString("ddd", Turkish), "quest-streak-day-name"));
                if (day.Complete) cell.Add(Icon("check", "quest-streak-day-icon"));
                else cell.Add(Text(day.Count > 0 ? "1/2" : "—", "quest-streak-day-mark"));
            }
        }

        private void ShowQuestSection(ProgressSnapshot p, Ledger ledger)
        {
            var quests = Progression.Quests(p.Summary,
                Progression.WaterFresh(p.Today.WaterAt, p.Now), Progression.LitterFresh(p.Today.LitterAt, p.Now), ledger.PairedGames);
            Section("Ortak görevler", "Görevler", $"{quests.Count(q => q.Done)}/{quests.Length} tamam");
            foreach (var quest in quests)
            {
                var card = Card(null, null, "quest-card");
                card.EnableInClassList("quest-card-done", quest.Done);
                var head = Row(card, "quest-card-head");
                if (quest.Done) head.Add(Icon("check", "quest-card-check"));
                head.Add(Text(quest.Title, "quest-card-title"));
                head.Add(Text($"{quest.Value}/{quest.Max}", "quest-card-count"));
                card.Add(Text(quest.Detail, "menu-list-detail"));
                card.Add(new ProgressBar { lowValue = 0, highValue = quest.Max, value = quest.Value, title = quest.Done ? "Tamamlandı" : "" });
                card.Add(Text(quest.Reward, "quest-card-reward"));
                if (quest.Id == "arcade" && !quest.Done)
                    card.Add(ActionButton("Oyun oyna", () => Open(1), "menu-secondary"));
            }
        }

        /// <summary>Yavru → Genç → Yetişkin. <paramref name="after"/> verilirse kart onun hemen altına yerleşir.</summary>
        private void ShowGrowthSection(ProgressSnapshot p, VisualElement after)
        {
            var stage = p.Stage;
            var card = Card(after == null ? null : "Büyüme", null, "quest-growth-card");
            if (after == null)
            {
                card.RemoveFromHierarchy();
                Section("Kedinin büyümesi", stage.Title, $"{p.CareCount} bakım");
                content.Add(card);
            }
            else if (after.parent != null)
            {
                card.RemoveFromHierarchy();
                after.parent.Insert(after.parent.IndexOf(after) + 1, card);
            }
            var steps = Row(card, "quest-growth-steps");
            foreach (var (count, title, note) in new[] { (0, "Yavru", "İlk gün"), (Progression.YoungAt, "Genç", $"{Progression.YoungAt} bakım"),
                         (Progression.AdultAt, "Yetişkin", $"{Progression.AdultAt} bakım") })
            {
                var reached = p.CareCount >= count;
                var step = Row(steps, reached ? "quest-growth-step quest-growth-reached" : "quest-growth-step");
                var dot = new VisualElement();
                dot.AddToClassList("quest-growth-dot");
                if (reached) dot.Add(Icon("check", "quest-growth-check"));
                else dot.Add(Text(count.ToString(CultureInfo.InvariantCulture), "quest-growth-number"));
                step.Add(dot);
                step.Add(Text(title, "quest-growth-title"));
                step.Add(Text(note, "quest-growth-note"));
            }
            card.Add(Text(stage.NextAt is { } nextAt
                ? $"{p.PetName} şu an {stage.Title.ToLower(Turkish)}. {stage.NextTitle} olmasına {nextAt - p.CareCount} bakım kaldı."
                : $"{p.PetName} yetişkin oldu. Birlikte {p.CareCount} bakım yaptınız.", "menu-list-detail"));
        }

        private void ShowBadgeSection(ProgressSnapshot p)
        {
            var badges = Progression.Badges(p.Summary);
            Section("Rozet koleksiyonu", "Rozetler", $"{badges.Count(b => b.Earned)}/{badges.Length}");
            var grid = Row(content, "quest-badge-grid");
            var tints = new[] { "berry", "sage", "honey", "lilac" };
            for (var i = 0; i < badges.Length; i++)
            {
                var badge = badges[i];
                var tile = Row(grid, badge.Earned ? "quest-badge quest-badge-earned" : "quest-badge quest-badge-locked");
                var round = new VisualElement();
                round.AddToClassList("menu-round-icon");
                round.AddToClassList("tint-" + (badge.Earned ? tints[i % tints.Length] : "sky"));
                round.Add(Icon(badge.Earned ? badge.Icon : "lock", "menu-round-glyph"));
                tile.Add(round);
                tile.Add(Text(badge.Title, "quest-badge-title"));
                tile.Add(Text(badge.Earned ? "Kazanıldı" : badge.Detail, "quest-badge-detail"));
            }
        }

        // ---------- Kedimiz sayfası: büyüme kartı ----------

        private void ShowCatGrowth(VisualElement after, JToken pet, JToken log)
        {
            var p = BuildProgress(pet, log, null, null, DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), true, true);
            ShowGrowthSection(p, after);
        }

        // ---------- Ana ekran: Bugün çipi, seri çipi ve açılır Bugün sayfası ----------

        private VisualElement progressPills, todaySheet, todayList;
        private Label todayCountLabel, streakLabel;
        private Button streakPill;
        private ProgressSnapshot lastProgress;
        private bool todayOpen, progressLoading;
        private string growthScope;
        private JToken cachedMembers;
        private string membersScope;

        private void BuildProgressHud(VisualElement root)
        {
            progressPills = new VisualElement { name = "home-progress-pills" };
            progressPills.AddToClassList("home-progress-pills");
            // Kartın kendisi bakım menüsünü açar; çiplere dokunmak oraya ulaşmasın.
            progressPills.RegisterCallback<ClickEvent>(evt => evt.StopPropagation());
            var today = new Button(() => SetTodaySheet(!todayOpen)) { tooltip = "Bugün yapılacaklar" };
            today.AddToClassList("home-pill");
            today.Add(Icon("calendar", "home-pill-icon"));
            var todayText = new Label("Bugün");
            todayText.AddToClassList("home-pill-label");
            today.Add(todayText);
            todayCountLabel = new Label("");
            todayCountLabel.AddToClassList("home-pill-count");
            today.Add(todayCountLabel);
            progressPills.Add(today);
            streakPill = new Button(() =>
            {
                SetTodaySheet(false);
                Open(5);
                ShowQuests();
            }) { tooltip = "Partner serisi" };
            streakPill.AddToClassList("home-pill");
            streakPill.Add(Icon("trend", "home-pill-icon"));
            streakLabel = new Label("");
            streakLabel.AddToClassList("home-pill-label");
            streakPill.Add(streakLabel);
            streakPill.style.display = DisplayStyle.None;
            progressPills.Add(streakPill);
            homeCard.Add(progressPills);

            todaySheet = new VisualElement { name = "today-sheet" };
            todaySheet.AddToClassList("today-sheet");
            todaySheet.style.display = DisplayStyle.None;
            var head = new VisualElement();
            head.AddToClassList("today-sheet-head");
            var title = new Label("Bugün");
            title.AddToClassList("today-sheet-heading");
            head.Add(title);
            var close = new Button(() => SetTodaySheet(false)) { tooltip = "Kapat" };
            close.AddToClassList("today-sheet-close");
            close.Add(Icon("close", "today-sheet-close-icon"));
            head.Add(close);
            todaySheet.Add(head);
            todayList = new VisualElement();
            todaySheet.Add(todayList);
            var more = new Button(() =>
            {
                SetTodaySheet(false);
                Open(5);
                ShowQuests();
            }) { text = "Görevler ve rozetler" };
            more.AddToClassList("today-sheet-more");
            todaySheet.Add(more);
            root.Add(todaySheet);

            house.pointerBlockers.Add(BlocksProgress);
            todaySheet.schedule.Execute(() =>
            {
                if (todayOpen && (homeCard.resolvedStyle.display == DisplayStyle.None || IsOpen)) SetTodaySheet(false);
            }).Every(300);
        }

        private bool BlocksProgress(Vector2 screen)
        {
            if (progressPills?.panel == null || IsOpen) return false;
            var point = RuntimePanelUtils.ScreenToPanel(progressPills.panel, new Vector2(screen.x, Screen.height - screen.y));
            if (homeCard.resolvedStyle.display != DisplayStyle.None && progressPills.worldBound.Contains(point)) return true;
            return todayOpen && todaySheet.worldBound.Contains(point);
        }

        private void SetTodaySheet(bool open)
        {
            if (todaySheet == null) return;
            todayOpen = open;
            if (open)
            {
                // Kedi kartının ve çiplerin hemen altında açılır.
                var top = progressPills.worldBound.yMax;
                todaySheet.style.top = float.IsFinite(top) && top > 0 ? top + 8 : 200;
                FillTodaySheet();
                _ = RefreshHome();
            }
            todaySheet.style.display = open ? DisplayStyle.Flex : DisplayStyle.None;
        }

        private void FillTodaySheet()
        {
            if (todayList == null) return;
            todayList.Clear();
            var p = lastProgress;
            if (p == null)
            {
                todayList.Add(SheetText("Yükleniyor…", "today-sheet-empty"));
                return;
            }
            todayList.Add(CareWaitRow(p, "today-care-row", "today-care-chip"));
            if (p.Items.Count == 0)
                todayList.Add(SheetText($"Bugün her şey tamam. {p.PetName} mutlu, siz de dinlenin.", "today-sheet-empty"));
            foreach (var item in p.Items.Take(4)) todayList.Add(TodayRow(item, "today-sheet"));
            if (p.Streak.Ready)
                todayList.Add(SheetText(p.Streak.Complete
                    ? $"Seri: {p.Streak.Current} gün · bugün tamam"
                    : $"Seri: {p.Streak.Current} gün · bugün {p.Streak.DoneToday.Count}/2", "today-sheet-streak"));
        }

        private static Label SheetText(string text, string style)
        {
            var label = new Label(text) { enableRichText = false };
            label.AddToClassList(style);
            return label;
        }

        /// <summary>RefreshHome'dan çağrılır: çipleri, açık Bugün sayfasını ve kedinin boyunu günceller.</summary>
        private async Task RefreshProgress(JToken pet, JToken log, JToken houseCare, long now)
        {
            if (progressLoading || progressPills == null) return;
            progressLoading = true;
            try
            {
                var scope = HomePath + "|" + partnerUid;
                if (membersScope != scope)
                {
                    cachedMembers = await HomeDb.Read(HomePath + "/members");
                    membersScope = scope;
                }
                var (mine, partner) = await QuestionState(false);
                if (progressPills.panel == null) return;
                var p = BuildProgress(pet, log, houseCare, cachedMembers, now, mine, partner);
                lastProgress = p;
                todayCountLabel.text = p.Items.Count == 0 ? "" : p.Items.Count.ToString(CultureInfo.InvariantCulture);
                todayCountLabel.style.display = p.Items.Count == 0 ? DisplayStyle.None : DisplayStyle.Flex;
                streakPill.style.display = p.Streak.Ready ? DisplayStyle.Flex : DisplayStyle.None;
                streakLabel.text = $"{p.Streak.Current} gün";
                streakPill.EnableInClassList("home-pill-done", p.Streak.Complete);
                if (todayOpen) FillTodaySheet();

                // Büyüme: ilk açılışta ve ev değişince hemen, sonra aşama atladıkça yavaşça.
                var cat = house != null ? house.cat : null;
                if (cat != null)
                {
                    var growScope = HomePath;
                    cat.SetGrowth(p.Stage.Scale, growthScope != growScope);
                    growthScope = growScope;
                }
                await CheckMilestones(p);
            }
            catch (Exception error) { Debug.LogWarning("İlerleme güncellenemedi: " + error.Message); }
            finally { progressLoading = false; }
        }

        // ---------- Kutlamalar: yeni rozet, tamamlanan günlük görev, büyüme ----------

        private string seenScope;
        private JObject seen;
        private bool checkingMilestones;

        private async Task CheckMilestones(ProgressSnapshot p)
        {
            if (checkingMilestones) return;
            checkingMilestones = true;
            try
            {
                var scope = HomePath + "|" + HomeUser;
                var path = $"progress/seen/{HomeUser}";
                if (seenScope != scope || seen == null)
                {
                    seen = await HomeDb.Read($"{HomePath}/{path}") as JObject ?? new JObject();
                    seenScope = scope;
                }
                // İlk kez: önceden kazanılanlar sessizce işaretlenir, eski rozetler için toast yağmuru olmaz.
                var first = seen["seeded"] == null;
                var patch = new Dictionary<string, object>();
                var messages = new List<string>();
                if (seen["badges"] is not JObject badges) seen["badges"] = badges = new JObject();
                foreach (var badge in Progression.Badges(p.Summary).Where(b => b.Earned && badges[b.Id] == null))
                {
                    badges[badge.Id] = p.Now;
                    patch[$"{path}/badges/{badge.Id}"] = p.Now;
                    messages.Add($"Yeni rozet: {badge.Title}!");
                }
                var day = Progression.DayOf(p.Now).ToString(CultureInfo.InvariantCulture);
                if (p.Summary.DailyComplete && Str(seen["quest"]) != day)
                {
                    seen["quest"] = day;
                    patch[$"{path}/quest"] = day;
                    messages.Add("İki el, bir pati tamam! +30 deneyim · +20 yıldız");
                }
                if (Str(seen["stage"]) != p.Stage.Id)
                {
                    var grew = Str(seen["stage"]) != null && p.Stage.Id != "kitten";
                    seen["stage"] = p.Stage.Id;
                    patch[$"{path}/stage"] = p.Stage.Id;
                    if (grew) messages.Add($"{p.PetName} büyüdü: artık {p.Stage.Title.ToLower(Turkish)}!");
                }
                if (first)
                {
                    seen["seeded"] = true;
                    patch[$"{path}/seeded"] = true;
                }
                if (patch.Count == 0) return;
                if (!first) CelebrateInOrder(messages);
                try { await HomeDb.Update(HomePath, patch); }
                catch (Exception error) { Debug.LogWarning("Kutlama kaydı yazılamadı: " + error.Message); }
            }
            catch (Exception error) { Debug.LogWarning("Rozetler denetlenemedi: " + error.Message); }
            finally { checkingMilestones = false; }
        }

        private void CelebrateInOrder(IReadOnlyList<string> messages)
        {
            for (var i = 0; i < messages.Count; i++)
            {
                var text = messages[i];
                if (i == 0) HomeToast(text);
                else homeCard?.schedule.Execute(() => HomeToast(text)).StartingIn(2600 * i);
            }
        }

        private void DisposeProgressHud()
        {
            if (house != null) house.pointerBlockers.Remove(BlocksProgress);
            todaySheet?.RemoveFromHierarchy();
            progressPills?.RemoveFromHierarchy();
        }
    }
}
