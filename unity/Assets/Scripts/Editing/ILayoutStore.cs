using System;
using System.Collections.Generic;
namespace BizimKedimiz.Editing {
  [Serializable] public sealed class PlacedItem {
    public string id; public string product; public string room;  // villa oda id'si (house-plan.json)
    public float x; public float z; public float rotY;            // villa dünya koordinatı (metre), Y ekseni dönüşü (derece)
    public string wall;   // null/"" = zemin; duvara asılı ise duvar kimliği
    public string color;  // "#RRGGBB" veya null
    public string art;    // tablolar için eser kimliği (Decor/DecorCatalog.Artworks) veya null
  }
  public interface ILayoutStoreFeedback {
    event Action<string> Failed;
    float RotationStep(string room);
  }
  public interface IStockLayoutStore {
    void SeedStock(IReadOnlyList<PlacedItem> defaults);
  }
  public interface ILayoutBatchStore {
    void Apply(IReadOnlyDictionary<string, PlacedItem> changes);
  }
  public interface ILayoutStore {
    event Action<IReadOnlyList<PlacedItem>> Changed;
    IReadOnlyList<PlacedItem> Current { get; }
    void Upsert(PlacedItem item);
    void Remove(string id);
  }
}
