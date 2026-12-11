using System;
using UnityEngine;

namespace BizimKedimiz
{
    /// <summary>
    /// "Hareketi azalt" tercihi (cihazda saklanır). Açıkken mini oyun kamera sarsıntısı ve sallanmalar kapanır,
    /// süs efektleri (yıldız, toz, halka, kalp parçacıkları) azalır, menü geçişleri anında olur.
    /// </summary>
    public static class MotionSettings
    {
        private const string Key = "unity-reduce-motion";
        private static bool loaded, reduced;

        public static event Action Changed;

        public static bool Reduced
        {
            get
            {
                if (!loaded)
                {
                    reduced = PlayerPrefs.GetInt(Key, 0) != 0;
                    loaded = true;
                }
                return reduced;
            }
            set
            {
                loaded = true;
                if (reduced == value) return;
                reduced = value;
                PlayerPrefs.SetInt(Key, value ? 1 : 0);
                PlayerPrefs.Save();
                Changed?.Invoke();
            }
        }

        /// <summary>Süs efektlerinin sayısı: azaltılmışken üçte birine iner (en az bir).</summary>
        public static int Decorations(int count) => Reduced ? Mathf.Min(count, Mathf.Max(1, count / 3)) : count;
    }
}
