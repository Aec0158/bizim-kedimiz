using System;
using System.Collections;
using System.IO;
using UnityEngine;
using UnityEngine.Networking;

namespace BizimKedimiz
{
    /// <summary>
    /// Arka plan müziği: eski uygulamanın üç parçası (Assets/StreamingAssets/Music, lisans unity/Licenses/Music.md).
    /// Parçalar gerektiğinde yüklenir ve bellekte sıkıştırılmış kalır. Genel ses (Ayarlar > Ses) kapalıyken
    /// AudioListener zaten susturur; müziğin kendi aç/kapa ve ses düzeyi ayarı ayrıca saklanır.
    /// </summary>
    public sealed class BackgroundMusic : MonoBehaviour
    {
        private const string EnabledKey = "unity-music-on";
        private const string TrackKey = "unity-music-track";
        private const string VolumeKey = "unity-music-volume";
        public const string Auto = "auto";
        private const float FadeSeconds = .8f;

        public static readonly (string Id, string Title, string Note)[] Tracks =
        {
            (Auto, "Otomatik", "Gündüz ve gece parçası saate göre değişir"),
            ("home-day", "Afternoon Purr", "Ev, gündüz"),
            ("home-night", "Paper Lanterns at Midnight", "Ev, akşam ve gece"),
            ("games", "Sunlight on the Rug", "Oyun alanı"),
        };

        private static BackgroundMusic instance;
        private AudioSource source;
        private AudioClip clip;
        private string playing, loading, failed;
        private float fade;
        private float nextCheck;
        private string wanted;
        private static int? volume;

        public static bool Enabled
        {
            get => PlayerPrefs.GetInt(EnabledKey, 1) != 0;
            set
            {
                PlayerPrefs.SetInt(EnabledKey, value ? 1 : 0);
                PlayerPrefs.Save();
                instance?.Refresh();
            }
        }

        /// <summary>0–100 arası müzik düzeyi (genel ses düzeyinin içinde).</summary>
        public static int Volume
        {
            get => volume ??= Mathf.Clamp(PlayerPrefs.GetInt(VolumeKey, 30), 0, 100);
            set
            {
                volume = Mathf.Clamp(value, 0, 100);
                PlayerPrefs.SetInt(VolumeKey, volume.Value);
            }
        }

        public static string Track
        {
            get
            {
                var id = PlayerPrefs.GetString(TrackKey, Auto);
                return Array.Exists(Tracks, t => t.Id == id) ? id : Auto;
            }
            set
            {
                PlayerPrefs.SetString(TrackKey, Array.Exists(Tracks, t => t.Id == value) ? value : Auto);
                PlayerPrefs.Save();
                instance?.Refresh();
            }
        }

        /// <summary>Şu an çalan (ya da yüklenen) parçanın adı; yüklenemediyse null.</summary>
        public static string NowPlaying
        {
            get
            {
                var id = instance?.playing ?? instance?.loading;
                return id == null ? null : Array.Find(Tracks, t => t.Id == id).Title;
            }
        }

        public static bool LoadFailed => instance != null && instance.failed != null;

        /// <summary>Müzik nesnesini bir kez oluşturur; sahneler arasında yaşar.</summary>
        public static void Ensure()
        {
            if (instance != null) return;
            var host = new GameObject("Arka plan müziği");
            DontDestroyOnLoad(host);
            instance = host.AddComponent<BackgroundMusic>();
        }

        /// <summary>"Otomatik" seçimi: Gece Masalı temasında ya da 19:00–07:00 arası gece parçası.</summary>
        public static string Resolve(string choice, int localHour, string theme)
        {
            if (choice != Auto) return choice;
            return theme == "gece" || localHour >= 19 || localHour < 7 ? "home-night" : "home-day";
        }

        private void Awake()
        {
            source = gameObject.AddComponent<AudioSource>();
            source.loop = true;
            source.playOnAwake = false;
            source.spatialBlend = 0;
            source.priority = 0;
            source.volume = 0;
        }

        private void Refresh()
        {
            failed = null;
            nextCheck = 0;
        }

        private void Update()
        {
            if (Time.unscaledTime >= nextCheck)
            {
                nextCheck = Time.unscaledTime + 1;
                wanted = Enabled ? Resolve(Track, DateTime.Now.Hour, AppTheme.Current) : null;
                if (wanted != null && wanted != playing && wanted != loading && wanted != failed && fade <= .01f)
                    StartCoroutine(Load(wanted));
            }

            // Parça değişirken önce sessizleşir, yenisi yüklenince yükselir.
            var target = wanted != null && wanted == playing ? 1f : 0f;
            fade = Mathf.MoveTowards(fade, target, Time.unscaledDeltaTime / FadeSeconds);
            source.volume = fade * Volume / 100f;
            if (fade <= 0 && source.isPlaying && wanted != playing)
            {
                source.Stop();
                if (wanted == null) Release();
            }
        }

        private IEnumerator Load(string id)
        {
            loading = id;
            var path = Path.Combine(Application.streamingAssetsPath, "Music", id + ".ogg");
            // Android'de yol zaten jar:file:// adresidir; masaüstünde dosya adresine çevrilir (boşluklar kaçışlanır).
            var url = path.Contains("://") ? path : new Uri(path).AbsoluteUri;
            using var request = UnityWebRequestMultimedia.GetAudioClip(url, AudioType.OGGVORBIS);
            if (request.downloadHandler is DownloadHandlerAudioClip handler) handler.compressed = true;
            yield return request.SendWebRequest();
            if (loading != id) yield break;
            loading = null;
            if (request.result != UnityWebRequest.Result.Success)
            {
                failed = id;
                Debug.LogWarning($"Müzik yüklenemedi ({id}): {request.error}");
                yield break;
            }
            var next = DownloadHandlerAudioClip.GetContent(request);
            if (next == null)
            {
                failed = id;
                yield break;
            }
            next.name = id;
            source.Stop();
            Release();
            clip = next;
            playing = id;
            source.clip = clip;
            source.Play();
        }

        private void Release()
        {
            source.clip = null;
            if (clip != null) Destroy(clip);
            clip = null;
            playing = null;
        }

        private void OnDestroy()
        {
            if (instance == this) instance = null;
            if (clip != null) Destroy(clip);
        }
    }
}
