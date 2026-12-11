using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    // Partner hediyeleri: Ayarlar > Hediyeler sayfası (gönder, geçmiş), Mağaza > Hediyeler sekmesi (stok al) ve
    // ana ekrandaki "Sürpriz var" göstergesi (dokununca hediye açılır). Kurallar ve şema eski uygulamayla aynı
    // (sharedLife.js): kişi başına günde tek hediye, home/gifts/{owner|partner}/{yuva}, stok home/shop/stock/{id}.
    internal sealed partial class GameMenus
    {
        private static readonly string[] ConfettiIcons = { "heartfill", "sparkle", "star" };
        private static readonly Color[] ConfettiColors =
        {
            new Color32(0xe8, 0x79, 0x8a, 255), new Color32(0xf2, 0xa6, 0x5a, 255), new Color32(0x7a, 0xa6, 0xdc, 255),
            new Color32(0xb4, 0x56, 0x6a, 255), new Color32(0xe7, 0xa9, 0x3c, 255), new Color32(0x7b, 0x63, 0xa6, 255)
        };

        private Button surpriseButton;
        private Label surpriseLabel;
        private VisualElement giftOverlay;
        private List<Gift> unreadGifts = new();
        private bool surpriseLoading;
        private string giftPick = "flower";

        // ---------- Ana ekran: "Sürpriz var" ----------

        private void BuildSurprise(VisualElement root)
        {
            surpriseButton = new Button(OpenNextSurprise) { name = "home-surprise" };
            surpriseButton.AddToClassList("home-surprise");
            surpriseButton.style.display = DisplayStyle.None;
            surpriseButton.Add(Icon("sparkle", "home-surprise-icon"));
            surpriseLabel = new Label("Sürpriz var");
            surpriseLabel.AddToClassList("home-surprise-label");
            surpriseButton.Add(surpriseLabel);
            root.Add(surpriseButton);

            house.pointerBlockers.Add(BlocksSurprise);
            HouseServices.Changed += OnSurpriseChanged;
            surpriseButton.schedule.Execute(() => _ = RefreshSurprises()).Every(4000);
            surpriseButton.schedule.Execute(UpdateSurprise).Every(300);
            surpriseButton.schedule.Execute(() => surpriseButton.ToggleInClassList("home-surprise-big")).Every(900);
            _ = RefreshSurprises();
        }

        private void DisposeSurprise()
        {
            HouseServices.Changed -= OnSurpriseChanged;
            if (house != null) house.pointerBlockers.Remove(BlocksSurprise);
            CloseGiftOverlay();
            surpriseButton?.RemoveFromHierarchy();
            surpriseButton = null;
        }

        private void OnSurpriseChanged() => _ = RefreshSurprises();

        private bool BlocksSurprise(Vector2 screen)
        {
            if (giftOverlay?.panel != null) return true;
            if (surpriseButton?.panel == null || surpriseButton.resolvedStyle.display == DisplayStyle.None) return false;
            var point = RuntimePanelUtils.ScreenToPanel(surpriseButton.panel, new Vector2(screen.x, Screen.height - screen.y));
            return surpriseButton.worldBound.Contains(point);
        }

        private async Task RefreshSurprises()
        {
            if (surpriseLoading || surpriseButton?.panel == null) return;
            surpriseLoading = true;
            try
            {
                if (!Shared) unreadGifts = new List<Gift>();
                else unreadGifts = GiftModel.Unread(GiftModel.List(await HomeDb.Read(HomePath + "/gifts")), HomeUser);
                UpdateSurprise();
            }
            catch (Exception error) { Debug.LogWarning("Sürprizler okunamadı: " + error.Message); }
            finally { surpriseLoading = false; }
        }

        /// <summary>Göstergeyi yalnız ana ekran görünürken ve okunmamış sürpriz varken gösterir.</summary>
        private void UpdateSurprise()
        {
            if (surpriseButton?.panel == null) return;
            var visible = unreadGifts.Count > 0 && giftOverlay == null && page.style.display != DisplayStyle.Flex &&
                homeCard?.resolvedStyle.display != DisplayStyle.None;
            surpriseButton.style.display = visible ? DisplayStyle.Flex : DisplayStyle.None;
            if (unreadGifts.Count > 0)
                surpriseLabel.text = unreadGifts.Count > 1 ? $"Sürpriz var · {unreadGifts.Count}" : "Sürpriz var";
        }

        private void OpenNextSurprise()
        {
            if (unreadGifts.Count == 0 || giftOverlay != null) return;
            ShowGiftReveal(unreadGifts[0], () => _ = RefreshSurprises());
        }

        // ---------- Hediyeyi aç: kutlama ----------

        private void CloseGiftOverlay()
        {
            giftOverlay?.RemoveFromHierarchy();
            giftOverlay = null;
        }

        /// <summary>Hediyeyi açar, açıldı olarak işaretler ve küçük bir kutlama gösterir.</summary>
        private void ShowGiftReveal(Gift gift, Action closed)
        {
            CloseGiftOverlay();
            var root = page.parent;
            if (root == null) return;
            var kind = GiftCatalog.Get(gift.Kind);
            var sender = NameOf(gift.Sender, "Partnerin");

            var overlay = new VisualElement { name = "gift-overlay" };
            overlay.AddToClassList("gift-overlay");
            var card = new VisualElement();
            card.AddToClassList("gift-card");
            overlay.Add(card);
            var stage = new VisualElement();
            stage.AddToClassList("gift-stage");
            card.Add(stage);
            var hero = new VisualElement();
            hero.AddToClassList("gift-hero");
            hero.Add(Icon(kind?.Icon ?? "sparkle", "gift-hero-icon"));
            stage.Add(hero);
            var title = Text($"{sender} sana bir sürpriz gönderdi!", "gift-title");
            var sub = Text("Açılıyor…", "gift-sub");
            var note = Text("", "gift-note");
            note.style.display = DisplayStyle.None;
            card.Add(title);
            card.Add(sub);
            card.Add(note);
            var actions = Row(card, "gift-actions");
            var retry = ActionButton("Yeniden dene", null, "gift-primary");
            retry.style.display = DisplayStyle.None;
            var close = ActionButton("Kapat", () =>
            {
                CloseGiftOverlay();
                UpdateSurprise();
                closed?.Invoke();
            }, "gift-secondary");
            actions.Add(retry);
            actions.Add(close);
            root.Add(overlay);
            giftOverlay = overlay;
            UpdateSurprise();

            async void Reveal()
            {
                retry.style.display = DisplayStyle.None;
                sub.text = "Açılıyor…";
                try { await AcknowledgeGift(gift); }
                catch (Exception error)
                {
                    if (overlay.panel == null) return;
                    sub.text = error is InvalidOperationException ? error.Message : "Sürpriz açılamadı. Bağlantını kontrol edip yeniden dene.";
                    retry.style.display = DisplayStyle.Flex;
                    return;
                }
                unreadGifts.RemoveAll(g => g.Lane == gift.Lane && g.Day == gift.Day);
                if (overlay.panel == null) return;
                title.text = "Sürpriz açıldı";
                sub.text = $"{sender} · {kind?.Phrase ?? "Bir sürpriz"}";
                note.text = string.IsNullOrWhiteSpace(gift.Note) ? "İyi ki varsın!" : gift.Note;
                note.style.display = DisplayStyle.Flex;
                hero.AddToClassList("gift-hero-open");
                Celebrate(stage);
            }

            retry.clicked += Reveal;
            overlay.schedule.Execute(Reveal).StartingIn(350);
        }

        /// <summary>Kalpler, yıldızlar ve parıltılar kutudan etrafa saçılıp kaybolur.</summary>
        private static void Celebrate(VisualElement stage)
        {
            const int pieces = 18;
            var random = new System.Random();
            for (var i = 0; i < pieces; i++)
            {
                var piece = Icon(ConfettiIcons[i % ConfettiIcons.Length], "gift-confetti");
                piece.style.unityBackgroundImageTintColor = ConfettiColors[i % ConfettiColors.Length];
                stage.Add(piece);
                var angle = (i + (float)random.NextDouble() * .6f) / pieces * Mathf.PI * 2f;
                var distance = 80f + (float)random.NextDouble() * 90f;
                var target = new Vector2(Mathf.Cos(angle) * distance * 1.3f, Mathf.Sin(angle) * distance - 18f);
                piece.schedule.Execute(() =>
                {
                    piece.style.translate = new Translate(target.x, target.y);
                    piece.style.opacity = 0f;
                }).StartingIn(40 + i * 12);
                piece.schedule.Execute(() => piece.RemoveFromHierarchy()).StartingIn(1900);
            }
        }

        /// <summary>Alıcı olarak hediyeyi açıldı işaretler (eski acknowledgeSharedGift).</summary>
        private async Task AcknowledgeGift(Gift gift)
        {
            if (!Shared || gift.Recipient != HomeUser) throw new InvalidOperationException("Bu sürpriz sana gönderilmemiş.");
            var state = GiftModel.OpenState(await HomeDb.Read($"{HomePath}/gifts/{gift.Lane}/{gift.Slot}"), gift, HomeUser);
            if (state == "done") return;
            if (state != "open") throw new InvalidOperationException(state);
            await HomeDb.Update(HomePath, new Dictionary<string, object>
            {
                [$"gifts/{gift.Lane}/{gift.Slot}/openedAt"] = HouseJson.Timestamp
            });
        }

        // ---------- Hediye gönder ----------

        private async Task SendGift(string kindId, string note)
        {
            if (!Shared || string.IsNullOrEmpty(partnerUid)) throw new InvalidOperationException("Partnerin katıldığında sürpriz gönderebilirsin.");
            var kind = GiftCatalog.Get(kindId) ?? throw new InvalidOperationException("Hediye bilgilerini kontrol et.");
            var now = NowMs;
            var members = await HomeDb.Read(HomePath + "/members");
            var lane = GiftModel.Lane((string)members?["ownerUid"], HomeUser);
            var slot = GiftModel.Slot(now);
            var gift = GiftModel.Prepare(HomeUser, partnerUid, kindId, note, now, await HomeDb.Read($"{HomePath}/gifts/{lane}/{slot}"));
            var patch = new Dictionary<string, object> { [$"gifts/{lane}/{slot}"] = GiftModel.Record(gift, HouseJson.Timestamp) };
            if (kind.Shop)
                patch[$"shop/stock/{kindId}"] = GiftModel.StockAfterSend(kind, GiftModel.StockOf(await HomeDb.Read(HomePath + "/shop/stock"), kindId));
            await HomeDb.Update(HomePath, patch);
        }

        // ---------- Ayarlar > Hediyeler ----------

        private async void ShowGifts()
        {
            SettingsDetail("Hediyeler");
            Card("Küçük bir sürpriz", "Partnerine güzel bir gün dile. Her gün bir küçük hatıra gönderebilirsin. " +
                "İsteğe bağlı notun ortak evinizde saklanır; oda üyeleri sürpriz geçmişini görebilir.", "menu-card-berry");
            var body = new VisualElement();
            content.Add(body);
            await EnsureHome();
            if (body.panel == null) return;
            await FillGifts(body);
        }

        private static VisualElement BodyCard(VisualElement parent, string heading, string detail = null, string accent = null)
        {
            var card = new VisualElement();
            card.AddToClassList("menu-card");
            if (accent != null) card.AddToClassList(accent);
            if (heading != null) card.Add(Text(heading, "menu-card-title"));
            if (detail != null) card.Add(Text(detail));
            parent.Add(card);
            return card;
        }

        private string GiftDate(long at) =>
            DateTimeOffset.FromUnixTimeMilliseconds(at).ToOffset(TimeSpan.FromHours(3)).ToString("d MMMM", Turkish);

        private async Task FillGifts(VisualElement body, string notice = null)
        {
            JToken giftsNode, stockNode;
            try
            {
                giftsNode = await HomeDb.Read(HomePath + "/gifts");
                stockNode = await HomeDb.Read(HomePath + "/shop/stock");
            }
            catch (Exception error)
            {
                if (body.panel == null) return;
                body.Clear();
                BodyCard(body, "Hediyeler yüklenemedi", error.Message);
                return;
            }
            if (body.panel == null) return;
            body.Clear();
            var gifts = GiftModel.List(giftsNode);
            var me = HomeUser;
            var unread = GiftModel.Unread(gifts, me);
            if (notice != null) body.Add(Text(notice, "menu-status"));

            if (unread.Count > 0)
            {
                var waiting = BodyCard(body, "Sana bir sürpriz var", $"{unread.Count} okunmamış sürpriz seni bekliyor.", "menu-card-sage");
                waiting.Add(ActionButton("Sürprizi aç", () => ShowGiftReveal(unread[0], () => _ = Reload()), "menu-primary"));
            }

            if (!Shared)
            {
                var local = BodyCard(body, "Henüz tek başınasın", "Partnerinle ortak eve katılınca birbirinize sürpriz gönderebilirsiniz.");
                local.Add(ActionButton("Ortak eve katıl", ShowAccount, "menu-soft-button"));
            }
            else BuildGiftComposer(body, gifts, stockNode, Reload);

            Section(null, "Sürpriz geçmişi", gifts.Count == 0 ? null : $"Son {Math.Min(gifts.Count, GiftModel.HistoryLimit)}", body);
            if (gifts.Count == 0) body.Add(Text("Henüz sürpriz yok. İlk küçük hatırayı sen gönder ♡", "menu-copy"));
            foreach (var gift in gifts.Take(GiftModel.HistoryLimit))
            {
                var kind = GiftCatalog.Get(gift.Kind);
                var mine = gift.Sender == me;
                var waitingForMe = gift.Recipient == me && !gift.Opened;
                var row = BodyCard(body, null);
                var top = Row(row, "menu-profile-row");
                var badge = new VisualElement();
                badge.AddToClassList("menu-round-icon");
                badge.AddToClassList(mine ? "tint-sky" : "tint-berry");
                badge.Add(Icon(waitingForMe ? "sparkle" : kind?.Icon ?? "sparkle", "menu-round-glyph"));
                top.Add(badge);
                var copy = new VisualElement();
                copy.AddToClassList("menu-list-copy");
                copy.Add(Text(mine ? $"Gönderdiğin sürpriz · {kind?.Phrase}" : waitingForMe ? "Sana bir sürpriz var" : $"{NameOf(gift.Sender, "Partnerin")} · {kind?.Phrase}", "menu-list-title"));
                copy.Add(Text($"{GiftDate(gift.At)} · {(gift.Opened ? "Açıldı" : "Henüz açılmadı")}", "menu-list-detail"));
                top.Add(copy);
                if (!waitingForMe && !string.IsNullOrWhiteSpace(gift.Note)) row.Add(Text(gift.Note, "gift-history-note"));
            }

            Task Reload() => FillGifts(body);
        }

        private void BuildGiftComposer(VisualElement body, List<Gift> gifts, JToken stockNode, Func<Task> reload)
        {
            var canSend = !string.IsNullOrEmpty(partnerUid);
            var sentToday = GiftModel.SentToday(gifts, HomeUser, NowMs);
            var card = BodyCard(body, "Sürpriz gönder",
                !canSend ? "Partnerin katıldığında sürpriz gönderebilirsin." :
                sentToday ? "Bugünün sürprizini gönderdin. Yarın yeniden gönderebilirsin." : $"{PartnerName} için bir hediye seç.");
            if (GiftCatalog.Get(giftPick) == null) giftPick = "flower";
            var grid = Row(card, "gift-kind-grid");
            var tiles = new Dictionary<string, Button>();
            var send = ActionButton("Sürpriz gönder", null, "menu-primary");
            var status = Text("", "menu-status");
            var note = new TextField { maxLength = GiftModel.NoteLimit, multiline = true };
            note.AddToClassList("gift-note-field");
            note.textEdition.placeholder = "Küçük notun (isteğe bağlı)";

            int StockFor(GiftKind kind) => kind.Shop ? GiftModel.StockOf(stockNode, kind.Id) : int.MaxValue;

            void Refresh()
            {
                var kind = GiftCatalog.Get(giftPick);
                foreach (var (id, tile) in tiles) tile.EnableInClassList("gift-kind-selected", id == giftPick);
                var empty = kind.Shop && StockFor(kind) < 1;
                send.text = sentToday ? "Bugünün sürprizi gönderildi" : empty ? "Stokta yok" : "Sürpriz gönder";
                send.SetEnabled(canSend && !sentToday && !empty);
            }

            foreach (var kind in GiftCatalog.All)
            {
                var pick = kind;
                var stock = StockFor(kind);
                var tile = new Button(() => { giftPick = pick.Id; Refresh(); });
                tile.AddToClassList("gift-kind");
                tile.EnableInClassList("gift-kind-empty", stock < 1);
                tile.Add(Icon(kind.Icon, "gift-kind-icon"));
                tile.Add(Text(kind.Title, "gift-kind-title"));
                tile.Add(Text(kind.Shop ? $"Stok: {stock}" : "Ücretsiz", "gift-kind-sub"));
                tiles[kind.Id] = tile;
                grid.Add(tile);
            }
            card.Add(ActionButton("Mağazadan hediye al", () => { shopTab = 2; Open(4); }, "menu-text-button"));
            card.Add(note);
            card.Add(send);
            card.Add(status);

            send.clicked += async () =>
            {
                send.SetEnabled(false);
                status.text = "Kaydediliyor…";
                try
                {
                    await SendGift(giftPick, note.value);
                    await reload();
                }
                catch (Exception error)
                {
                    if (card.panel == null) return;
                    status.text = error.Message;
                    Refresh();
                }
            };
            Refresh();
            if (sentToday || !canSend)
            {
                note.SetEnabled(false);
                foreach (var tile in tiles.Values) tile.SetEnabled(false);
            }
        }

        // ---------- Mağaza > Hediyeler ----------

        private void ShowGiftShop(VisualElement body, Ledger ledger)
        {
            Section(null, "Hediyeler", $"En fazla {GiftCatalog.MaxStock} adet", body);
            body.Add(Text("Aldığın hediyeler stokta bekler. Hediyeler sayfasından partnerine gönderince bir adet düşer.", "menu-copy"));
            var grid = Row(body, "menu-shop-grid");
            foreach (var kind in GiftCatalog.Shop)
            {
                var item = kind;
                ledger.Stock.TryGetValue(item.Id, out var stock);
                var card = new VisualElement();
                card.AddToClassList("menu-product");
                var thumb = new VisualElement();
                thumb.AddToClassList("menu-product-thumb");
                thumb.AddToClassList("tint-" + new[] { "berry", "honey", "sky", "lilac" }[grid.childCount % 4]);
                thumb.Add(Icon(item.Icon, "menu-product-glyph"));
                card.Add(thumb);
                card.Add(Text(item.Title, "menu-product-title"));
                card.Add(Text($"{item.Price} Pati Parası", "menu-product-price"));
                if (item.Stars > 0) card.Add(Chip($"{item.Stars} yıldızla açılır", "star", "menu-chip-plain"));
                card.Add(Text(item.Detail, "menu-product-note"));
                card.Add(Chip($"Stok: {stock}", "heartfill", "menu-chip-soft"));
                var buy = ActionButton("Satın al", null, "menu-outline");
                card.Add(buy);
                var detail = Text("", "menu-product-note");
                card.Add(detail);
                grid.Add(card);

                var error = GiftModel.PurchaseError(item, ledger.Stars, ledger.Coins, stock, ledger.Count);
                detail.text = error ?? "Satın almaya hazır.";
                buy.SetEnabled(error == null);
                buy.clicked += async () =>
                {
                    if (buy.text == "Satın al")
                    {
                        buy.text = "Onayla";
                        buy.AddToClassList("menu-primary");
                        return;
                    }
                    buy.SetEnabled(false);
                    try
                    {
                        await BuyGift(item);
                        ResetContent();
                        ShowShop();
                    }
                    catch (Exception failure)
                    {
                        detail.text = failure.Message;
                        buy.RemoveFromClassList("menu-primary");
                        buy.text = "Satın al";
                        buy.SetEnabled(true);
                    }
                };
            }
            var send = ActionButton("Hediye gönder", () => { Open(5); ShowGifts(); }, "menu-soft-button");
            body.Add(send);
        }

        /// <summary>Mevcut satın alma defterine yazar (shop/meta, shop/purchases) ve hediye stoğunu bir artırır.</summary>
        private async Task BuyGift(GiftKind kind)
        {
            var ledger = await LoadLedger();
            ledger.Stock.TryGetValue(kind.Id, out var stock);
            var error = GiftModel.PurchaseError(kind, ledger.Stars, ledger.Coins, stock, ledger.Count);
            if (error != null) throw new InvalidOperationException(error);
            var legacy = Shared ? 0 : Wallet().purchases.Sum(p => p.paid);
            await HomeDb.Update(HomePath, new Dictionary<string, object>
            {
                ["shop/meta/spent"] = ledger.Spent - legacy + kind.Price,
                ["shop/meta/count"] = ledger.Count + 1,
                [$"shop/purchases/{ledger.Count}"] = new Dictionary<string, object>
                {
                    ["item"] = kind.Id, ["price"] = kind.Price, ["at"] = HouseJson.Timestamp, ["by"] = HomeUser, ["source"] = "coins"
                },
                [$"shop/stock/{kind.Id}"] = stock + 1
            });
        }
    }
}
