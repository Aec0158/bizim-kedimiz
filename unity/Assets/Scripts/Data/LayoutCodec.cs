using System;
using System.Linq;
using System.Text.RegularExpressions;
using BizimKedimiz.Editing;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace BizimKedimiz.Data
{
    public static class LayoutCodec
    {
        public const float Edge = 5.8f;
        public const float WallInset = 5.72f;
        private static readonly Regex Slot = new(@"\A(?:[0-9]|[12][0-9]|3[01])\z");
        private static readonly Regex Product = new(@"\A(?:sofa|chair|bed|table|dining|shelf|nightstand|desk|piano|bench|pouf|tv|basket|scratchingPost|starLamp|plant|palm|cactus|flowers|catHouse|clock|lamp|tableLamp|stringLights|rug|cushion|painting|window|counter|cabinet|fridge|vanity|bath|mirror|food|water|litter|sideboard|recordPlayer|dresser|bedThrow|kitchenIsland|spiceRack|linenTower|towelRail|rockingChair|radioStand|artEasel|corkboard|singleBed|wardrobe|alarmStand|wallShelf|kitchenBar|barStool|coffeeStation|breakfastStation|washer|roundShower|towelShelf|bathOrganizer)\z");
        private static readonly Regex Premium = new(@"\A(?:velvetSofa|moonLamp|cloudRug|catCastle)\z");
        private static readonly Regex WallProduct = new(@"\A(?:painting|window|clock|cabinet|mirror|stringLights|spiceRack|towelRail|corkboard|wallShelf|towelShelf)\z");
        private static readonly Regex Color = new(@"\A#[0-9a-fA-F]{6}\z");
        private static readonly Regex Art = new(@"\A(?:prince-(?:home|sleep|feed|bath|journey|garden|comet|baobab)|classic-(?:mona|pearl|wave)|home-(?:terrace|moon|citrus|tide)|poly-silhouette)\z");

        public static bool IsSlot(string slot) => slot != null && Slot.IsMatch(slot);
        internal static bool IsPremium(string product) => product != null && Premium.IsMatch(product);
        internal static bool IsLegacyRoom(string room) => room != null && LegacyLayoutDefaults.Rooms.ContainsKey(room);
        private static bool IsWall(string wall) => wall is "left" or "back" or "front" or "right";

        public static bool IsValidWebItem(string slot, JToken item, Func<string, bool> ownsPremium = null)
        {
            if (!IsSlot(slot) || item is not JObject obj || obj.Count != 9) return false;
            var product = Text(item, "product");
            if (!Product.IsMatch(product) && !(Premium.IsMatch(product) && ownsPremium?.Invoke(product) == true))
                return false;
            if (!Color.IsMatch(Text(item, "color")) || !Art.IsMatch(Text(item, "art")) ||
                !InRange(item, "x", -5.8, 5.8) || !InRange(item, "z", -5.8, 5.8) ||
                !InRange(item, "y", 0, 4.2) || !InRange(item, "scale", .5, 1.5) ||
                !InRange(item, "rotation", 0, 270) || (double)item["rotation"] % 90 != 0)
                return false;

            var wall = Text(item, "wall");
            if (!WallProduct.IsMatch(product))
                return wall == "floor" && ((double)item["y"] == 0 ||
                    (product == "tableLamp" && (double)item["y"] <= 1.8));

            return IsWall(wall) && (double)item["rotation"] == 0 &&
                (wall != "right" || (double)item["x"] == 5.72) &&
                (wall != "front" || (double)item["z"] == 5.72);
        }

        public static PlacedItem FromWeb(string room, string slot, JToken value)
        {
            if (!IsLegacyRoom(room) || !IsValidWebItem(slot, value, _ => true)) return null;
            var wall = Text(value, "wall");
            var x = (float)value["x"];
            var z = (float)value["z"];
            var bounds = Bounds(room);
            var worldX = Mathf.Lerp(bounds.xMin, bounds.xMax, (x + Edge) / (2 * Edge));
            var worldZ = Mathf.Lerp(bounds.yMin, bounds.yMax, (z + Edge) / (2 * Edge));
            var edge = wall switch { "back" => 0, "right" => 1, "front" => 2, "left" => 3, _ => -1 };
            switch (edge)
            {
                case 0: worldZ = bounds.yMin + Placement.WallInset; break;
                case 1: worldX = bounds.xMax - Placement.WallInset; break;
                case 2: worldZ = bounds.yMax - Placement.WallInset; break;
                case 3: worldX = bounds.xMin + Placement.WallInset; break;
            }
            return new PlacedItem
            {
                id = room + ":" + slot,
                room = room,
                product = Text(value, "product"),
                x = worldX,
                z = worldZ,
                rotY = wall switch
                {
                    "left" => 90, "front" => 180, "right" => 270, _ => (float)value["rotation"]
                },
                wall = edge < 0 ? null : Placement.WallId(room, edge),
                color = Text(value, "color"),
                art = Text(value, "product") == "painting" ? Text(value, "art") : null
            };
        }

        public static JObject ToWeb(PlacedItem item, string slot, JToken previous = null,
            Func<string, bool> ownsPremium = null)
        {
            if (!IsLegacyRoom(item.room) || !float.IsFinite(item.x) ||
                !float.IsFinite(item.z) || !float.IsFinite(item.rotY) || string.IsNullOrEmpty(item.product))
                return null;
            var bounds = Bounds(item.room);
            if (item.x < bounds.xMin || item.x > bounds.xMax || item.z < bounds.yMin || item.z > bounds.yMax)
                return null;
            var wall = string.IsNullOrEmpty(item.wall) ? "floor" : item.wall;
            if (Placement.TryParseWall(wall, out var wallRoom, out var edge))
            {
                if (wallRoom != item.room) return null;
                wall = edge switch { 0 => "back", 1 => "right", 2 => "front", 3 => "left", _ => "" };
            }
            var rotation = Mathf.Repeat(item.rotY, 360);
            // Preserve values the PlacedItem contract does not carry when editing an existing product.
            var sameProduct = Text(previous, "product") == item.product;
            var x = Mathf.Lerp(-Edge, Edge, Mathf.InverseLerp(bounds.xMin, bounds.xMax, item.x));
            var z = Mathf.Lerp(-Edge, Edge, Mathf.InverseLerp(bounds.yMin, bounds.yMax, item.z));
            SnapToWall(wall, ref x, ref z);
            if (IsWall(wall))
            {
                var expected = wall switch { "left" => 90, "front" => 180, "right" => 270, _ => 0 };
                if (Mathf.Abs(Mathf.DeltaAngle(expected, rotation)) > .01f) return null;
                rotation = 0;
            }
            var value = new JObject
            {
                ["product"] = item.product,
                ["x"] = wall == "right" ? 5.72 : wall == "left" ? -5.72 : RoundCoordinate(x),
                ["z"] = wall == "front" ? 5.72 : wall == "back" ? -5.72 : RoundCoordinate(z),
                ["rotation"] = rotation,
                ["y"] = sameProduct && Text(previous, "wall") == wall
                    ? (double)previous["y"] : IsWall(wall) ? 3 : 0,
                ["scale"] = sameProduct ? (double)previous["scale"] : 1,
                ["art"] = item.art != null && Art.IsMatch(item.art) ? item.art : sameProduct ? Text(previous, "art") : "prince-home",
                ["wall"] = wall,
                ["color"] = item.color ?? (string)LegacyLayoutDefaults.Colors[item.product] ?? "#bc9a75"
            };
            return IsValidWebItem(slot, value, ownsPremium) ? value : null;
        }

        private static double RoundCoordinate(float coordinate) =>
            Math.Round(Math.Clamp((double)coordinate, -5.8, 5.8), 5);

        private static Rect Bounds(string room)
        {
            // All four legacy villa polygons are axis-aligned rectangles in world XZ.
            var polygon = LegacyLayoutDefaults.Rooms[room]["polygon"];
            return Rect.MinMaxRect(polygon.Min(p => (float)p[0]), polygon.Min(p => (float)p[1]),
                polygon.Max(p => (float)p[0]), polygon.Max(p => (float)p[1]));
        }

        private static void SnapToWall(string wall, ref float x, ref float z)
        {
            switch (wall)
            {
                case "left": x = -WallInset; break;
                case "right": x = WallInset; break;
                case "back": z = -WallInset; break;
                case "front": z = WallInset; break;
            }
        }

        private static string Text(JToken item, string key) =>
            item?[key]?.Type == JTokenType.String ? (string)item[key] : "";

        private static bool InRange(JToken item, string key, double min, double max) =>
            (item[key]?.Type is JTokenType.Float or JTokenType.Integer) &&
            (double)item[key] >= min && (double)item[key] <= max;
    }
}
