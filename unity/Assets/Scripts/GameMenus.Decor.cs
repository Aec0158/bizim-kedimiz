using System;
using System.Collections.Generic;
using System.Linq;
using BizimKedimiz.Data;
using BizimKedimiz.Decor;
using BizimKedimiz.Editing;
using UnityEngine;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    // Dekor: mağazadaki tüy renkleri ve duvar kâğıtları, oda görünümü kaydının nereye yazılacağı ve tablo görüntüleyici.
    internal sealed partial class GameMenus
    {
        private const int LooksShopTab = 2;
        private VisualElement artViewer;

        /// <summary>Düzenleyicinin ihtiyaç duyduğu ana menü bağlantılarını kurar (kurucu bir kez çağırır).</summary>
        private void BindDecor()
        {
            // Oda görünümü eşya düzeniyle aynı yerde: ortak 3B ev açıkken ortak evde, değilse cihazda.
            RoomLooks.Resolver = () => sharedFurnishings != null && home != null
                ? new RoomLooks.Source(home, HomePath, HomeUser, true)
                : (RoomLooks.Source?)null;
            DecorBridge.Stars = async () => (await LoadLedger()).Stars;
            DecorBridge.OpenShop = () =>
            {
                shopTab = LooksShopTab;
                Open(Array.FindIndex(Tabs, tab => tab.Id == "shop"));
            };
            DecorBridge.ShowArt = ShowArtViewer;
            _ = RefreshOwnedQuietly();
        }

        /// <summary>Yerel evde alınan duvar kâğıtları mağaza açılmadan da düzenleyicide açık görünsün.</summary>
        private async System.Threading.Tasks.Task RefreshOwnedQuietly()
        {
            try { await RefreshOwned(); }
            catch (Exception error) { Debug.LogWarning("Sahip olunan ürünler okunamadı: " + error.Message); }
        }

        private static string OfferTitle(string id) => DecorCatalog.Offer(id)?.Title;

        // ---------- Mağaza: tüy ve duvar kâğıdı ----------

        private void ShowLooksShop(VisualElement body, Ledger ledger)
        {
            Section(null, "Tüy ve duvar kâğıdı", $"{DecorCatalog.Offers.Count} ürün", body);
            var grid = Row(body, "menu-shop-grid");
            foreach (var offer in DecorCatalog.Offers)
            {
                var card = new VisualElement();
                card.AddToClassList("menu-product");
                var thumb = new VisualElement();
                thumb.AddToClassList("menu-product-thumb");
                thumb.AddToClassList("decor-offer-thumb");
                if (offer.Kind == "wallpaper")
                    thumb.style.backgroundImage = Background.FromTexture2D(DecorTextures.Wall(offer.Value, "#f6efdb"));
                else
                {
                    ColorUtility.TryParseHtmlString(offer.Color, out var coat);
                    var swatch = new VisualElement();
                    swatch.AddToClassList("decor-offer-coat");
                    swatch.style.backgroundColor = coat;
                    swatch.Add(Icon("cat", "decor-offer-glyph"));
                    thumb.Add(swatch);
                }
                card.Add(thumb);
                card.Add(Text(offer.Title, "menu-product-title"));
                card.Add(Text($"{offer.Price} Pati Parası", "menu-product-price"));
                if (offer.Stars > 0) card.Add(Chip($"{offer.Stars} yıldızla açılır", "star", "menu-chip-plain"));
                card.Add(Text(offer.Detail, "menu-product-note"));
                var buy = ActionButton("Satın al", null, "menu-outline");
                card.Add(buy);
                var detail = Text("", "menu-product-note");
                card.Add(detail);
                grid.Add(card);

                var owned = ledger.Owned.Contains(offer.Id) || OwnsDecoration(offer.Id);
                var where = offer.Kind == "coat"
                    ? "Gardıropta: Kedim > Tüy sekmesinden seçebilirsin."
                    : "Oda düzenleyicide: Oda görünümü > Duvar'dan seçebilirsin.";
                detail.text = owned ? (Shared ? "Ortak envanterinizde. " : "Envanterinde. ") + where :
                    ledger.Stars < offer.Stars ? $"{offer.Stars} yıldızda açılır. {offer.Stars - ledger.Stars} yıldız kaldı." :
                    ledger.Coins < offer.Price ? $"{offer.Price - ledger.Coins} Pati Parası eksik." : "Satın almaya hazır.";
                buy.SetEnabled(!owned && ledger.Stars >= offer.Stars && ledger.Coins >= offer.Price);
                buy.text = owned ? "Sahipsiniz" : "Satın al";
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
                        await Buy(new ItemDef { id = offer.Id, title = offer.Title, price = offer.Price, stars = offer.Stars });
                        ResetContent();
                        ShowShop();
                    }
                    catch (Exception error)
                    {
                        detail.text = error.Message;
                        buy.RemoveFromClassList("menu-primary");
                        buy.text = "Satın al";
                        buy.SetEnabled(true);
                    }
                };
            }
        }

        // ---------- Tablo görüntüleyici ----------

        private void ShowArtViewer(string artId, string itemTitle)
        {
            CloseArtViewer();
            var art = DecorCatalog.Art(artId);
            var host = page?.parent;
            if (art == null || host == null) return;
            var texture = ArtLibrary.Load(art.Id);
            var aspect = texture != null ? (float)texture.width / Mathf.Max(1, texture.height) : art.Aspect;

            artViewer = new VisualElement { name = "art-viewer", focusable = true };
            var top = new VisualElement();
            top.AddToClassList("art-viewer-bar");
            top.Add(Text(itemTitle ?? "Tablo", "art-viewer-kicker"));
            var close = IconButton("Kapat", "close", CloseArtViewer, "art-viewer-button");
            top.Add(close);
            artViewer.Add(top);

            var stage = new VisualElement { name = "art-viewer-stage" };
            var image = new VisualElement { name = "art-viewer-image", pickingMode = PickingMode.Ignore };
            if (texture != null) image.style.backgroundImage = Background.FromTexture2D(texture);
            else image.Add(Text("Görsel yüklenemedi.", "art-viewer-meta"));
            stage.Add(image);
            artViewer.Add(stage);

            var scale = 1f;
            var offset = Vector2.zero;
            var fitted = Vector2.one;
            void Apply()
            {
                var frame = stage.layout.size;
                if (float.IsNaN(frame.x) || frame.x <= 0) return;
                var maxX = Mathf.Max(0, (fitted.x * scale - frame.x) * .5f);
                var maxY = Mathf.Max(0, (fitted.y * scale - frame.y) * .5f);
                offset = new Vector2(Mathf.Clamp(offset.x, -maxX, maxX), Mathf.Clamp(offset.y, -maxY, maxY));
                image.style.scale = new Scale(new Vector3(scale, scale, 1));
                image.style.translate = new Translate(offset.x, offset.y);
            }
            void Zoom(float next)
            {
                scale = Mathf.Clamp(next, 1f, 6f);
                if (scale <= 1.001f) offset = Vector2.zero;
                Apply();
            }
            stage.RegisterCallback<GeometryChangedEvent>(_ =>
            {
                var frame = stage.layout.size;
                if (float.IsNaN(frame.x) || frame.x <= 0 || frame.y <= 0) return;
                var width = Mathf.Min(frame.x, frame.y * aspect);
                fitted = new Vector2(width, width / aspect);
                image.style.width = fitted.x;
                image.style.height = fitted.y;
                image.style.left = (frame.x - fitted.x) * .5f;
                image.style.top = (frame.y - fitted.y) * .5f;
                Apply();
            });

            // Dokunma: tek parmakla kaydır, iki parmakla yakınlaştır, çift dokunuşla 2,5× / sığdır.
            var pointers = new Dictionary<int, Vector2>();
            float pinchStart = 0, scaleStart = 1, lastTap = -1;
            var travel = 0f;
            float Spread()
            {
                var points = pointers.Values.Take(2).ToArray();
                return points.Length < 2 ? 0 : Vector2.Distance(points[0], points[1]);
            }
            stage.RegisterCallback<PointerDownEvent>(e =>
            {
                pointers[e.pointerId] = e.position;
                stage.CapturePointer(e.pointerId);
                if (pointers.Count == 1) travel = 0;
                if (pointers.Count == 2)
                {
                    pinchStart = Spread();
                    scaleStart = scale;
                }
                e.StopPropagation();
            });
            stage.RegisterCallback<PointerMoveEvent>(e =>
            {
                if (!pointers.TryGetValue(e.pointerId, out var previous)) return;
                var current = (Vector2)e.position;
                pointers[e.pointerId] = current;
                travel += (current - previous).magnitude;
                if (pointers.Count >= 2)
                {
                    if (pinchStart > 1) Zoom(scaleStart * Spread() / pinchStart);
                }
                else if (scale > 1.001f)
                {
                    offset += current - previous;
                    Apply();
                }
                e.StopPropagation();
            });
            void Release(int id, bool tap)
            {
                if (!pointers.Remove(id)) return;
                if (stage.HasPointerCapture(id)) stage.ReleasePointer(id);
                if (pointers.Count == 1)
                {
                    pinchStart = 0;
                    travel = 99;
                }
                if (!tap || pointers.Count > 0 || travel > 12) return;
                var now = Time.unscaledTime;
                if (lastTap > 0 && now - lastTap < .35f)
                {
                    Zoom(scale > 1.2f ? 1f : 2.5f);
                    lastTap = -1;
                }
                else lastTap = now;
            }
            stage.RegisterCallback<PointerUpEvent>(e => { Release(e.pointerId, true); e.StopPropagation(); });
            stage.RegisterCallback<PointerCancelEvent>(e => Release(e.pointerId, false));
            stage.RegisterCallback<WheelEvent>(e =>
            {
                Zoom(scale * (e.delta.y < 0 ? 1.15f : 1 / 1.15f));
                e.StopPropagation();
            });

            var tools = new VisualElement();
            tools.AddToClassList("art-viewer-tools");
            tools.Add(ActionButton("−", () => Zoom(scale / 1.4f), "art-viewer-button"));
            tools.Add(ActionButton("Sığdır", () => Zoom(1f), "art-viewer-button"));
            tools.Add(ActionButton("+", () => Zoom(scale * 1.4f), "art-viewer-button"));
            artViewer.Add(tools);

            var caption = new VisualElement();
            caption.AddToClassList("art-viewer-caption");
            caption.Add(Text(art.Title, "art-viewer-title"));
            var by = string.Join(" · ", new[] { art.Artist, art.Collection }.Where(s => !string.IsNullOrEmpty(s)));
            if (by.Length > 0) caption.Add(Text(by, "art-viewer-meta"));
            caption.Add(Text("Kaynak ve lisans: " + art.Credit, "art-viewer-meta"));
            if (!string.IsNullOrEmpty(art.Source))
            {
                var source = art.Source;
                caption.Add(ActionButton("Kaynağı aç", () => Application.OpenURL(source), "art-viewer-link"));
            }
            artViewer.Add(caption);

            artViewer.RegisterCallback<KeyDownEvent>(e =>
            {
                if (e.keyCode != KeyCode.Escape) return;
                CloseArtViewer();
                e.StopPropagation();
            });
            host.Add(artViewer);
            house.pointerBlockers.Add(BlocksArtViewer);
            artViewer.Focus();
        }

        private bool BlocksArtViewer(Vector2 screen) => artViewer?.panel != null;

        private void UnbindDecor()
        {
            CloseArtViewer();
            RoomLooks.Resolver = null;
            DecorBridge.Stars = null;
            DecorBridge.OpenShop = null;
            DecorBridge.ShowArt = null;
        }

        private void CloseArtViewer()
        {
            if (artViewer == null) return;
            artViewer.RemoveFromHierarchy();
            artViewer = null;
            house.pointerBlockers.Remove(BlocksArtViewer);
        }
    }
}
