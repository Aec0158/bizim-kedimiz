using System;
using System.Collections;
using System.Linq;
using BizimKedimiz.Data;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.Rendering;
using Random = UnityEngine.Random;

namespace BizimKedimiz.Cats
{
    [DefaultExecutionOrder(21)]
    public sealed class CatBehaviour : MonoBehaviour
    {
        private const float PlaySeconds = 8;
        private CatWalker walker;
        private Animator animator;
        private CatAppearance appearance;
        private CatEffects effects;
        private GameObject toy, previewToy, signatureProp;
        private string previewToyId;
        private Coroutine idle;
        private JObject animationSets;
        private Material laserMaterial;
        private AudioSource voice;
        private AudioClip purr;
        private Vector3? attention;
        private float nextIdle, nextEffect;
        private int actionLayer;
        private bool oldRoam;

        public string Action { get; private set; } = "";
        public bool Busy => Action.Length > 0 && Action != "idle";
        public Renderer[] PortraitProps => (previewToy != null ? previewToy : signatureProp) is GameObject prop && prop != null
            ? prop.GetComponentsInChildren<Renderer>() : System.Array.Empty<Renderer>();
        public bool HasToy => toy != null;
        public Vector3? ToyPosition => toy != null ? toy.transform.position : null;
        public string ToyId { get; private set; } = "";
        public int ParticleCount => effects.Count;
        public bool HasActionState(string clip) => actionLayer >= 0 &&
            animator.HasState(actionLayer, Animator.StringToHash("Cat Actions." + clip));
        public event Action<string> Speech;
        public event Action<string, bool> CareFinished;

        private void Awake()
        {
            walker = GetComponent<CatWalker>();
            animator = GetComponent<Animator>();
            appearance = GetComponent<CatAppearance>();
            actionLayer = animator.GetLayerIndex("Cat Actions");
            var emitter = new GameObject("Kedi efektleri");
            emitter.transform.SetParent(transform, false);
            effects = emitter.AddComponent<CatEffects>();
            voice = emitter.AddComponent<AudioSource>();
            voice.playOnAwake = false;
            voice.spatialBlend = .35f;
            voice.volume = .30f;
            animationSets = JObject.Parse(Resources.Load<TextAsset>("Cats/AnimationSets").text);
            ScheduleIdle();
        }

        public static string Emotion(JToken pet, long now)
        {
            var hours = Math.Max(0, now - ((long?)pet?["updatedAt"] ?? now)) / 3600000d;
            double Need(string key, int rate) => ((double?)pet?[key] ?? 70) - hours * rate;
            var hunger = Need("hunger", 4);
            var joy = Need("joy", 2);
            var energy = Need("energy", 3);
            if (hunger <= 12 && energy <= 18) return "irritated";
            if (energy <= 24) return "sleepy";
            if (hunger <= 28) return "hungry";
            if (joy <= 30) return "bored";
            return joy >= 76 ? "happy" : "relaxed";
        }

        public void LookAt(Vector3? target) => attention = target;

        private void PlayClip(string clip, float fade = .14f)
        {
            if (HasActionState(clip))
                animator.CrossFadeInFixedTime(Animator.StringToHash("Cat Actions." + clip), fade, actionLayer);
        }

        public void Care(string action)
        {
            if (Busy || action is not ("pet" or "sleep" or "play")) return;
            StartCoroutine(CareFlow(action));
        }

        public void Eat()
        {
            if (!Busy) StartCoroutine(EatFlow());
        }

        public void Perform(int variant = 0)
        {
            if (!Busy) StartCoroutine(SignatureFlow(Mathf.Clamp(variant, 0, 2)));
        }

        private void Begin(string action)
        {
            CancelIdle();
            Action = action;
            oldRoam = walker.roam;
            walker.roam = false;
            walker.Halt();
        }

        private void End()
        {
            Action = "";
            walker.Halt();
            walker.roam = oldRoam;
            attention = null;
            appearance.Wink(0);
            PlayClip("Locomotion");
            ScheduleIdle();
        }

