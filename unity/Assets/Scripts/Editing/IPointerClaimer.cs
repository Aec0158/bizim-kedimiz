using UnityEngine;

namespace BizimKedimiz.Editing
{
    /// <summary>
    /// Kamera denetleyicisinin tek parmak/imleç girdisini bir başkasına (düzenleyiciye) devretmesini sağlar.
    /// <see cref="Claim"/> true dönerse kamera o parmağı bırakılana kadar yok sayar.
    /// </summary>
    public interface IPointerClaimer
    {
        bool Claim(Vector2 screen);
        void Drag(Vector2 screen);
        void Release(Vector2 screen, bool cancelled);
    }
}
