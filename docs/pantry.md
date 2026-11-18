# Kiler (ortak stok)

Feeding the cat, changing its water and changing its litter now use stock from a pantry (the
"kiler") that both partners share. Stock is bought with Pati Parası through the existing shop
ledger. Treats (özel mamalar) can be given at any time.

- Catalogue, the single source of truth: `src/pantryCatalog.js`
- Pure logic (patches, summaries, treat math): `src/pantryModel.js`
- Database glue: `src/pantryActions.js`, with the App hooks in `src/usePantry.jsx`
- UI: `src/PantryPanel.jsx` (shop category and sheet) and `src/PantryStrip.jsx` (care area and counts)
- Rules: `scripts/pantry-rules.mjs`, applied by `node scripts/shop-rules.mjs`

## Data model

`rooms/{room}/pantry`:

| Path | Meaning |
|---|---|
| `starterGranted: {by, at}` | Written once. Grants the free starter kit in the same update. |
| `stock/{variety}: Number` | Amount left in base units: g (dry and wet food), ml (water and litter), pieces (treats). |
| `inUse/{food\|water\|litter}: variety` | The variety the next feed or change uses. Either partner can set it. |
| `use/{food\|water\|litter}: {variety, at}` | The last consumption. It is only valid with exactly one portion out of that variety. |
| `treat: {variety, by, at, chain, joy}` | The last treat. `chain` counts the treats given within 3 h. `joy` is the capped joy bonus. |

A pack purchase is an ordinary `shop/purchases/{n}` row,
`{item:'drySomon_3000', price:135, amount:3000, by, at, source:'coins'}`. It is written together
with `shop/meta` and `pantry/stock/drySomon` in a single multi-path update. Because the coin
balance is the coins earned minus the ledger (`shopState`), it stays consistent and cannot go
negative.

## Rules (summary)

- Stock only increases in two cases:
  - a new purchase row in the same update whose item is `{variety}_…`, with an amount and price that match the catalogue exactly;
  - the one-time starter kit, while `starterGranted` is being created.
- Stock only decreases by exactly one portion, and only together with the matching action:
  - **Food (60 g dry or 85 g wet):** a new `careLog` feed entry plus `use/food` with `at == now`. The careLog feed rule also requires `pantry/use/food/at == now`, so a room with no food cannot feed.
  - **Water (0,5 L) and litter (2,5 L):** `houseCare/{kind}` with `at == now`. The houseCare rule also requires `pantry/use/{kind}/at == now`.
  - **Treats (one piece):** `treat.at == now`. Treats have no cooldown and do not change the hunger stat.
- Stock is an integer from 0 to 500 000, and only catalogue varieties are allowed.
- Only room members can read or write, and a room cannot be created with a pantry already in it.

## Portions and effects

| Type | Portion | Effect |
|---|---|---|
| Kuru mama | 60 g | Normal feed. Premium varieties add a small mood bonus (+0 to +3) that fades over 3 h. |
| Yaş mama | 85 g (1 pouch) | Normal feed plus +4 to +6 mood, fading over 3 h. |
| Su | 0,5 L | One water change. |
| Kum | 2,5 L | One litter change. |
| Özel mama / ödül | 1 piece | +6 to +15 joy at any time. Each treat within 3 h is worth half the previous one. The total is capped at +25 and fades over 6 h. |

The care math in `domain.js` (hunger +18 and so on) is unchanged. All mood bonuses are added on
top of the displayed joy, the same way the old shop treats were.

## Economy

Income (from `shopModel.js` and `homeExperience.js`):

| Source | Pati Parası |
|---|---|
| Each unique care action (feed, pet, play, sleep) | 3 |
| Daily shared quest (3 care actions, both partners) | 15 |
| Game records, one-off | 1 per star |
| Pass daily claim (paid) | 30 |

A typical free couple does about 10 care actions a day (3 feeds, 3 pets, 2 plays and 2 sleeps)
and completes the shared quest. That earns 10 × 3 + 15 = **45 Pati Parası a day**.

Basic needs for a day are 3 dry meals (180 g), 1 water change (0,5 L) and 1 litter change (2,5 L).
They cost:

| Pack sizes used | Food | Water | Litter | Total / day | Share of 45 |
|---|---|---|---|---|---|
| Smallest (400 g, 5 L, 5 L) | 8,1 | 0,6 | 5,0 | 13,7 | 30 % |
| Middle (1,5 kg, 10 L, 10 L) | 7,0 | 0,5 | 4,5 | 12,0 | 27 % |
| Largest (7 kg, 19 L, 20 L) | 5,9 | 0,4 | 4,0 | 10,4 | 23 % |

