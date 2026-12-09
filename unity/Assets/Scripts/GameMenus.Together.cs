using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    internal sealed partial class GameMenus
    {
        private const string TogetherKey = "unity-together";
        private const string DatePattern = "yyyy-MM-dd";
        private static readonly CultureInfo Turkish = CultureInfo.GetCultureInfo("tr-TR");
        private static readonly string[] TogetherTabs = { "Günün sorusu", "Planlarımız", "Günlük" };
        private static readonly string[] Moods =
            { "Mutlu", "Yorgun", "Özlem dolu", "Huzurlu", "Heyecanlı", "Endişeli", "Şakacı", "Keyifsiz" };
        private static readonly string[] PlanIdeas = { "Gün batımını izlemek", "Uzaktan film gecesi yapmak" };
        private string[] questions;

        [Serializable] private sealed class Plan { public string label; public bool done; }
        [Serializable] private sealed class DailyEntry { public string day, answer, mood; }
        [Serializable] private sealed class TogetherData
        {
            public List<Plan> plans = new();
            public List<DailyEntry> days = new();
            public string reunion;
        }

        private int togetherTab;
        private string questionDraft = "", planDraft = "";
        private string draftDate = "";

        private static DateTime IstanbulToday => DateTimeOffset.UtcNow.ToOffset(TimeSpan.FromHours(3)).Date;

        private static TogetherData ReadTogether()
        {
            var data = JsonUtility.FromJson<TogetherData>(PlayerPrefs.GetString(TogetherKey, "{}")) ?? new TogetherData();
            data.plans ??= new List<Plan>();
            data.days ??= new List<DailyEntry>();
            return data;
        }

        private static void SaveTogether(TogetherData data)
        {
            PlayerPrefs.SetString(TogetherKey, JsonUtility.ToJson(data));
            PlayerPrefs.Save();
        }

        private static DailyEntry GetDaily(TogetherData data, DateTime date)
        {
            var key = date.ToString(DatePattern, CultureInfo.InvariantCulture);
            return data.days.Find(day => day.day == key) ?? new DailyEntry { day = key };
        }

        private static void SaveDaily(TogetherData data, DailyEntry day)
        {
            data.days.RemoveAll(entry => entry.day == day.day);
            data.days.Insert(0, day);
            if (data.days.Count > 365) data.days.RemoveRange(365, data.days.Count - 365);
            SaveTogether(data);
        }

        private void ShowHouse()
        {
            var tabs = Pills(TogetherTabs, togetherTab, selected =>
            {
                togetherTab = selected;
                ReloadTogether();
            });
            tabs.name = "together-tabs";
            if (cloud?.SignedIn == true && cloud.Room != null)
                ListRow("users", "berry", "Ortak günlük", "Partnerinle birlikte yazdıklarınız", () => ShowSharedTogether(0));

            switch (togetherTab)
            {
                case 0: ShowDailyQuestion(); break;
                case 1: ShowPlans(); break;
                case 2: ShowHomeJournal(); break;
            }
        }

        private void ReloadTogether()
        {
            ResetContent();
            ShowHouse();
        }

        private void ShowDailyQuestion()
        {
            var today = IstanbulToday;
            var data = ReadTogether();
            var day = GetDaily(data, today);
            if (draftDate != day.day)
            {
                draftDate = day.day;
                questionDraft = "";
            }
            var card = Card(null, null, "menu-question-card");
            var stamp = Row(card, "menu-profile-row");
            var calendar = new VisualElement();
            calendar.AddToClassList("menu-square-icon");
            calendar.Add(Icon("calendar", "menu-round-glyph"));
            stamp.Add(calendar);
            var when = new VisualElement();
            when.Add(Text("GÜNÜN SORUSU", "menu-eyebrow"));
            when.Add(Text(today.ToString("d MMMM dddd", Turkish), "menu-list-detail"));
            stamp.Add(when);
            card.Add(Text(DailyQuestion(today), "menu-question"));
            var lockRow = Row(card, "menu-lock-row");
            lockRow.Add(Icon("lock", "menu-lock-glyph"));
            lockRow.Add(Text("Cevabın bu cihazda saklanır; ortak günlükte ikiniz de yazınca görünür.", "menu-list-detail"));
            if (!string.IsNullOrEmpty(day.answer))
            {
                card.Add(Text("Cevabın", "menu-section-title"));
                card.Add(Text(day.answer));
                return;
            }

            var field = new TextField { value = questionDraft, multiline = true, maxLength = 500 };
            field.textEdition.placeholder = "Aklından geçenleri yaz…";
            field.AddToClassList("menu-question-field");
            field.RegisterValueChangedCallback(evt => questionDraft = evt.newValue);
            card.Add(field);
            var save = IconButton("Cevabımı kilitle", "lock", () =>
            {
                day.answer = field.value.Trim();
                SaveDaily(data, day);
                questionDraft = "";
                ReloadTogether();
            });
            RequireText(field, save);
            card.Add(save);
        }

        private string DailyQuestion(DateTime day)
        {
            questions ??= Resources.Load<TextAsset>("DailyQuestions").text.Split(new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
            var daysSinceEpoch = (day - new DateTime(1970, 1, 1)).Days;
            var index = (daysSinceEpoch % questions.Length + questions.Length) % questions.Length;
            return questions[index];
        }

        private void ShowPlans()
        {
            var data = ReadTogether();
            var list = Card("Planlarımız", $"{data.plans.Count(p => p.done)} / {data.plans.Count} tamamlandı", "menu-card-sage");
            var field = new TextField("Yeni plan") { maxLength = 100, value = planDraft };
            field.RegisterValueChangedCallback(evt => planDraft = evt.newValue);
            list.Add(field);
            var add = ActionButton("Planı ekle", () =>
            {
                if (data.plans.Count >= 100) return;
                data.plans.Add(new Plan { label = field.value.Trim() });
                planDraft = "";
                SaveTogether(data);
                ReloadTogether();
            });
            RequireText(field, add);
            if (data.plans.Count >= 100)
            {
                field.SetEnabled(false);
                add.SetEnabled(false);
                list.Add(Text("Plan sınırı doldu."));
            }
            list.Add(add);

            if (data.plans.Count == 0)
            {
                var ideas = Card("Bir fikir seç");
                foreach (var idea in PlanIdeas)
                    ideas.Add(ActionButton(idea, () => { field.value = idea; field.Focus(); }, "menu-secondary"));
                return;
            }
            foreach (var plan in data.plans.OrderBy(p => p.done))
            {
                var item = Card(plan.label, plan.done ? "Tamamlandı" : "Bekliyor");
                item.Add(ActionButton(plan.done ? "Tekrar aç" : "Tamamlandı işaretle", () =>
                {
                    plan.done = !plan.done;
                    SaveTogether(data);
                    ReloadTogether();
                }, "menu-secondary"));
            }
        }

        private void ShowDailyEntry()
        {
            var data = ReadTogether();
            var today = IstanbulToday;
            var day = GetDaily(data, today);
            var reunion = Card("Bir sonraki kavuşma", null, "menu-card-sage");
            var dateText = Text(ReunionSummary(data.reunion, today));
            reunion.Add(dateText);
            var input = new TextField("Tarih (YYYY-AA-GG)") { maxLength = 10, value = data.reunion ?? "" };
            reunion.Add(input);
            var status = Text("", "menu-status");
            reunion.Add(ActionButton("Tarihi kaydet", () =>
            {
                var value = input.value.Trim();
                if (value.Length > 0 && !DateTime.TryParseExact(value, DatePattern, CultureInfo.InvariantCulture,
                    DateTimeStyles.None, out _))
                {
                    status.text = "Tarihi 2026-12-31 biçiminde yaz.";
                    return;
                }
                data.reunion = value;
                SaveTogether(data);
                dateText.text = ReunionSummary(value, today);
                status.text = value.Length == 0 ? "Tarih kaldırıldı." : "Tarih kaydedildi.";
            }));
            reunion.Add(status);

            var moods = Card("Bugün nasıl hissediyorsun?", null, "menu-card-berry");
            var grid = new VisualElement();
            grid.AddToClassList("menu-category-grid");
            moods.Add(grid);
            foreach (var mood in Moods)
                grid.Add(ActionButton(mood, () =>
                {
                    day.mood = mood;
                    SaveDaily(data, day);
                    ReloadTogether();
                }, day.mood == mood ? "menu-primary" : "menu-secondary"));

            var activity = data.days.Where(d => !string.IsNullOrEmpty(d.mood)).Take(7).ToArray();
            if (activity.Length > 0)
                Card("Son ruh hâlleri", string.Join("\n", activity.Select(d => $"{d.day} · {d.mood}")));
        }

        private static string ReunionSummary(string value, DateTime today)
        {
            if (!DateTime.TryParseExact(value, DatePattern, CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
                return "Bir tarih seçip geri sayımı başlat.";
            var remaining = (date - today).Days;
            var formatted = date.ToString("d MMMM yyyy", Turkish);
            return remaining switch
            {
                0 => $"{formatted} · Bugün",
                > 0 => $"{formatted} · {remaining} gün kaldı",
                _ => $"{formatted} · Tarih geçti"
            };
        }
    }
}
