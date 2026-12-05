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
            Application.targetFrameRate = Application.isMobilePlatform ? 30 : 60;
            GetComponent<UIDocument>().rootVisualElement.Q<Button>("enter-house").clicked +=
                () => SceneManager.LoadScene("Room");
        }
    }
}