All of these are well under the 40 % target. One basic dry meal costs about 2,3 coins with the
1,5 kg bag, which is less than the 3 coins that the feed itself earns. Yaş mama (about 4,2–5 coins
a pouch), premium dry food, premium litter and treats cost more and are optional.

### Price list (Pati Parası)

Prices are each type's base price × the variety's multiplier, rounded. A larger pack is always
cheaper per kg, L or piece (checked in `tests/pantry.test.mjs`).

| Kuru mama | × | 400 g | 1,5 kg | 3 kg | 7 kg |
|---|---|---|---|---|---|
| Tavuklu | 1,00 | 18 | 58 | 108 | 230 |
| Hindili | 1,10 | 20 | 64 | 119 | 253 |
| Ton Balıklı, Light | 1,15 | 21 | 67 | 124 | 265 |
| Somonlu, Kısırlaştırılmış, Tüy Yumağı Kontrol | 1,25 | 23 | 73 | 135 | 288 |
| Kuzulu, Yavru | 1,30 | 23 | 75 | 140 | 299 |
| Ördekli | 1,45 | 26 | 84 | 157 | 334 |
| Per kg (Tavuklu) | | 45 | 38,7 | 36 | 32,9 |

| Yaş mama | × | 1×85 g | 6×85 g | 12×85 g |
|---|---|---|---|---|
| Tavuklu Pate | 1,00 | 5 | 27 | 50 |
| Hindi Jöleli | 1,10 | 6 | 30 | 55 |
| Somon Parçacıklı | 1,20 | 6 | 32 | 60 |
| Kuzu Soslu, Ton & Karides | 1,30 | 7 | 35 | 65 |

| Su | × | 5 L | 10 L | 19 L damacana |
|---|---|---|---|---|
| Kaynak Suyu | 1,00 | 6 | 10 | 17 |
| Filtrelenmiş Su | 1,20 | 7 | 12 | 20 |
| Mineralli Su | 1,50 | 9 | 15 | 26 |

| Kum | × | 5 L | 10 L | 20 L |
|---|---|---|---|---|
| Bentonit Topaklanan | 1,00 | 10 | 18 | 32 |
| Çam Pelet | 1,20 | 12 | 22 | 38 |
| Tofu (bitkisel) | 1,40 | 14 | 25 | 45 |
| Silika Kristal | 1,60 | 16 | 29 | 51 |

| Özel mamalar | Joy | 5 | 15 | 30 |
|---|---|---|---|---|
| Ödül Çubuğu | +6 | 12 | 30 | 54 |
| Ton Balığı Gevreği | +7 | 14 | 36 | 65 |
| Krema Ödül | +8 | 15 | 38 | 68 |
| Kurutulmuş Tavuk | +8 | 17 | 42 | 76 |
| Kedi Otu | +10 | 19 | 48 | 86 |
| Doğum Günü Keki (1/3/6 slices) | +15 | 20 | 54 | 96 |

## Starter kit and migration

Every room, existing or new, gets the starter kit once: 1,5 kg Tavuklu, 6×85 g Tavuklu Pate, 10 L
Kaynak Suyu, 10 L Bentonit and 5 Ödül Çubuğu. Either member's app grants it when the pantry first
loads, or before the first feed. It is written together with `starterGranted`, which the rules
accept only once. No care data is touched.

The three old shop treats (Ton Balıklı Ödül, Kedi Kreması, Taze Kedi Otu) are retired. They are
no longer sold, but rooms that still have some can use them from the "Eski ödüller" shop tab.

## Godot contract

`src/GodotHouse.jsx` posts `pantry` next to `pet` and `care`, but leaves it out of the scene key,
so a stock change never rebuilds the room:

```
pantry:{food:{fill,color,kind:'dry'|'wet',variety}|null, water:{fill,variety}|null,
        litter:{fill,color,variety}|null, treats:Number}
```

`fill` is the in-use variety's amount divided by the largest pack of its type, clamped to 0..1. A
value of `null` means nothing of that kind is in stock. The key is left out when the pantry cannot
be read, for example while the new rules are not deployed yet.

## Deploying

The rules and the app go out together. Until the new rules are deployed, the app cannot read
`pantry`, and care keeps working without stock. Once they are deployed, feeds and water or litter
changes need stock. Every room then gets its starter kit the first time a member opens the app.
The shop purchase limit was raised from 2000 to 5000 rows, because pantry packs share the ledger.
