using System;
using System.Collections.Generic;
using System.Linq;
using BizimKedimiz.Data;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    internal sealed partial class GameMenus
    {
        private static readonly (string Id, string Title, string Instructions)[] ArcadeGames =
        {
            ("stack", "Pati kulesi", "Hareketli tuğlayı kulenin üstüne hizala."),
            ("catch", "Oyuncağı yakala", "Yer değiştiren oyuncağa dokun."),
            ("memory", "Pati hafızası", "Aynı kartlardan çiftler oluştur."),
            ("number", "Pati sıralaması", "Sayıları küçükten büyüğe seç.")
        };
        private static readonly (string Name, int Seconds, int Pairs, int Multiplier, float Speed, float Tolerance)[] Challenges =
        {
            ("Kolay", 30, 4, 1, 20, 2),
            ("Orta", 25, 6, 2, 30, 1.2f),
            ("Zor", 20, 8, 3, 42, .6f)
        };

        [Serializable] private sealed class Scores { public List<Result> rounds = new(); }
        [Serializable] private sealed class Result
        {
            public string game;
            public int level, score;
            public bool won;
        }

        private const string ScoresKey = "unity-arcade-history";
        private int difficulty = 1;

        private static readonly string[] LiveIcons = { "grid", "stack", "yarn" };
        private static readonly string[] LiveTints = { "sage", "berry", "honey" };
        private static readonly string[] ArcadeTints = { "sky", "berry", "lilac", "honey" };
        private int gamesTab;

        private void ShowGames()
        {
            Pills(new[] { "Oyunlar", "Gelişim" }, gamesTab, picked =>
            {
                gamesTab = picked;
                ResetContent();
                ShowGames();
            }, new[] { "gamepad", "trend" });
            if (gamesTab == 1)
            {
                ShowGameProgress();
                return;
            }

            var together = Card(null, null, "menu-together-card");
            var top = Row(together, "menu-together-head");
            top.Add(Avatar("P", "menu-avatar-soft"));
            var copy = new VisualElement();
            copy.AddToClassList("menu-together-copy");
            copy.Add(Text("BİRLİKTE OYNA", "menu-eyebrow"));
            copy.Add(Text("Birlikte oyna", "menu-together-title"));
            var connected = cloud?.SignedIn == true && cloud.Room != null;
            copy.Add(Text(connected ? "Ortak evdesiniz · davet gönderebilirsin" : "Ortak ev kurunca davet gönderebilirsin.",
                "menu-list-detail"));
            top.Add(copy);
            for (var i = 0; i < LiveGames.Length; i++)
            {
                var game = LiveGames[i];
                var row = Row(together, "menu-live-row");
                var tile = new VisualElement();
                tile.AddToClassList("menu-live-icon");
                tile.AddToClassList("tint-" + LiveTints[i]);
                tile.Add(Icon(LiveIcons[i], "menu-live-glyph"));
                row.Add(tile);
                var text = new VisualElement();
                text.AddToClassList("menu-list-copy");
                text.Add(Text(game.Title, "menu-list-title"));
                text.Add(Text(game.Description, "menu-list-detail"));
                row.Add(text);
                row.Add(ActionButton(connected ? "Davet et" : "Ortak ev", ShowLiveLobby, "menu-outline"));
            }

            Section("Tek başına", "Tek başına", "En iyi skorlar cihazında");
            var levels = new VisualElement();
            levels.AddToClassList("menu-segment-box");
            levels.Add(Text("Zorluk seviyesi", "menu-segment-label"));
            content.Add(levels);
            Pills(Challenges.Select(c => c.Name).ToArray(), difficulty, picked =>
            {
                difficulty = picked;
                ResetContent();
                ShowGames();
            }, null, levels);

            var challenge = Challenges[difficulty];
            var grid = Row(content, "menu-game-cards");
            for (var i = 0; i < ArcadeGames.Length; i++)
            {
                var game = ArcadeGames[i];
                var best = BestScore(game.Id, difficulty);
                var card = new VisualElement();
                card.AddToClassList("menu-game-card");
                var badge = new VisualElement();
                badge.AddToClassList("menu-game-badge");
                badge.AddToClassList("tint-" + ArcadeTints[i]);
                badge.Add(Art("game-" + game.Id, "menu-game-art"));
                card.Add(badge);
                card.Add(Text(game.Title, "menu-game-title"));
                card.Add(Text(game.Instructions, "menu-game-copy"));
                card.Add(Chip(game.Id == "stack" ? "Süresiz" : $"{challenge.Seconds} sn", null, "menu-chip-soft"));
                var start = IconButton("Oyna", "play", () => StartArcade(game, difficulty));
                start.name = "arcade-start-" + game.Id;
                start.AddToClassList("menu-play");
                card.Add(start);
                card.Add(Text($"En iyi: Sen {best?.ToString() ?? "—"}", "menu-game-best"));
                grid.Add(card);
            }
        }

        private void ShowGameProgress()
        {
            var scores = JsonUtility.FromJson<Scores>(PlayerPrefs.GetString(ScoresKey, "{}")) ?? new Scores();
            scores.rounds ??= new List<Result>();
            var summary = Card(null, null, "menu-hero-card");
            summary.Add(Text("GELİŞİM", "menu-eyebrow"));
            summary.Add(Text($"{scores.rounds.Count} oyun oynandı", "menu-card-title"));
            summary.Add(Text($"{scores.rounds.Count(r => r.won)} tamamlanan tur · en yüksek {(scores.rounds.Count == 0 ? 0 : scores.rounds.Max(r => r.score))} puan"));
            for (var i = 0; i < ArcadeGames.Length; i++)
            {
                var game = ArcadeGames[i];
                var card = Card();
                var head = Row(card, "menu-progress-head");
                var badge = new VisualElement();
                badge.AddToClassList("menu-game-badge-small");
                badge.AddToClassList("tint-" + ArcadeTints[i]);
                badge.Add(Art("game-" + game.Id, "menu-game-art"));
                head.Add(badge);
                head.Add(Text(game.Title, "menu-list-title"));
                var chips = Row(card, "menu-chip-row");
                for (var level = 0; level < Challenges.Length; level++)
                    chips.Add(Chip($"{Challenges[level].Name} · {BestScore(game.Id, level)?.ToString() ?? "—"}", "trophy", "menu-chip-soft"));
                var recent = scores.rounds.Where(r => r.game == game.Id).Take(6).Select(r => r.score.ToString()).ToArray();
                card.Add(Text(recent.Length == 0 ? "Henüz oynanmadı." : "Son oyunlar: " + string.Join(" · ", recent), "menu-list-detail"));
            }
        }

        private static string RecordKey(string game, int level) => $"unity-arcade-best-{game}-{level}";

        private static int? BestScore(string game, int level)
        {
            var key = RecordKey(game, level);
            return PlayerPrefs.HasKey(key) ? PlayerPrefs.GetInt(key) : null;
        }

        private void StartArcade((string Id, string Title, string Instructions) game, int level)
        {
            ResetContent();
            HideHeading();
            SetImmersive(true);
            var challenge = Challenges[level];
            var index = Array.FindIndex(ArcadeGames, g => g.Id == game.Id);

            var bar = Row(content, "arcade-topbar");
            var badge = new VisualElement();
            badge.AddToClassList("arcade-title-badge");
            badge.AddToClassList("tint-" + ArcadeTints[Math.Max(0, index)]);
            badge.Add(Art("game-" + game.Id, "menu-game-art"));
            bar.Add(badge);
            bar.Add(Text(game.Title, "arcade-title"));
            var quit = IconButton("Çık", "close", () =>
            {
                ResetContent();
                ShowGames();
            }, "arcade-quit");
            quit.name = "arcade-quit";
            bar.Add(quit);

            var best = BestScore(game.Id, level);
            var versus = new VisualElement();
            versus.AddToClassList("arcade-versus");
            content.Add(versus);
            var players = Row(versus, "arcade-versus-row");
            var me = Row(players, "arcade-player");
            me.Add(Avatar(ProfileInitial(), "arcade-avatar"));
            var meCopy = new VisualElement();
            meCopy.Add(Text("Sen · Rekor", "arcade-player-name"));
            meCopy.Add(Text(best?.ToString() ?? "—", "arcade-player-score"));
            me.Add(meCopy);
            var middle = new VisualElement();
            middle.AddToClassList("arcade-versus-middle");
            middle.Add(Icon("trophy", "arcade-trophy"));
            middle.Add(Chip(challenge.Name, null, "menu-chip-soft"));
            players.Add(middle);
            var last = JsonUtility.FromJson<Scores>(PlayerPrefs.GetString(ScoresKey, "{}"))?.rounds?
                .FirstOrDefault(r => r.game == game.Id && r.level == level);
            var them = Row(players, "arcade-player arcade-player-right");
            var themCopy = new VisualElement();
            themCopy.AddToClassList("arcade-player-copy");
            themCopy.Add(Text("Son oyun", "arcade-player-name"));
            themCopy.Add(Text(last?.score.ToString() ?? "—", "arcade-player-score"));
            them.Add(themCopy);
            them.Add(Avatar("?", "arcade-avatar arcade-avatar-soft"));
            var track = new VisualElement();
            track.AddToClassList("arcade-progress");
            var fill = new VisualElement();
            fill.AddToClassList("arcade-progress-fill");
            track.Add(fill);
            versus.Add(track);
            versus.Add(Text(best.HasValue ? $"Rekor {best}" : "İlk rekorunu kur!", "arcade-progress-note"));

            var chips = Row(content, "arcade-chips");
            chips.Add(Chip(challenge.Name, "paw", "arcade-chip"));
            var time = Chip(game.Id == "stack" ? "Süresiz" : $"{challenge.Seconds} sn", "timer", "arcade-chip arcade-chip-timer");
            chips.Add(time);
            Label extra = null;
            if (game.Id is "memory" or "number" or "catch")
            {
                var chip = Chip("", "star", "arcade-chip");
                extra = chip.Q<Label>();
                chips.Add(chip);
            }
            var hint = Text(game.Id == "stack" ? "Süre sınırı yok" : game.Instructions, "arcade-hint");
            content.Add(hint);

            var frame = new VisualElement { name = "arcade-round" };
            frame.AddToClassList("arcade-stage");
            frame.AddToClassList("arcade-stage-" + game.Id);
            content.Add(frame);
            var hud = new ArcadeHud(time.Q<Label>(), extra, fill, best ?? 0, hint);
            var round = new ArcadeRound(frame, game, challenge, hud,
                (score, won) => ShowArcadeResult(frame, game, level, score, won));
            round.Build();
        }

        private sealed class ArcadeHud
        {
            public readonly Label Time, Extra, Hint;
            public readonly VisualElement Progress;
            public readonly int Best;

            public ArcadeHud(Label time, Label extra, VisualElement progress, int best, Label hint)
            {
                Time = time;
                Extra = extra;
                Progress = progress;
                Best = best;
                Hint = hint;
            }
        }

        private void ShowArcadeResult(VisualElement frame, (string Id, string Title, string Instructions) game, int level, int score, bool won)
        {
            var scores = JsonUtility.FromJson<Scores>(PlayerPrefs.GetString(ScoresKey, "{}")) ?? new Scores();
            scores.rounds ??= new List<Result>();
            scores.rounds.Insert(0, new Result { game = game.Id, level = level, score = score, won = won });
            if (scores.rounds.Count > 128) scores.rounds.RemoveRange(128, scores.rounds.Count - 128);
            var previous = BestScore(game.Id, level);
            var record = score > 0 && (!previous.HasValue || score > previous.Value);
            if (!previous.HasValue || score > previous.Value)
                PlayerPrefs.SetInt(RecordKey(game.Id, level), score);
            PlayerPrefs.SetString(ScoresKey, JsonUtility.ToJson(scores));
            PlayerPrefs.Save();

            content.Q("arcade-controls")?.RemoveFromHierarchy();
            var timer = content.Q(className: "arcade-chip-timer")?.Q<Label>();
            if (timer != null) timer.text = "Bitti";
            frame.Clear();
            frame.AddToClassList("arcade-stage-result");
            frame.Add(Text(won ? "Oyun tamamlandı" : game.Id == "stack" ? "Kule devrildi" : "Süre doldu", "arcade-result-title"));
            frame.Add(Text(score.ToString(), "arcade-score"));
            frame.Add(Text("PUAN", "arcade-score-caption"));
            if (record) frame.Add(Chip("Yeni rekor!", "trophy", "arcade-record"));
            var care = Text("", "arcade-hint");
            frame.Add(care);
            CountPlayCare(care);
            var actions = Row(frame, "arcade-actions");
            actions.Add(IconButton("Yeniden oyna", "play", () => StartArcade(game, level), "arcade-primary"));
            actions.Add(ActionButton("Oyunlara dön", () => { ResetContent(); ShowGames(); }, "arcade-secondary"));

            var table = new VisualElement();
            table.AddToClassList("arcade-records");
            table.Add(Text("Rekor tablosu", "menu-list-title"));
            var chips = Row(table, "menu-chip-row");
            for (var i = 0; i < Challenges.Length; i++)
                chips.Add(Chip($"{Challenges[i].Name} · {BestScore(game.Id, i)?.ToString() ?? "—"}", "trophy",
                    i == level ? "menu-chip-accent" : "menu-chip-soft"));
            var recent = scores.rounds.Where(r => r.game == game.Id && r.level == level).Take(8).Reverse();
            table.Add(Text("Son oyunların: " + string.Join(" · ", recent.Select(r => r.score)), "menu-list-detail"));
            content.Add(table);
        }

        private static async void CountPlayCare(Label feedback)
        {
            try
            {
                if (await PantryAccess.Care.Report("play"))
                    feedback.text = "Oyun bakımı kaydedildi.";
            }
            catch (Exception ex)
            {
                feedback.text = "Oyun bakımı kaydedilemedi.";
                Debug.LogWarning(ex.Message);
            }
        }

        private sealed class ArcadeRound
        {
            private readonly VisualElement frame;
            private readonly (string Id, string Title, string Instructions) game;
            private readonly (string Name, int Seconds, int Pairs, int Multiplier, float Speed, float Tolerance) challenge;
            private readonly Action<int, bool> completed;
            private readonly ArcadeHud hud;
            private readonly Label status = Text("0", "arcade-score");
            private readonly Label caption = Text("HAZIR OL", "arcade-score-caption");
            private readonly VisualElement board = new() { name = "arcade-board" };
            private readonly double readyAt, ends;
            private IVisualElementScheduledItem timer;
            private int score, hits, nextNumber = 1, first = -1, pairs, floors, streak;
            private bool finished, paused, comparing;
            private double lastTick;
            private float blockX, topX = 30f, topWidth = 40f, direction = 1f;
            private VisualElement moving;
            private Button drop, pause;
            private static readonly string[] Faces = { "paw", "heartfill", "star", "yarn", "cat", "moon", "coin", "diamond" };

            public ArcadeRound(VisualElement frame, (string Id, string Title, string Instructions) game, (string Name, int Seconds, int Pairs, int Multiplier, float Speed, float Tolerance) challenge, ArcadeHud hud, Action<int, bool> completed)
            {
                this.frame = frame;
                this.game = game;
                this.challenge = challenge;
                this.hud = hud;
                this.completed = completed;
                readyAt = Time.realtimeSinceStartupAsDouble + 1.8d;
                ends = readyAt + challenge.Seconds;
            }

            public void Build()
            {
                frame.Add(status);
                frame.Add(caption);
                frame.Add(board);
                if (game.Id == "stack")
                    BuildTower();
                else
                {
                    board.AddToClassList("arcade-grid");
                    board.AddToClassList(game.Id is "catch" or "number" ? "arcade-grid-three" : "arcade-grid-four");
                    switch (game.Id)
                    {
                        case "catch": BuildCatch(); break;
                        case "number": BuildNumbers(); break;
                        case "memory": BuildMemory(); break;
                    }
                }
                board.SetEnabled(false);
                frame.RegisterCallback<DetachFromPanelEvent>(_ => timer?.Pause());
                timer = frame.schedule.Execute(Tick).Every(game.Id == "stack" ? 16 : 65);
                Tick();
            }

            private void Tick()
            {
                var now = Time.realtimeSinceStartupAsDouble;
                if (now < readyAt)
                {
                    SetStatus(Math.Ceiling((readyAt - now) / .6d).ToString(), "HAZIR OL");
                    lastTick = now;
                    return;
                }
                if (!board.enabledSelf) board.SetEnabled(true);
                hud.Progress.style.width = Length.Percent(hud.Best <= 0 ? Math.Min(100, score) : Math.Min(100f, score * 100f / hud.Best));

                if (game.Id == "stack")
                {
                    SetStatus(score.ToString(), $"{floors} KAT");
                    if (!paused && Application.isFocused)
                    {
                        var (min, max) = LaneLimits(topWidth);
                        blockX += direction * (float)Math.Min(now - lastTick, .05d) *
                            challenge.Speed * (1f + floors / (floors + 45f)) * (max - min + topWidth) / 100f;
                        if (blockX >= max || blockX <= min)
                        {
                            blockX = Mathf.Clamp(blockX, min, max);
                            direction = blockX >= max ? -1f : 1f;
                        }
                        Place(moving, blockX, topWidth, 0);
                    }
                    lastTick = now;
                    return;
                }

                if (now >= ends)
                {
                    Finish(game.Id == "catch" && hits >= 5);
                    return;
                }
                var detail = game.Id switch
                {
                    "memory" => $"{pairs}/{challenge.Pairs} çift",
                    "number" => $"Sıradaki: {nextNumber}",
                    _ => $"{hits} yakalama"
                };
                var seconds = $"{Math.Ceiling(ends - now)} sn";
                if (hud.Time.text != seconds) hud.Time.text = seconds;
                if (hud.Extra != null && hud.Extra.text != detail) hud.Extra.text = detail;
                SetStatus(score.ToString(), "PUAN");
            }

            private void SetStatus(string value, string label)
            {
                if (status.text != value) status.text = value;
                if (caption.text != label) caption.text = label;
            }

            private bool CanPlay()
            {
                var now = Time.realtimeSinceStartupAsDouble;
                return !finished && now >= readyAt && (game.Id == "stack" || now < ends);
            }

            private void BuildCatch()
            {
                var tiles = new Button[9];
                var active = UnityEngine.Random.Range(0, tiles.Length);
                void Target(int index, bool value)
                {
                    tiles[index].Clear();
                    if (value) tiles[index].Add(Icon("yarn", "arcade-tile-glyph"));
                    tiles[index].EnableInClassList("arcade-tile-active", value);
                }

                for (var i = 0; i < tiles.Length; i++)
                {
                    var index = i;
                    tiles[i] = ActionButton("", () =>
                    {
                        if (!CanPlay() || index != active) return;
                        Target(active, false);
                        active = (active + UnityEngine.Random.Range(1, tiles.Length)) % tiles.Length;
                        Target(active, true);
                        hits++;
                        score += 10 * challenge.Multiplier;
                        Tick();
                    }, "arcade-tile");
                    board.Add(tiles[i]);
                }
                Target(active, true);
            }

            private void BuildNumbers()
            {
                foreach (var number in Shuffled(Enumerable.Range(1, challenge.Pairs + 4).ToArray()))
                {
                    var button = new Button { text = number.ToString() };
                    button.AddToClassList("arcade-tile");
                    button.AddToClassList("arcade-number");
                    button.clicked += () =>
                    {
                        if (!CanPlay() || number != nextNumber) return;
                        score += 20 * challenge.Multiplier;
                        button.SetEnabled(false);
                        if (++nextNumber > challenge.Pairs + 4)
                            Finish(true, true);
                        else
                            Tick();
                    };
                    board.Add(button);
                }
            }

            private void BuildMemory()
            {
                var cards = Shuffled(Enumerable.Range(1, challenge.Pairs).Concat(Enumerable.Range(1, challenge.Pairs)).ToArray());
                var tiles = new Button[cards.Length];
                for (var i = 0; i < cards.Length; i++)
                {
                    var index = i;
                    var tile = new Button();
                    tile.AddToClassList("arcade-tile");
                    tile.AddToClassList("arcade-card");
                    tile.Add(Icon("paw", "arcade-card-glyph"));
                    tiles[i] = tile;
                    board.Add(tile);
                    tile.clicked += () =>
                    {
                        if (!CanPlay() || comparing || first == index || tile.ClassListContains("arcade-card-open")) return;
                        Reveal(tile, cards[index]);
                        if (first < 0) { first = index; return; }

                        var previous = tiles[first];
                        var matches = cards[first] == cards[index];
                        first = -1;
                        if (matches)
                        {
                            previous.SetEnabled(false);
                            tile.SetEnabled(false);
                            score += 50 * challenge.Multiplier;
                            if (++pairs == challenge.Pairs) { Finish(true, true); return; }
                            Tick();
                            return;
                        }

                        comparing = true;
                        board.schedule.Execute(() =>
                        {
                            Hide(previous);
                            Hide(tile);
                            comparing = false;
                        }).StartingIn(1000);
                    };
                }

                static void Reveal(Button tile, int face)
                {
                    tile.Clear();
                    tile.AddToClassList("arcade-card-open");
                    tile.AddToClassList("arcade-face-" + (face - 1) % Faces.Length);
                    tile.Add(Icon(Faces[(face - 1) % Faces.Length], "arcade-face-glyph"));
                }

                static void Hide(Button tile)
                {
                    tile.Clear();
                    tile.RemoveFromClassList("arcade-card-open");
                    for (var i = 0; i < Faces.Length; i++) tile.RemoveFromClassList("arcade-face-" + i);
                    tile.Add(Icon("paw", "arcade-card-glyph"));
                }
            }

            private static int[] Shuffled(int[] values)
            {
                for (var i = values.Length - 1; i > 0; i--)
                {
                    var swap = UnityEngine.Random.Range(0, i + 1);
                    (values[i], values[swap]) = (values[swap], values[i]);
                }
                return values;
            }

            private readonly List<VisualElement> levels = new();

            private void BuildTower()
            {
                board.AddToClassList("arcade-tower");
                var foundation = new VisualElement();
                foundation.AddToClassList("arcade-block");
                levels.Add(foundation);
                board.Add(foundation);
                Place(foundation, topX, topWidth, 1);
                foundation.userData = 100f;
                moving = new VisualElement();
                moving.AddToClassList("arcade-moving-block");
                board.Add(moving);
                Place(moving, blockX, topWidth, 0);
                hud.Hint.text = "Hizala ve dokun!";
                board.RegisterCallback<PointerDownEvent>(_ => DropBlock());
                drop = IconButton("Tuğlayı bırak", "down", DropBlock, "arcade-primary");
                drop.name = "arcade-drop";
                var controls = Row(null, "arcade-actions");
                controls.name = "arcade-controls";
                controls.Add(drop);
                pause = ActionButton("Duraklat", () =>
                {
                    paused = !paused;
                    pause.text = paused ? "Devam et" : "Duraklat";
                    drop.SetEnabled(!paused);
                }, "arcade-secondary");
                controls.Add(pause);
                frame.parent.Add(controls);
            }

            private static (float Min, float Max) LaneLimits(float width)
            {
                var arena = Mathf.Max(100, width * 1.55f);
                return (50 - arena / 2, 50 + arena / 2 - width);
            }

            private void Place(VisualElement brick, float x, float width, int distanceFromTop)
            {
                var arena = Mathf.Max(100, topWidth * 1.55f);
                brick.style.left = Length.Percent(50 + (x - 50) * 100 / arena);
                brick.style.width = Length.Percent(width * 100 / arena);
                brick.style.top = Length.Percent(9 + distanceFromTop * 7.8f);
            }

            private void DropBlock()
            {
                if (!CanPlay() || paused) return;

                var arena = Mathf.Max(100, topWidth * 1.55f);
                var perfect = Mathf.Abs(topX - blockX) <= challenge.Tolerance * arena / 100f;
                var left = perfect ? topX : Mathf.Max(topX, blockX);
                var width = perfect ? topWidth : Mathf.Max(0, Mathf.Min(topX, blockX) + topWidth - left);
                if (width <= 0f) { Finish(floors >= 3); return; }

                streak = perfect ? streak + 1 : 0;
                var growth = streak >= 3 ? width * .1f : 0f;
                topX = left - growth / 2f;
                topWidth = width + growth;
                var landed = new VisualElement();
                landed.AddToClassList("arcade-block");
                landed.EnableInClassList("arcade-block-perfect", perfect);
                board.Add(landed);
                levels.Add(landed);
                for (var i = 0; i < levels.Count - 1; i++)
                {
                    var brick = levels[i];
                    var oldArena = (float)brick.userData;
                    var oldX = (brick.style.left.value.value - 50) * oldArena / 100 + 50;
                    var oldWidth = brick.style.width.value.value * oldArena / 100;
                    Place(brick, oldX, oldWidth, levels.Count - i);
                    brick.userData = Mathf.Max(100, topWidth * 1.55f);
                }
                Place(landed, topX, topWidth, 1);
                landed.userData = Mathf.Max(100, topWidth * 1.55f);
                if (levels.Count > 10)
                {
                    levels[0].RemoveFromHierarchy();
                    levels.RemoveAt(0);
                }
                var (min, max) = LaneLimits(topWidth);
                floors++;
                direction = floors % 2 == 0 ? 1f : -1f;
                blockX = direction > 0 ? min : max;
                score = Math.Min(100000, floors * 10);
                hud.Hint.text = growth > 0 ? "Mükemmel seri! Tuğla %10 büyüdü." :
                    perfect ? $"Mükemmel hizalama · Seri {streak}/3" : "Bir kat daha!";
                Tick();
            }

            private void Finish(bool won, bool timeBonus = false)
            {
                if (finished) return;
                finished = true;
                timer?.Pause();
                if (timeBonus)
                    score += Mathf.Max(0, (int)Math.Ceiling(ends - Time.realtimeSinceStartupAsDouble)) * challenge.Multiplier;
                completed(score, won);
            }
        }
    }
}
