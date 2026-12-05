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

        private void ShowGames()
        {
            content.Add(ActionButton("Ortak oyunlar", ShowLiveLobby, "menu-secondary"));
            var choices = Card("Zorluk seviyesi");
            var row = new VisualElement();
            row.AddToClassList("menu-row");
            choices.Add(row);
            for (var i = 0; i < Challenges.Length; i++)
            {
                var level = i;
                row.Add(ActionButton(Challenges[i].Name, () =>
                {
                    difficulty = level;
                    ResetContent();
                    ShowGames();
                }, i == difficulty ? "menu-primary" : "menu-secondary"));
            }
            var challenge = Challenges[difficulty];
            foreach (var game in ArcadeGames)
            {
                var best = BestScore(game.Id, difficulty);
                var duration = game.Id == "stack" ? "Süresiz" : $"{challenge.Seconds} sn";
                var tile = Card(game.Title, $"{game.Instructions}\n{duration} · Rekor: {best?.ToString() ?? "—"}",
                    game.Id is "stack" or "number" ? "menu-card-sage" : "menu-card-berry");
                var start = ActionButton("Oyna", () => StartArcade(game, difficulty));
                start.name = "arcade-start-" + game.Id;
                tile.Add(start);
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
            content.Add(ActionButton("Oyunlara dön", () =>
            {
                ResetContent();
                ShowGames();
            }, "menu-secondary"));
            var challenge = Challenges[level];
            var frame = Card(game.Title, $"{challenge.Name} · {game.Instructions}", "menu-card-sage");
            frame.name = "arcade-round";
            var round = new ArcadeRound(frame, game, challenge, (score, won) => ShowArcadeResult(frame, game, level, score, won));
            round.Build();
        }

        private void ShowArcadeResult(VisualElement frame, (string Id, string Title, string Instructions) game, int level, int score, bool won)
        {
            var scores = JsonUtility.FromJson<Scores>(PlayerPrefs.GetString(ScoresKey, "{}")) ?? new Scores();
            scores.rounds ??= new List<Result>();
            scores.rounds.Insert(0, new Result { game = game.Id, level = level, score = score, won = won });
            if (scores.rounds.Count > 128) scores.rounds.RemoveRange(128, scores.rounds.Count - 128);
            var previous = BestScore(game.Id, level);
            if (!previous.HasValue || score > previous.Value)
                PlayerPrefs.SetInt(RecordKey(game.Id, level), score);
            PlayerPrefs.SetString(ScoresKey, JsonUtility.ToJson(scores));
            PlayerPrefs.Save();

            frame.Clear();
            frame.Add(Text(won ? "Oyun tamamlandı" : game.Id == "stack" ? "Kule devrildi" : "Süre doldu", "menu-card-title"));
            frame.Add(Text($"{score} puan{(score > 0 && (!previous.HasValue || score > previous.Value) ? " · Yeni rekor" : "")}", "menu-game-score"));
            var care = Text("", "menu-status");
            frame.Add(care);
            CountPlayCare(care);
            frame.Add(ActionButton("Yeniden oyna", () => StartArcade(game, level)));

            Card("Rekor tablosu", string.Join("\n", Challenges.Select((c, i) =>
                $"{c.Name} · {BestScore(game.Id, i)?.ToString() ?? "—"}")));
            var recent = scores.rounds.Where(r => r.game == game.Id && r.level == level).Take(8).Reverse();
            Card("Son oyunların", string.Join(" · ", recent.Select(r => r.score)));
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
            private readonly Label status = Text("", "menu-game-score");
            private readonly VisualElement board = new() { name = "arcade-board" };
            private readonly double readyAt, ends;
            private IVisualElementScheduledItem timer;
            private int score, hits, nextNumber = 1, first = -1, pairs, floors, streak;
            private bool finished, paused, comparing;
            private double lastTick;
            private float blockX, topX = 30f, topWidth = 40f, direction = 1f;
            private VisualElement moving;
            private Label towerHint;
            private Button drop, pause;

            public ArcadeRound(VisualElement frame, (string Id, string Title, string Instructions) game, (string Name, int Seconds, int Pairs, int Multiplier, float Speed, float Tolerance) challenge, Action<int, bool> completed)
            {
                this.frame = frame;
                this.game = game;
                this.challenge = challenge;
                this.completed = completed;
                readyAt = Time.realtimeSinceStartupAsDouble + 1.8d;
                ends = readyAt + challenge.Seconds;
            }

            public void Build()
            {
                frame.Add(status);
                frame.Add(board);
                if (game.Id == "stack")
                    BuildTower();
                else
                {
                    board.AddToClassList("menu-game-grid");
                    if (game.Id is "catch" or "number") board.AddToClassList("arcade-grid-three");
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
                    SetStatus($"Hazır ol · {Math.Ceiling((readyAt - now) / .6d)}");
                    lastTick = now;
                    return;
                }
                if (!board.enabledSelf) board.SetEnabled(true);

                if (game.Id == "stack")
                {
                    SetStatus($"{floors} kat · {score} puan");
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
                    "number" => $"Sıradaki sayı: {nextNumber}",
                    _ => $"{hits} yakalama"
                };
                SetStatus($"{Math.Ceiling(ends - now)} sn · {score} puan · {detail}");
            }

            private void SetStatus(string value)
            {
                if (status.text != value) status.text = value;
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
                    tiles[index].text = value ? "Oyuncak" : "·";
                    tiles[index].EnableInClassList("menu-tile-active", value);
                }

                for (var i = 0; i < tiles.Length; i++)
                {
                    var index = i;
                    tiles[i] = ActionButton("·", () =>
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
                    var tile = new Button { text = "?" };
                    tiles[i] = tile;
                    board.Add(tile);
                    tile.clicked += () =>
                    {
                        if (!CanPlay() || comparing || first == index) return;
                        tile.text = cards[index].ToString();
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
                            previous.text = tile.text = "?";
                            comparing = false;
                        }).StartingIn(1000);
                    };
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
                towerHint = Text("Hizala ve bırak.", "menu-status");
                frame.Add(towerHint);
                drop = ActionButton("Tuğlayı bırak", DropBlock);
                var controls = new VisualElement();
                controls.AddToClassList("menu-row");
                controls.Add(drop);
                pause = ActionButton("Duraklat", () =>
                {
                    paused = !paused;
                    pause.text = paused ? "Devam et" : "Duraklat";
                    drop.SetEnabled(!paused);
                }, "menu-secondary");
                controls.Add(pause);
                frame.Add(controls);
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
                towerHint.text = growth > 0 ? "Mükemmel seri! Tuğla %10 büyüdü." :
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