        private IEnumerator CareFlow(string action)
        {
            Begin(action);
            var care = PantryAccess.Care;
            if (action == "play")
            {
                Speech?.Invoke("Hadi oynayalım!");
                yield return ToyFlow(HouseServices.Cats.Current("toy"));
            }
            else if (action == "pet")
            {
                PlayClip("pet");
                Speech?.Invoke("Mırıl mırıl…");
                voice.PlayOneShot(purr ??= MakePurr());
                for (var i = 0; i < 4; i++)
                {
                    effects.Emit("heart", appearance.Head.position + Vector3.up * .24f, 3);
                    yield return new WaitForSeconds(.6f);
                }
            }
            else
            {
                PlayClip("sleep");
                Speech?.Invoke("Biraz kestireyim…");
                effects.Emit("sleep", appearance.Head.position + Vector3.up * .24f, 3);
            }

            var task = care.Report(action);
            yield return new WaitUntil(() => task.IsCompleted);
            var written = task.Status == System.Threading.Tasks.TaskStatus.RanToCompletion && task.Result;
            if (task.IsFaulted) Speech?.Invoke(task.Exception.GetBaseException().Message);
            else if (!written) Speech?.Invoke("Biraz sonra tekrar deneyelim.");
            CareFinished?.Invoke(action, written);
            if (action == "sleep")
            {
                for (var i = 0; i < 6; i++)
                {
                    effects.Emit("sleep", appearance.Head.position + Vector3.up * .24f, 3);
                    yield return new WaitForSeconds(2);
                }
            }
            End();
        }

        private static AudioClip MakePurr()
        {
            const int rate = 16000;
            var samples = new float[rate * 2];
            for (var i = 0; i < samples.Length; i++)
            {
                var t = i / (float)rate;
                var rhythm = .54f + .43f * Mathf.Sin(2 * Mathf.PI * 3.4f * t);
                var envelope = Mathf.Clamp01(t * 8) * Mathf.Clamp01((2 - t) * 4);
                var body = Mathf.Sin(2 * Mathf.PI * 62 * t) + .42f * Mathf.Sin(2 * Mathf.PI * 127 * t);
                samples[i] = envelope * rhythm * body * .34f;
            }
            var clip = AudioClip.Create("Misket mırlaması", samples.Length, 1, rate, false);
            clip.SetData(samples, 0);
            return clip;
        }

        private IEnumerator EatFlow()
        {
            Begin("eat");
            PlayClip("eat");
            Speech?.Invoke("Afiyetle!");
            for (var i = 0; i < 3; i++)
            {
                effects.Emit("food", appearance.Head.position + Vector3.up * .12f, 4);
                yield return new WaitForSeconds(.7f);
            }
            End();
        }

        private IEnumerator SignatureFlow(int variant)
        {
            Begin("signature");
            var suffix = variant == 1 ? "_discover" : variant == 2 ? "_delight" : "";
            var profile = animationSets["sets"]?[appearance.Character]?[variant];
            var clip = "sig_" + ((string)profile?["id"] ?? appearance.Signature + suffix);
            var label = (string)profile?["label"];
            if (!string.IsNullOrEmpty(label)) Speech?.Invoke(label);
            PlayClip(clip);
            signatureProp = appearance.Signature == "royal_greet" && variant == 0 ? appearance.SignatureProp("mini_throne") : null;
            var length = animator.runtimeAnimatorController.animationClips.FirstOrDefault(item => item.name == clip)?.length ?? 5f;
            for (var elapsed = 0f; elapsed < length; elapsed += Time.deltaTime)
            {
                if (appearance.Signature == "wink_twinkle")
                    appearance.Wink(Mathf.Clamp01(1 - Mathf.Abs(elapsed - 2f) * 3));
                if (elapsed > nextEffect && appearance.Effect.Length > 0)
                {
                    nextEffect = elapsed + 1.1f;
                    var at = appearance.Effect is "gold_sparkle" or "royal_glow" or "sea_waves" or "craft_sparks"
                        ? transform.position + transform.forward * .19f : appearance.Head.position + Vector3.up * .23f;
                    effects.Emit(appearance.Effect, at, 4);
                }
                yield return null;
            }
            if (signatureProp != null) Destroy(signatureProp);
            nextEffect = 0;
            End();
        }

        public void PreviewToy(string id)
        {
            if (id == previewToyId) return;
            if (previewToy != null) Destroy(previewToy);
            previewToyId = id;
            if (id == null) return;
            previewToy = CreateToy(id);
            previewToy.transform.SetParent(transform, true);
            previewToy.transform.position = transform.position + transform.forward * .54f +
                Vector3.up * (id == "feather" ? .22f : id == "laser" ? .017f : .075f);
        }

