using System.Linq;
using BizimKedimiz.Human;
using NUnit.Framework;
using UnityEngine;

public sealed class HumanTests
{
    [Test]
    public void MacroWeightsMatchMakeHuman()
    {
        // Ortalama kadın (cinsiyet 0, yaş 25, ortalama kas/kilo): tek evrensel hedef tam ağırlıkta.
        var look = new HumanLook { Gender = 0, Age = 0, Muscle = 0.5f, Weight = 0.5f, Height = 0.5f, Proportions = 0.5f };
        var targets = look.MacroTargets();
        var universal = targets.Where(t => t.Name.StartsWith("macrodetails/universal-")).ToList();
        Assert.AreEqual(1, universal.Count);
        Assert.AreEqual("macrodetails/universal-female-young-averagemuscle-averageweight", universal[0].Name);
        Assert.AreEqual(1f, universal[0].Weight, 0.02f);
        Assert.IsFalse(targets.Any(t => t.Name.Contains("/height/")), "Orta boyda boy hedefi olmamalı");
        // Irk ağırlıkları toplamı 1.
        var races = targets.Where(t => t.Name.EndsWith("-female-young") && !t.Name.Contains("universal")).Sum(t => t.Weight);
        Assert.AreEqual(1f, races, 0.03f);
    }

    [Test]
    public void EveryCatalogTargetExists()
    {
        foreach (var slider in HumanData.Sliders)
            foreach (var t in new[] { slider.Minus, slider.Plus }.Where(x => !string.IsNullOrEmpty(x)))
                Assert.IsNotNull(HumanData.GetTarget(t), slider.Id + " → " + t);
        foreach (var unit in HumanLook.Expressions.SelectMany(e => HumanLook.ExpressionUnits(e.Id)))
            Assert.IsNotNull(HumanData.GetTarget(unit.Item1), unit.Item1);
        var extremes = new HumanLook { Gender = 1, Age = 1, Muscle = 1, Weight = 1, Height = 1, Proportions = 1 };
        foreach (var (name, _) in extremes.MacroTargets().Concat(new HumanLook { Muscle = 0, Weight = 0, Height = 0, Cup = 1, Firmness = 0 }.MacroTargets()))
            Assert.IsNotNull(HumanData.GetTarget(name), name);
    }

    [Test]
    public void LookRoundTripsThroughJson()
    {
        var look = HumanLook.Default(true);
        look.Sliders["noseSize"] = 0.4f;
        look.Glasses = "toigo_round_glasses_leopard";
        var copy = HumanLook.ParseLook(look.ToJsonText());
        Assert.IsTrue(copy.Male);
        Assert.AreEqual(0.4f, copy.Sliders["noseSize"], 0.001f);
        Assert.AreEqual(look.Glasses, copy.Glasses);
        Assert.AreEqual(look.Hair, copy.Hair);
    }

    [Test]
    public void LegacyAvatarBecomesAHuman()
    {
        var oldJson = ("{\"gender\":\"male\",\"hair\":\"undercut\",\"hairColor\":\"black\",\"beard\":\"handlebar\",\"glasses\":\"round\",\"top\":\"knit\",\"topColor\":\"rose\",\"bottom\":\"linen\",\"height\":\"tall\",\"skin\":\"peach\"}");
        var look = HumanLook.ParseRecord(oldJson);
        Assert.IsTrue(look.Male);
        Assert.AreEqual("culturalibre_hair_02", look.Hair);
        Assert.AreEqual("rehmanpolanski_moustache_viking", look.Beard);
        Assert.AreEqual("toigo_round_glasses_leopard", look.Glasses);
        Assert.AreEqual("#af6976", look.TopColor);
        Assert.Greater(look.Height, 0.5f);
        // Yeni kayıt varsa eski alanlara bakılmaz.
        var both = ("{\"hair\":\"bob\",\"human\":{\"hair\":\"afro01\"}}");
        Assert.AreEqual("afro01", HumanLook.ParseRecord(both).Hair);
    }

    [Test]
    public void CatalogItemsUsedInCodeExist()
    {
        foreach (var male in new[] { false, true })
        {
            var look = HumanLook.Default(male);
            foreach (var id in new[] { look.Hair, look.Top, look.Bottom, look.Shoes, look.Brows, look.Lashes })
                Assert.IsNotNull(HumanData.Find(id), id);
        }
        Assert.IsNotNull(HumanData.Find("high_poly"));
        Assert.IsNotNull(HumanData.Find("teeth_base"));
    }

    [Test]
    public void AvatarBuildsWithSkeletonAndClothes()
    {
        var avatar = HumanAvatar.Create(HumanLook.Default(false));
        try
        {
            Assert.AreEqual(53, avatar.Bones.Length);
            Assert.That(avatar.HeightMeters, Is.InRange(1.45f, 1.85f));
            var renderers = avatar.GetComponentsInChildren<SkinnedMeshRenderer>();
            Assert.GreaterOrEqual(renderers.Length, 8);
            var body = renderers.First(r => r.name == "Body");
            Assert.Greater(body.sharedMesh.triangles.Length, 10000);
            Assert.GreaterOrEqual(body.sharedMesh.blendShapeCount, 1);
            // Ayaklar yerde.
            Assert.AreEqual(0f, body.sharedMesh.bounds.min.y, 0.01f);
        }
        finally { Object.DestroyImmediate(avatar.gameObject); }
    }
}
