using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UIElements;

namespace BizimKedimiz
{
    [RequireComponent(typeof(UIDocument))]
    public sealed class BootScreen : MonoBehaviour
    {
        private void Start()
        {
            GameMenus.ApplyDevicePreferences();
            GetComponent<UIDocument>().rootVisualElement.Q<Button>("enter-house").clicked +=
                () => SceneManager.LoadScene("Room");
        }
    }
}