        private GameObject CreateToy(string id)
        {
            var toyAsset = Resources.Load<GameObject>("Cats/Toys/" + (id == "feather" ? "featherWand" : id));
            var prop = toyAsset == null ? GameObject.CreatePrimitive(PrimitiveType.Sphere) : Instantiate(toyAsset);
            prop.name = "Oyuncak · " + id;
            if (id == "laser")
            {
                Destroy(prop.GetComponent<Collider>());
                laserMaterial ??= new Material(Shader.Find("Universal Render Pipeline/Unlit"))
                    { color = CatAppearance.Colour("#EF4A49") };
                prop.GetComponent<Renderer>().sharedMaterial = laserMaterial;
                prop.transform.localScale = new Vector3(.11f, .012f, .11f);
            }
            else
            {
                var shapes = prop.GetComponentsInChildren<Renderer>();
                var bounds = shapes[0].bounds;
                foreach (var shape in shapes) bounds.Encapsulate(shape.bounds);
                var span = Mathf.Max(bounds.size.x, bounds.size.y, bounds.size.z);
                prop.transform.localScale *= (id == "feather" ? .48f : .16f) / Mathf.Max(span, .001f);
            }

            return prop;
        }

        private IEnumerator ToyFlow(string id)
        {
            toy = CreateToy(id);
            ToyId = id;
            var origin = transform.position;
            var forward = transform.forward;
            var right = transform.right;
            var lastBeat = -1;
            for (var elapsed = 0f; elapsed < PlaySeconds; elapsed += Time.deltaTime)
            {
                var phase = elapsed / PlaySeconds;
                var stride = id == "laser" ? .76f : .49f;
                var ground = origin + forward * (.48f + Mathf.Sin(phase * Mathf.PI) * stride) +
                    right * Mathf.Sin(elapsed * (id == "laser" ? 4 : 2)) * stride;
                var lift = id switch
                {
                    "laser" => .017f, "ball" => .10f + Mathf.Abs(Mathf.Sin(elapsed * 8)) * .23f,
                    "feather" => .25f + Mathf.Sin(elapsed * 5) * .11f, _ => .08f
                };
                toy.transform.SetPositionAndRotation(ground + Vector3.up * lift,
                    Quaternion.Euler(id is "ball" or "yarn" ? elapsed * 150 : 0, elapsed * 78, 0));
                attention = toy.transform.position;
                var beat = Mathf.FloorToInt(elapsed / 1.25f);
                if (beat != lastBeat)
                {
                    lastBeat = beat;
                    if (beat % 2 == 0)
                    {
                        PlayClip(walker.Approach(ground) && id is "laser" or "mouse" ? "run" : "Locomotion");
                    }
                    else
                    {
                        walker.Halt();
                        PlayClip("jump", .08f);
                        effects.Emit("star", toy.transform.position, 3);
                    }
                }
                yield return null;
            }
            Destroy(toy);
            toy = null;
            ToyId = "";
            attention = null;
            walker.Halt();
            PlayClip("Locomotion");
        }

        private void ScheduleIdle() => nextIdle = Time.time + Random.Range(8f, 16f);

        private void Update()
        {
            if (Busy || idle != null || !walker.roam || walker.Walking || Time.time < nextIdle) return;
            var profile = HouseServices.Cats;
            var now = HouseServices.Session?.ServerNow ?? DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            var emotion = Emotion(profile.Pet, now);
            if (emotion == "happy" && Random.value < .35f)
                Perform(Random.Range(0, 3));
            else
                idle = StartCoroutine(IdleFlow(emotion));
        }

        private IEnumerator IdleFlow(string emotion)
        {
            Begin("idle");
            var (clip, message) = emotion switch
            {
                "sleepy" => ("sleep", "Uykum geldi…"), "hungry" => ("call", "Mama zamanı mı?"),
                "bored" => ("call", "Yumağım nerede?"), "irritated" => ("idle_alt", "Biraz dinleneyim."),
                _ => (Random.value < .55f ? "groom" : "idle_alt", "")
            };
            PlayClip(clip);
            if (message.Length > 0) Speech?.Invoke(message);
            yield return new WaitForSeconds(3);
            idle = null;
            End();
        }

        public void CancelIdle()
        {
            if (idle == null) return;
            StopCoroutine(idle);
            idle = null;
            End();
        }

        private void LateUpdate()
        {
            if (!attention.HasValue || Action is "sleep" or "signature") return;
            var head = appearance.Head;
            var baseline = transform.forward;
            var aim = (attention.Value - head.position).normalized;
            if (Vector3.Dot(aim, baseline) < -.2f) return;
            var rotate = Quaternion.RotateTowards(Quaternion.identity, Quaternion.FromToRotation(baseline, aim), 24);
            head.rotation = Quaternion.Slerp(Quaternion.identity, rotate, .8f) * head.rotation;
        }

        private void OnDestroy()
        {
            if (toy != null) Destroy(toy);
            if (previewToy != null) Destroy(previewToy);
            if (laserMaterial != null) Destroy(laserMaterial);
            if (purr != null) Destroy(purr);
        }
    }
}
