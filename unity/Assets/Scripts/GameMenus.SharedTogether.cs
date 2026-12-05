using System;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Data;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    internal sealed partial class GameMenus
    {
        private async void ShowSharedTogether(int tab)
        {
            ResetContent();
            content.Add(ActionButton("Cihazdaki günlüğe dön", ReloadTogether, "menu-secondary"));
            var choices = new VisualElement();
            choices.AddToClassList("menu-row");
            content.Add(choices);
            for (var i = 0; i < TogetherTabs.Length; i++)
            {
                var picked = i;
                choices.Add(ActionButton(TogetherTabs[i], () => ShowSharedTogether(picked),
                    tab == i ? "menu-primary" : "menu-secondary"));
            }
            var panel = Card("Ortak günlük", null, "menu-card-sage");
            var status = Text("Ortak ev yükleniyor…", "menu-status");
            panel.Add(status);
            try
            {
                var owner = await cloud.Owner();
                if (panel.panel == null) return;
                if (owner == null)
                {
                    status.text = "Ortak günlük ev sahibi onayından sonra açılır.";
                    return;
                }
                var partner = owner == cloud.UserId ? (string)await cloud.Partner() : owner;
                if (panel.panel == null) return;
                status.text = "";
                var today = IstanbulToday;
                var key = today.ToString(DatePattern, CultureInfo.InvariantCulture);
                switch (tab)
                {
                    case 0: await ShowSharedQuestion(panel, status, today, key, partner); break;
                    case 1: await ShowSharedPlans(panel, status); break;
                    case 2: await ShowSharedDaily(panel, status, today, key, partner); break;
                }
            }
            catch (OperationCanceledException) { }
            catch (Exception error) { status.text = error.Message; }
        }

        private async Task ShowSharedQuestion(VisualElement panel, Label status, DateTime today, string key, string partner)
        {
            var mine = (string)await cloud.DailyAnswer(key, cloud.UserId);
            if (panel.panel == null) return;
            panel.Add(Text(DailyQuestion(today), "menu-card-title"));
            panel.Add(Text("Cevaplarınızı ikiniz de yazınca görebilirsiniz."));
            if (mine == null)
            {
                var field = new TextField("Cevabın") { maxLength = 500, multiline = true };
                panel.Add(field);
                CloudButton(panel, "Cevabımı kaydet", status, async () =>
                {
                    var answer = field.value.Trim();
                    if (answer.Length == 0) throw new InvalidOperationException("Cevabını yaz.");
                    await cloud.SaveDailyAnswer(key, answer);
                    if (panel.panel != null) ShowSharedTogether(0);
                });
                return;
            }
            panel.Add(Text("Cevabın", "menu-section-title"));
            panel.Add(Text(mine));
            var other = partner == null ? null : (string)await cloud.DailyAnswer(key, partner);
            if (panel.panel == null) return;
            if (other != null)
            {
                panel.Add(Text("Partnerinin cevabı", "menu-section-title"));
                panel.Add(Text(other));
            }
            else
            {
                panel.Add(Text("Partnerinin cevabı bekleniyor."));
                panel.Add(ActionButton("Yenile", () => ShowSharedTogether(0), "menu-secondary"));
            }
        }

        private async Task ShowSharedPlans(VisualElement panel, Label status)
        {
            var plans = HouseJson.Entries(await cloud.Plans()).OrderBy(p => (bool?)p.Value["done"] ?? false).ToArray();
            if (panel.panel == null) return;
            panel.Add(Text($"{plans.Count(p => (bool)p.Value["done"])} / {plans.Length} plan tamamlandı"));
            var field = new TextField("Birlikte ne yapalım?") { maxLength = 100 };
            panel.Add(field);
            CloudButton(panel, "Ortak plan ekle", status, async () =>
            {
                var description = field.value.Trim();
                if (description.Length == 0) throw new InvalidOperationException("Bir plan yaz.");
                await cloud.AddPlan(description);
                if (panel.panel != null) ShowSharedTogether(1);
            });
            foreach (var plan in plans)
            {
                var done = (bool)plan.Value["done"];
                var card = Card((string)plan.Value["text"], done ? "Tamamlandı" : "Bekliyor");
                var taskStatus = Text("", "menu-status");
                card.Add(taskStatus);
                CloudButton(card, done ? "Tekrar aç" : "Tamamlandı işaretle", taskStatus, async () =>
                {
                    await cloud.TogglePlan(plan.Key, !done);
                    if (card.panel != null) ShowSharedTogether(1);
                }, "menu-secondary");
            }
        }

        private async Task ShowSharedDaily(VisualElement panel, Label status, DateTime today, string key, string partner)
        {
            var date = (string)await cloud.Reunion();
            var moods = await cloud.Moods(key);
            if (panel.panel == null) return;
            panel.Add(Text("Kavuşma", "menu-card-title"));
            panel.Add(Text(ReunionSummary(date, today)));
            var input = new TextField("Tarih (YYYY-AA-GG)") { maxLength = 10, value = date ?? "" };
            panel.Add(input);
            CloudButton(panel, "Ortak tarihi kaydet", status, async () =>
            {
                var value = input.value.Trim();
                if (value.Length > 0 && !DateTime.TryParseExact(value, DatePattern, CultureInfo.InvariantCulture, DateTimeStyles.None, out _))
                    throw new InvalidOperationException("Tarihi 2026-12-31 biçiminde yaz.");
                await cloud.SetReunion(value.Length == 0 ? null : value);
                if (panel.panel != null) ShowSharedTogether(2);
            });
            var moodCard = Card("Bugün nasıl hissediyorsun?", null, "menu-card-berry");
            var moodStatus = Text("", "menu-status");
            moodCard.Add(moodStatus);
            var grid = new VisualElement();
            grid.AddToClassList("menu-category-grid");
            moodCard.Add(grid);
            foreach (var mood in Moods)
                CloudButton(grid, mood, moodStatus, async () =>
                {
                    await cloud.SetMood(key, mood);
                    if (moodCard.panel != null) ShowSharedTogether(2);
                }, (string)moods?[cloud.UserId] == mood ? "menu-primary" : "menu-secondary");
            if (partner != null && (string)moods?[partner] is string other)
                moodCard.Add(Text($"Partnerin bugün {other.ToLower(Turkish)} hissediyor."));
        }
    }
}
