using System;
using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    internal sealed partial class GameMenus
    {
        private static readonly (string Id, string Title, string Description)[] LiveGames =
        {
            ("xox", "Pati XOX", "Sırayla oyna. Üç aynı işareti hizala."),
            ("tower", "Ortak Kule", "Partnerinle sırayla tuğlaları hizala."),
            ("yarn", "Yumak Yarışı", "20 saniye boyunca hareket eden yumağı yakala.")
        };

        private static readonly int[][] WinLines =
        {
            new[] { 0, 1, 2 }, new[] { 3, 4, 5 }, new[] { 6, 7, 8 },
            new[] { 0, 3, 6 }, new[] { 1, 4, 7 }, new[] { 2, 5, 8 },
            new[] { 0, 4, 8 }, new[] { 2, 4, 6 }
        };

        private static long Clock => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

        private void ShowLiveLobby()
        {
            ResetContent();
            content.Add(ActionButton("Tek kişilik oyunlara dön", () => { ResetContent(); ShowGames(); }, "menu-secondary"));
            var header = Card("Ortak oyunlar", null, "menu-card-berry");
            var status = Text("", "menu-status");
            header.Add(status);
            if (cloud?.SignedIn != true || cloud.Room == null)
            {
                status.text = "Partnerinle oynamak için ortak eve katıl.";
                header.Add(ActionButton("Hesap ve ortak ev", () => { Open(5); ShowAccount(); }));
                return;
            }
            _ = PopulateLobby(header, status);
        }

        private async Task PopulateLobby(VisualElement header, Label status)
        {
            try
            {
                var owner = await cloud.Owner();
                if (header.panel == null) return;
                var partner = owner == null ? null : owner == cloud.UserId ? (string)await cloud.Partner() : owner;
                if (header.panel == null) return;
                if (partner == null)
                {
                    status.text = "Ortak evde partnerin henüz yok.";
                    header.Add(ActionButton("Ortak evi aç", () => { Open(5); ShowAccount(); }));
                    return;
                }

                var invites = new VisualElement();
                header.Add(invites);
                foreach (var game in LiveGames)
                {
                    var tile = Card(game.Title, game.Description, "menu-card-sage");
                    var feedback = Text("", "menu-status");
                    tile.Add(feedback);
                    CloudButton(tile, "Partnerini davet et", feedback, async () =>
                    {
                        var id = await cloud.Invite(game.Id, partner);
                        if (tile.panel != null) ShowLiveSession(id);
                    });
                }
                var records = await cloud.LiveRecords();
                if (header.panel == null) return;
                if (records != null) Card("Ortak Kule rekoru", $"{(int?)records[cloud.UserId]?["score"] ?? 0} kat");
                JToken previous = null;
                bool loading = false;
                await LoadInvites();
                if (invites.panel != null) invites.schedule.Execute(() => _ = LoadInvites()).Every(1600);
                return;

                async Task LoadInvites()
                {
                    if (loading || invites.panel == null) return;
                    loading = true;
                    try
                    {
                        var list = await cloud.LiveList();
                        if (invites.panel == null || JToken.DeepEquals(previous, list)) return;
                        invites.Clear();
                        previous = list;
                        var sessions = HouseJson.Entries(list).OrderByDescending(i => (long)i.Value["createdAt"]);
                        foreach (var session in sessions)
                        {
                            if (session.Value["closed"] != null) continue;
                            var started = (long?)session.Value["startedAt"];
                            if (started == null && Clock >= (long)session.Value["createdAt"] + 120000) continue;
                            var game = LiveGames.FirstOrDefault(g => g.Id == (string)session.Value["kind"]);
                            var label = started != null ? "Oyunu aç" : (string)session.Value["guest"] == cloud.UserId ? "Gelen davet" : "Bekleyen davet";
                            invites.Add(ActionButton($"{game.Title} · {label}", () => ShowLiveSession(session.Key), "menu-secondary"));
                        }
                    }
                    catch (Exception error) when (error is not OperationCanceledException) { status.text = error.Message; }
                    finally { loading = false; }
                }
            }
            catch (OperationCanceledException) { }
            catch (Exception error) { status.text = error.Message; }
        }

        private void ShowLiveSession(string id)
        {
            ResetContent();
            content.Add(ActionButton("Ortak oyunlara dön", ShowLiveLobby, "menu-secondary"));
            var top = Card("Ortak oyun", null, "menu-card-sage");
            var headline = top.Q<Label>(className: "menu-card-title");
            var status = Text("Oyun yükleniyor…", "menu-game-score");
            var error = Text("", "menu-status");
            var board = new VisualElement();
            top.Add(status);
            top.Add(error);
            top.Add(board);
            var session = new LiveMatch(cloud, id, top, headline, status, error, board, ShowLiveSession);
            session.Connect();
        }

        private sealed class LiveMatch
        {
            private readonly UnityWorld client;
            private readonly string id;
            private readonly VisualElement panel, board;
            private readonly Label headline, status, error;
            private readonly Action<string> rematch;
            private JToken state;
            private JToken[] moves = Array.Empty<JToken>();
            private string kind, host, guest, winner;
            private long startedAt;
            private bool loading, complete, accepted, closed, recorded;
            private int yarnSlot = -1, lastTapSlot = -1;
            private Button yarnTarget;
            private VisualElement sliding;
            private int blockLeft = 30, blockWidth = 40;
            private readonly string[] xox = new string[9];

            public LiveMatch(UnityWorld client, string id, VisualElement panel,
                Label headline, Label status, Label error, VisualElement board, Action<string> rematch)
            {
                this.client = client;
                this.id = id;
                this.panel = panel;
                this.headline = headline;
                this.status = status;
                this.error = error;
                this.board = board;
                this.rematch = rematch;
            }

            public void Connect()
            {
                _ = Poll();
                panel.schedule.Execute(() => _ = Poll()).Every(800);
                panel.schedule.Execute(Tick).Every(32);
            }

            private async Task Poll()
            {
                if (loading || panel.panel == null || !Application.isFocused && !Application.isEditor) return;
                loading = true;
                try
                {
                    var latest = await client.LiveSession(id);
                    if (panel.panel == null) return;
                    if (latest == null) { status.text = "Oyun bulunamadı."; return; }
                    if (JToken.DeepEquals(state, latest)) return;
                    state = latest;
                    Render();
                }
                catch (OperationCanceledException) { }
                catch (Exception ex) { error.text = ex.Message; }
                finally { loading = false; }
            }

            private void Render()
            {
                kind = (string)state["kind"];
                host = (string)state["host"];
                guest = (string)state["guest"];
                startedAt = (long?)state["startedAt"] ?? 0;
                closed = state["closed"] != null;
                headline.text = LiveGames.Single(g => g.Id == kind).Title;
                moves = HouseJson.Entries(state["moves"]).OrderBy(m => int.Parse(m.Key)).Select(m => m.Value).ToArray();
                board.Clear();
                sliding = null;
                yarnTarget = null;
                complete = closed;
                if (startedAt == 0)
                {
                    var expired = Clock - (long)state["createdAt"] >= 120000;
                    status.text = closed ? "Davet kapatıldı." : expired ? "Davetin süresi doldu." : "Davet onayı bekleniyor.";
                    if (!closed && !expired && client.UserId == guest)
                        AddAction("Daveti kabul et", async () => { await client.StartLive(id); accepted = true; await Poll(); });
                    if (!closed && !expired)
                        AddAction("Daveti kapat", async () => { await client.CloseLive(id); await Poll(); });
                    if (expired) AddReplay();
                    return;
                }

                switch (kind)
                {
                    case "xox": DrawXox(); break;
                    case "tower": DrawTower(); break;
                    case "yarn": DrawRace(); break;
                }
                if (!complete) AddAction("Oyunu bitir", async () => { await client.CloseLive(id); await Poll(); });
                if (kind == "yarn" ? Clock >= startedAt + 20000 || closed : complete)
                    AddReplay();
            }

            private bool OwnTurn() => client.UserId == (moves.Length % 2 == 0 ? host : guest);

            private void DrawXox()
            {
                Array.Clear(xox, 0, xox.Length);
                foreach (var move in moves) xox[(int)move["cell"]] = (string)move["uid"];
                winner = Winner(xox);
                complete |= winner != null || moves.Length == 9;
                status.text = closed ? "Oyun kapatıldı." : winner != null ? winner == client.UserId ? "Kazandın!" : "Partnerin kazandı." :
                    complete ? "Berabere." : OwnTurn() ? "Sıra sende." : "Partnerinin sırası.";

                var grid = new VisualElement();
                grid.AddToClassList("menu-game-grid");
                grid.AddToClassList("arcade-grid-three");
                board.Add(grid);
                for (var i = 0; i < xox.Length; i++)
                {
                    var cell = i;
                    var player = xox[i];
                    var tile = ActionButton(player == host ? "X" : player == guest ? "O" : "·", null, "menu-secondary");
                    tile.SetEnabled(!complete && player == null && OwnTurn());
                    tile.clicked += async () =>
                    {
                        await RunCloudAction(panel, error, async () =>
                        {
                            var trial = (string[])xox.Clone();
                            trial[cell] = client.UserId;
                            await client.MoveLive(id, moves.Length, new JObject
                            {
                                ["cell"] = cell, ["ended"] = Winner(trial) != null || moves.Length == 8
                            });
                            await Poll();
                        });
                    };
                    grid.Add(tile);
                }
            }

            private static string Winner(string[] cells)
            {
                foreach (var line in WinLines)
                    if (cells[line[0]] != null && cells[line[0]] == cells[line[1]] && cells[line[0]] == cells[line[2]])
                        return cells[line[0]];
                return null;
            }

            private void DrawTower()
            {
                var top = moves.LastOrDefault();
                blockLeft = (int?)top?["left"] ?? 30;
                blockWidth = (int?)top?["width"] ?? 40;
                var layers = moves.Where(m => (int)m["width"] > 0).ToArray();
                complete |= blockWidth == 0 || moves.Length == 20;
                status.text = closed ? "Oyun kapatıldı." : complete ? $"{layers.Length} kat · Oyun bitti." :
                    $"{layers.Length} kat · {(OwnTurn() ? "Sıra sende" : "Partnerinin sırası")}";
                var arena = new VisualElement();
                arena.AddToClassList("arcade-tower");
                board.Add(arena);
                if (layers.Length < 9) DrawBlock(arena, 30, 40, layers.Length + 1, false);
                var height = 1;
                foreach (var layer in layers.Reverse().Take(9))
                    DrawBlock(arena, (int)layer["left"], (int)layer["width"], height++, false);
                if (!complete)
                {
                    sliding = DrawBlock(arena, MovingX(), blockWidth, 0, true);
                    var button = AddAction("Tuğlayı bırak", async () =>
                    {
                        var x = MovingX();
                        var left = Math.Max(x, blockLeft);
                        var width = Math.Max(0, Math.Min(x, blockLeft) + blockWidth - left);
                        await client.MoveLive(id, moves.Length, new JObject
                        {
                            ["x"] = x, ["left"] = left, ["width"] = width, ["ended"] = width == 0 || moves.Length == 19
                        });
                        await Poll();
                    });
                    button.SetEnabled(OwnTurn());
                }
                else if (!closed && !recorded)
                {
                    recorded = true;
                    _ = RecordTower(layers.Length);
                }
            }

            private async Task RecordTower(int floors)
            {
                try
                {
                    var records = await client.LiveRecords();
                    foreach (var user in new[] { host, guest })
                        if ((int?)records?[user]?["score"] is not int previous || floors > previous)
                            await client.SaveLiveRecord(id, user, floors);
                }
                catch (OperationCanceledException) { }
                catch (Exception ex) { error.text = ex.Message; }
            }

            private int MovingX() => (int)Math.Round((Math.Sin((Clock - startedAt) / 650d) + 1d) * 50d);

            private static VisualElement DrawBlock(VisualElement arena, int x, int width, int layer, bool moving)
            {
                var block = new VisualElement();
                block.AddToClassList(moving ? "arcade-moving-block" : "arcade-block");
                block.style.left = Length.Percent(x / 1.45f);
                block.style.width = Length.Percent(width / 1.45f);
                block.style.top = Length.Percent(9 + layer * 7.8f);
                arena.Add(block);
                return block;
            }

            private void DrawRace()
            {
                if (closed) { status.text = "Oyun kapatıldı."; return; }
                if (Clock >= startedAt + 20000)
                {
                    complete = true;
                    RenderRaceStatus(0);
                    return;
                }
                var arena = new VisualElement();
                arena.AddToClassList("arcade-tower");
                board.Add(arena);
                yarnTarget = ActionButton("Yumak", null);
                yarnTarget.AddToClassList("arcade-yarn-target");
                arena.Add(yarnTarget);
                yarnTarget.clicked += async () =>
                {
                    var slot = (int)((Clock - startedAt) / 500L);
                    if (slot < 0 || slot >= 40 || slot == lastTapSlot || state["moves"] is JArray arr && slot < arr.Count && arr[slot]?.Type != JTokenType.Null ||
                        state["moves"] is JObject obj && obj[slot.ToString()] != null) return;
                    lastTapSlot = slot;
                    try { await client.MoveLive(id, slot, new JObject()); await Poll(); }
                    catch (OperationCanceledException) { }
                    catch (Exception ex) { error.text = ex.Message; }
                };
                yarnSlot = -1;
                Tick();
            }

            private void Tick()
            {
                if (state == null) return;
                if (startedAt == 0)
                {
                    var expired = !closed && !accepted && Clock - (long)state["createdAt"] >= 120000;
                    if (expired && status.text == "Davet onayı bekleniyor.") Render();
                    return;
                }
                if (closed || complete) return;
                if (sliding != null) sliding.style.left = Length.Percent(MovingX() / 1.45f);
                if (yarnTarget == null) return;
                var remaining = Math.Max(0, startedAt + 20000L - Clock);
                if (remaining == 0) { Render(); return; }
                RenderRaceStatus((remaining + 999) / 1000);
                var slot = (int)((Clock - startedAt) / 500L);
                if (slot == yarnSlot) return;
                yarnSlot = slot;
                var seed = (uint)(int)state["seed"];
                var random = unchecked(seed + (uint)slot * 2654435761u);
                random = unchecked((random ^ (random >> 16)) * 2246822507u);
                yarnTarget.style.left = Length.Percent(8 + random % 65u);
                yarnTarget.style.top = Length.Percent(8 + (random >> 8) % 65u);
            }

            private void RenderRaceStatus(long seconds)
            {
                var mine = moves.Count(m => (string)m["uid"] == client.UserId);
                var other = moves.Length - mine;
                var result = mine == other ? "Berabere" : mine > other ? "Kazandın" : "Partnerin kazandı";
                var text = seconds > 0 ? $"{seconds} sn" : result;
                var value = $"{text} · Sen {mine}, Partnerin {other}";
                if (status.text != value) status.text = value;
            }

            private Button AddAction(string label, Func<Task> action)
            {
                var button = ActionButton(label, null, "menu-secondary");
                button.clicked += async () => await RunCloudAction(panel, error, action);
                board.Add(button);
                return button;
            }

            private void AddReplay() => AddAction("Yeniden davet et", async () =>
            {
                var next = await client.Invite(kind, client.UserId == host ? guest : host);
                if (panel.panel != null) rematch(next);
            });

        }
    }
}
