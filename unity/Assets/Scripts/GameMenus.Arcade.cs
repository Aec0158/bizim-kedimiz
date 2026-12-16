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
            top.Add(Avatar(Shared ? Initial(PartnerName) : "P", "menu-avatar-soft"));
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
            meCopy.Add(Text($"{MyName} · Sen", "arcade-player-name"));
            var myScore = Text(best?.ToString() ?? "—", "arcade-player-score");
            meCopy.Add(myScore);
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
            var themName = Text(Shared ? PartnerName : "Son oyun", "arcade-player-name");
            var themScore = Text(Shared ? "—" : last?.score.ToString() ?? "—", "arcade-player-score");
            themCopy.Add(themName);
            themCopy.Add(themScore);
            them.Add(themCopy);
            var themAvatar = Avatar(Shared ? Initial(PartnerName) : "?", "arcade-avatar arcade-avatar-soft");
            them.Add(themAvatar);
            var track = new VisualElement();
            track.AddToClassList("arcade-progress");
            var fill = new VisualElement();
            fill.AddToClassList("arcade-progress-fill");
            track.Add(fill);
            versus.Add(track);
            var note = Text(best.HasValue ? $"Rekor {best}" : "İlk rekorunu kur!", "arcade-progress-note");
            versus.Add(note);
            _ = FillRecords();

            async System.Threading.Tasks.Task FillRecords()
            {
                try
                {
                    var (mine, partner) = await Records(game.Id, level);
                    if (versus.panel == null) return;
                    myScore.text = mine?.ToString() ?? "—";
                    if (Shared) themScore.text = partner?.ToString() ?? "—";
                    var top = Math.Max(mine ?? 0, partner ?? 0);
                    note.text = top == 0 ? "İlk rekoru kur!" :
                        Shared && partner > (mine ?? 0) ? $"{PartnerName} önde · Rekor {partner}" : $"Rekor {top}";
                }
                catch (Exception error) { Debug.LogWarning(error.Message); }
            }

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
            _ = SaveRecord(game.Id, level, score);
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
            private static readonly string[] Faces = { "paw", "heartfill", "star", "yarn", "cat", "moon", "coin", "diamond" };
            private static readonly Color[] FaceTints =
            {
                Arcade3D.ArcadeStage.Hex("#C46A74"), Arcade3D.ArcadeStage.Hex("#E0566D"), Arcade3D.ArcadeStage.Hex("#E7B43F"),
                Arcade3D.ArcadeStage.Hex("#D97C95"), Arcade3D.ArcadeStage.Hex("#7B63A6"), Arcade3D.ArcadeStage.Hex("#6F8FC9"),
                Arcade3D.ArcadeStage.Hex("#C28A17"), Arcade3D.ArcadeStage.Hex("#3FA3B8")
            };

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
            private int score, hits, nextNumber = 1, first = -1, pairs, floors, streak, active;
            private bool finished, paused, comparing;
            private double lastTick, nextHop;
            private float blockX, topX = 30f, topWidth = 40f, direction = 1f;
            private Button drop, pause;

            private Arcade3D.ArcadeStage stage;
            private Arcade3D.TileBoard tiles;
            private Arcade3D.YarnBall yarn;
            private Arcade3D.TowerScene tower;
            private GameObject moving;
            private float movingY;
            /// <summary>Hareketli tuğlanın kulenin üstünde kaldığı boşluk (kuleye yakın).</summary>
            private const float HoverGap = .12f;
            private readonly List<Arcade3D.MemoryCard> cards = new();
            private readonly HashSet<int> matched = new();
            private int[] values;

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

            private double HopInterval => 1.6d - challenge.Multiplier * .3d;

            public void Build()
            {
                frame.Add(status);
                frame.Add(caption);
                frame.Add(board);
                board.AddToClassList("arcade-board3d");
                board.AddToClassList("arcade-board3d-" + game.Id);
                var angles = game.Id == "stack" ? new Vector3(20, -28, 0) : new Vector3(44, -24, 0);
                stage = Arcade3D.ArcadeStage.Create(board, game.Title, angles, 34);
                stage.Tapped += OnTap;
                switch (game.Id)
                {
                    case "stack": BuildTower(); break;
                    case "catch": BuildCatch(); break;
                    case "number": BuildNumbers(); break;
                    case "memory": BuildMemory(); break;
                }
                frame.RegisterCallback<DetachFromPanelEvent>(_ => timer?.Pause());
                timer = frame.schedule.Execute(Tick).Every(16);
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
                hud.Progress.style.width = Length.Percent(hud.Best <= 0 ? Math.Min(100, score) : Math.Min(100f, score * 100f / hud.Best));

                if (game.Id == "stack")
                {
                    SetStatus(score.ToString(), $"{floors} KAT");
                    if (!paused && Application.isFocused && moving != null)
                    {
                        var (min, max) = LaneLimits(topWidth);
                        blockX += direction * (float)Math.Min(now - lastTick, .05d) *
                            challenge.Speed * (1f + floors / (floors + 45f)) * (max - min + topWidth) / 100f;
                        if (blockX >= max || blockX <= min)
                        {
                            blockX = Mathf.Clamp(blockX, min, max);
                            direction = blockX >= max ? -1f : 1f;
                        }
                        var w = Arcade3D.TowerScene.WorldWidth(topWidth);
                        var p = moving.transform.localPosition;
                        moving.transform.localPosition = new Vector3(Arcade3D.TowerScene.WorldX(blockX) + w / 2, p.y, p.z);
                        Arcade3D.TowerScene.Hover(moving, movingY, (float)now, direction);
                    }
                    lastTick = now;
                    return;
                }

                if (now >= ends)
                {
                    Finish(game.Id == "catch" && hits >= 5);
                    return;
                }
                if (game.Id == "catch" && now >= nextHop && !finished)
                {
                    Hop();
                    nextHop = now + HopInterval;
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
                if (status.text != value)
                {
                    status.text = value;
                    // A little bounce on every change (countdown digits, new score); off with reduced motion.
                    if (!MotionSettings.Reduced) stage?.Animate(.32f, t =>
                    {
                        var s = 1 + .22f * Mathf.Sin(t * Mathf.PI) * (1 - t * .5f);
                        status.style.scale = new Scale(new Vector3(s, s, 1));
                    }, () => status.style.scale = new Scale(Vector3.one), status);
                }
                if (caption.text != label) caption.text = label;
            }

            private bool CanPlay()
            {
                var now = Time.realtimeSinceStartupAsDouble;
                return !finished && now >= readyAt && (game.Id == "stack" || now < ends);
            }

            private void OnTap(GameObject target)
            {
                if (!CanPlay()) return;
                switch (game.Id)
                {
                    case "stack":
                        if (!paused) DropBlock();
                        break;
                    case "catch":
                        if (target == null) return;
                        if (target.transform == yarn.Root || target.transform == tiles.Tiles[active]) Catch();
                        else if (tiles.Tiles.Contains(target.transform))
                        {
                            tiles.Press(target.transform);
                            stage.Glow(target.transform, Arcade3D.ArcadeStage.Hex("#F3A6B3"), .35f, .4f);
                        }
                        break;
                    case "number":
                        if (target != null) TapNumber(tiles.Tiles.IndexOf(target.transform));
                        break;
                    case "memory":
                        if (target != null) TapCard(cards.FindIndex(c => target.transform.IsChildOf(c.Root)));
                        break;
                }
            }

            // ---------- Oyuncağı yakala ----------

            private void BuildCatch()
            {
                tiles = new Arcade3D.TileBoard(stage, 5, 5, Arcade3D.ArcadePalette.Pink, Arcade3D.ArcadePalette.Tray);
                IntroTiles();
                active = UnityEngine.Random.Range(0, tiles.Tiles.Count);
                yarn = new Arcade3D.YarnBall(stage, tiles.Position(active) + Vector3.up * .13f, .56f);
                stage.PopIn(yarn.Root, 1.05f, .45f, 1.4f);
                stage.Frame(new Vector3(0, .3f, -.1f), tiles.Radius * 1.02f);
                nextHop = readyAt + HopInterval;
            }

            private void Hop()
            {
                var next = (active + UnityEngine.Random.Range(1, tiles.Tiles.Count)) % tiles.Tiles.Count;
                active = next;
                yarn.HopTo(tiles.Position(next) + Vector3.up * .13f, Mathf.Min(.34f, (float)HopInterval * .45f));
            }

            private void Catch()
            {
                hits++;
                var gain = 10 * challenge.Multiplier;
                score += gain;
                var at = yarn.Root.localPosition + Vector3.up * .9f;
                stage.Sparkle(at, 14);
                yarn.Cheer();
                stage.Ring(tiles.Position(active) + Vector3.up * .3f, 1.6f, new Color(1, .9f, .62f, .95f));
                stage.Kick(.03f);
                stage.Pop(at, hits % 5 == 0 ? $"Harika! +{gain}" : $"+{gain}");
                Hop();
                nextHop = Time.realtimeSinceStartupAsDouble + HopInterval;
                Tick();
            }

            // ---------- Pati sıralaması ----------

            private void BuildNumbers()
            {
                var count = challenge.Pairs + 4;
                var columns = count == 10 ? 5 : 4;
                var rows = (count + columns - 1) / columns;
                tiles = new Arcade3D.TileBoard(stage, columns, rows, Arcade3D.ArcadePalette.Honey, Arcade3D.ArcadePalette.Tray, .3f, count);
                values = Shuffled(Enumerable.Range(1, count).ToArray());
                for (var i = 0; i < count; i++)
                    stage.Decal("Sayı", tiles.Tiles[i], Arcade3D.ArcadeStage.Art("num-" + values[i]), Arcade3D.ArcadePalette.Ink,
                        new Vector3(0, .151f, 0), new Vector2(.82f, .82f));
                IntroTiles();
                stage.Frame(new Vector3(0, .2f, -.15f), tiles.Radius * .95f);
            }

            /// <summary>Taşlar oyun başında sırayla yukarıdan düşüp yerine oturur.</summary>
            private void IntroTiles()
            {
                for (var i = 0; i < tiles.Tiles.Count; i++)
                {
                    var row = i / tiles.Columns;
                    var column = i % tiles.Columns;
                    stage.PopIn(tiles.Tiles[i], .1f + (row + column) * .07f, .42f, .9f);
                }
            }

            private void TapNumber(int index)
            {
                if (index < 0) return;
                var tile = tiles.Tiles[index];
                if (values[index] != nextNumber)
                {
                    if (values[index] > nextNumber)
                    {
                        stage.Shake(tile);
                        stage.Glow(tile, Arcade3D.ArcadeStage.Hex("#F08A9A"), .4f, .5f);
                    }
                    return;
                }
                score += 20 * challenge.Multiplier;
                tiles.Paint(tile, Arcade3D.ArcadePalette.Sage);
                stage.Glow(tile, Arcade3D.ArcadeStage.Hex("#E9FFD9"), .5f, .8f);
                stage.Punch(tile, .16f, .26f);
                stage.Ring(tile.localPosition + Vector3.up * .16f, 1.4f, new Color(.85f, 1, .8f, .9f), .5f);
                stage.MoveTo(tile, tile.localPosition + Vector3.down * .12f, .18f);
                stage.Sparkle(tile.localPosition + Vector3.up * .4f, 8, "star", Arcade3D.ArcadePalette.Gold);
                if (++nextNumber > values.Length)
                {
                    stage.Pop(Vector3.up, "Mükemmel sıra!");
                    Finish(true, true);
                }
                else Tick();
            }

            // ---------- Pati hafızası ----------

            private void BuildMemory()
            {
                var deck = Shuffled(Enumerable.Range(0, challenge.Pairs).Concat(Enumerable.Range(0, challenge.Pairs)).ToArray());
                const int columns = 4;
                var rows = deck.Length / columns;
                var width = columns * 1.12f + .5f;
                var depth = rows * 1.34f + .5f;
                stage.Box("Kart tablası", null, new Vector3(0, -.2f, 0), new Vector3(width, .4f, depth), .32f, Arcade3D.ArcadePalette.Tray);
                stage.Shadow(null, new Vector3(0, -.42f, 0), new Vector2(width * 1.25f, depth * 1.25f), .18f);
                values = deck;
                for (var i = 0; i < deck.Length; i++)
                {
                    var x = (i % columns - (columns - 1) / 2f) * 1.12f;
                    var z = ((rows - 1) / 2f - i / columns) * 1.34f;
                    var face = deck[i] % Faces.Length;
                    cards.Add(new Arcade3D.MemoryCard(stage, new Vector3(x, 0, z), Faces[face], FaceTints[face]));
                    // Dealt onto the tray one by one.
                    stage.PopIn(cards[^1].Root, .1f + i * .05f, .4f, 1.1f);
                }
                stage.Frame(new Vector3(0, .2f, -.15f), new Vector2(width, depth).magnitude / 2 * .95f);
            }

            private void TapCard(int index)
            {
                if (index < 0 || comparing || matched.Contains(index) || cards[index].Open) return;
                cards[index].Flip(true);
                if (first < 0) { first = index; return; }
                var previous = first;
                first = -1;
                comparing = true;
                stage.Delay(.4f, () =>
                {
                    if (values[previous] == values[index])
                    {
                        matched.Add(previous);
                        matched.Add(index);
                        cards[previous].Celebrate();
                        cards[index].Celebrate();
                        stage.Sparkle(cards[index].Root.localPosition + Vector3.up * .6f, 16);
                        stage.Sparkle(cards[previous].Root.localPosition + Vector3.up * .6f, 10);
                        score += 50 * challenge.Multiplier;
                        stage.Pop((cards[index].Root.localPosition + cards[previous].Root.localPosition) / 2 + Vector3.up,
                            $"+{50 * challenge.Multiplier}");
                        comparing = false;
                        if (++pairs == challenge.Pairs) Finish(true, true);
                        else Tick();
                        return;
                    }
                    cards[previous].Wrong();
                    cards[index].Wrong();
                    stage.Delay(.6f, () =>
                    {
                        cards[previous].Flip(false);
                        cards[index].Flip(false, () => comparing = false);
                    });
                });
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

            // ---------- Pati kulesi ----------

            private void BuildTower()
            {
                board.AddToClassList("arcade-sky");
                tower = new Arcade3D.TowerScene(stage);
                stage.PopIn(tower.Brick(topX, topWidth, 0).transform, .15f, .45f, 1.2f);
                NewMovingBrick();
                stage.PopIn(moving.transform, .7f, .4f);
                FrameTower(false);
                hud.Hint.text = "Hizala ve dokun!";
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

            private void NewMovingBrick()
            {
                var (min, max) = LaneLimits(topWidth);
                blockX = direction > 0 ? min : max;
                moving = tower.Brick(blockX, topWidth, floors + 1);
                moving.transform.localPosition += Vector3.up * HoverGap;
                movingY = moving.transform.localPosition.y;
            }

            private void FrameTower(bool smooth)
            {
                var top = tower.TopY(floors + 1);
                stage.Frame(new Vector3(0, Mathf.Max(.55f, top - .75f), 0), 2.95f, smooth);
            }

            private static (float Min, float Max) LaneLimits(float width)
            {
                var arena = Mathf.Max(100, width * 1.55f);
                return (50 - arena / 2, 50 + arena / 2 - width);
            }

            private void DropBlock()
            {
                if (!CanPlay() || paused || moving == null) return;

                var arena = Mathf.Max(100, topWidth * 1.55f);
                var perfect = Mathf.Abs(topX - blockX) <= challenge.Tolerance * arena / 100f;
                var left = perfect ? topX : Mathf.Max(topX, blockX);
                var width = perfect ? topWidth : Mathf.Max(0, Mathf.Min(topX, blockX) + topWidth - left);
                UnityEngine.Object.Destroy(moving);
                moving = null;
                if (width <= 0f)
                {
                    var lost = tower.Brick(blockX, topWidth, floors + 1);
                    lost.transform.localPosition += Vector3.up * HoverGap;
                    tower.Drop(lost, blockX > topX ? 1 : -1);
                    stage.Pop(new Vector3(0, tower.TopY(floors + 1), 0), "Kaçtı!", "arcade-pop arcade-pop-soft");
                    Finish(floors >= 3);
                    return;
                }

                if (!perfect && topWidth - width > .5f)
                {
                    // The part hanging over the edge breaks off and falls.
                    var cutLeft = blockX < topX ? blockX : left + width;
                    var piece = tower.Brick(cutLeft, topWidth - width, floors + 1);
                    piece.transform.localPosition += Vector3.up * HoverGap * .3f;
                    tower.Drop(piece, blockX < topX ? -1 : 1);
                }

                streak = perfect ? streak + 1 : 0;
                var growth = streak >= 3 ? width * .1f : 0f;
                topX = left - growth / 2f;
                topWidth = width + growth;
                floors++;
                var landed = tower.Brick(topX, topWidth, floors);
                tower.Land(landed, HoverGap, perfect);
                var top = new Vector3(0, tower.TopY(floors) + .4f, 0);
                if (growth > 0)
                {
                    stage.Pop(top, $"Mükemmel! Combo x{streak}");
                    stage.Sparkle(top, 22);
                }
                else if (perfect)
                {
                    stage.Pop(top, streak >= 2 ? $"Harika! Combo x{streak}" : "Tam isabet!");
                    stage.Sparkle(top, 14);
                }
                direction = floors % 2 == 0 ? 1f : -1f;
                score = Math.Min(100000, floors * 10);
                hud.Hint.text = growth > 0 ? "Mükemmel seri! Tuğla %10 büyüdü." :
                    perfect ? $"Mükemmel hizalama · Seri {streak}/3" : "Bir kat daha!";
                NewMovingBrick();
                stage.PopIn(moving.transform, .25f, .32f);
                FrameTower(true);
                Tick();
            }

            private void Finish(bool won, bool timeBonus = false)
            {
                if (finished) return;
                finished = true;
                timer?.Pause();
                if (timeBonus)
                    score += Mathf.Max(0, (int)Math.Ceiling(ends - Time.realtimeSinceStartupAsDouble)) * challenge.Multiplier;
                // Leave the last move visible for a moment before the result card.
                stage.Delay(won ? 1.1f : .9f, () => completed(score, won));
            }
        }
    }
}
