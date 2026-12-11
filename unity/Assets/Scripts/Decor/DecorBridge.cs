using System;
using System.Threading.Tasks;

namespace BizimKedimiz.Decor
{
    /// <summary>Düzenleyici ile ana menü (cüzdan, mağaza, tablo görüntüleyici) arasındaki bağlantı noktaları.</summary>
    public static class DecorBridge
    {
        /// <summary>Toplam yıldız (koleksiyon kilitleri için).</summary>
        public static Func<Task<int>> Stars { get; set; }
        /// <summary>Mağazayı görünüm ürünleri sekmesinde açar.</summary>
        public static Action OpenShop { get; set; }
        /// <summary>Tabloyu tam ekran açar: (eser kimliği, eşya adı).</summary>
        public static Action<string, string> ShowArt { get; set; }

        [UnityEngine.RuntimeInitializeOnLoadMethod(UnityEngine.RuntimeInitializeLoadType.SubsystemRegistration)]
        private static void Reset()
        {
            Stars = null;
            OpenShop = null;
            ShowArt = null;
        }
    }
}
