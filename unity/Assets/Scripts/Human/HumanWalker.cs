using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.AI;

namespace BizimKedimiz.Human
{
    /// <summary>
    /// Karakteri evin yürünebilir zemininde (kedinin NavMesh'i) bir noktaya yürütür; varınca isteğe bağlı
    /// olarak bir yöne döner ve bir duruşa geçer. Oturma/uzanma gibi duruşlarda karakter kenardaki
    /// noktadan eşyanın üstündeki asıl yere süzülür.
    /// </summary>
    public sealed class HumanWalker : MonoBehaviour
    {
        public const float Speed = 1.25f;

        private readonly List<Vector3> corners = new();
        private HumanMotion motion;
        private Action arrived;
        private Vector3? finalPosition;
        private Quaternion? finalRotation;
        private Vector3 settleFrom;
        private Quaternion settleRotationFrom;
        private float settleStart = -1;
        private int corner;
        private float walk;

        public bool Moving => corner < corners.Count;
        public Vector3 Destination { get; private set; }
        /// <summary>Oturur/uzanırken asıl konum; bırakınca karakter buradan kalkar.</summary>
        public Vector3? Anchor { get; private set; }

        public static int AgentType
        {
            get
            {
                var cat = FindFirstObjectByType<CatWalker>();
                var agent = cat != null ? cat.GetComponent<NavMeshAgent>() : null;
                return agent != null ? agent.agentTypeID : 0;
            }
        }

        private void Awake() => motion = GetComponent<HumanMotion>();

        /// <summary>En yakın yürünebilir noktaya yürür. Yol yoksa false.</summary>
        public bool WalkTo(Vector3 target, Action onArrive = null, Vector3? settle = null, Quaternion? face = null)
        {
            motion ??= GetComponent<HumanMotion>();
            var getUp = StandUp();
            var filter = new NavMeshQueryFilter { agentTypeID = AgentType, areaMask = NavMesh.AllAreas };
            if (!NavMesh.SamplePosition(target, out var end, 2.5f, filter)) return false;
            var start = getUp ?? transform.position;
            if (NavMesh.SamplePosition(start, out var from, 2.5f, filter)) start = from.position;
            var path = new NavMeshPath();
            corners.Clear();
            // Işınlanma yok: yalnız yürünebilir yol izlenir. Yol yarımsa ulaşılabilen son noktaya kadar yürür.
            if (!NavMesh.CalculatePath(start, end.position, filter, path) || path.status == NavMeshPathStatus.PathInvalid ||
                path.corners.Length == 0)
                return false;
            if (getUp != null) corners.Add(getUp.Value);
            corners.AddRange(path.corners);
            if (corners.Count > 0 && (corners[0] - transform.position).sqrMagnitude < 0.0004f) corners.RemoveAt(0);
            corner = 0;
            Destination = end.position;
            arrived = onArrive;
            finalPosition = settle;
            finalRotation = face;
            if (!Moving) Arrive();
            return true;
        }

        /// <summary>Yürümeden doğrudan yerleştirir (uzak karakterin ilk görünüşü).</summary>
        public void Teleport(Vector3 position, Quaternion rotation)
        {
            Anchor = null;
            settleStart = -1;
            corners.Clear();
            corner = 0;
            transform.SetPositionAndRotation(position, rotation);
        }

        public void Stop()
        {
            corners.Clear();
            corner = 0;
            arrived = null;
        }

        /// <summary>Oturuyor/uzanıyorsa kalkacağı kenar noktası (yürüyerek oraya iner); yoksa null.</summary>
        private Vector3? StandUp()
        {
            settleStart = -1;
            if (Anchor == null) return null;
            Anchor = null;
            finalPosition = null;
            finalRotation = null;
            return Destination;
        }

        /// <summary>Yerinde yavaşça döner (ışınlanmadan).</summary>
        public void Face(Quaternion rotation)
        {
            settleFrom = transform.position;
            settleRotationFrom = transform.rotation;
            finalPosition = null;
            finalRotation = rotation;
            settleStart = Time.time;
        }

        private void Arrive()
        {
            corners.Clear();
            corner = 0;
            if (finalPosition != null || finalRotation != null)
            {
                settleFrom = transform.position;
                settleRotationFrom = transform.rotation;
                settleStart = Time.time;
                Anchor = finalPosition;
            }
            var done = arrived;
            arrived = null;
            done?.Invoke();
        }

        private void Update()
        {
            motion ??= GetComponent<HumanMotion>();
            if (Moving)
            {
                var target = corners[corner];
                var to = target - transform.position;
                to.y = 0;
                var step = Speed * Time.deltaTime;
                if (to.magnitude <= step)
                {
                    transform.position = new Vector3(target.x, target.y, target.z);
                    corner++;
                    if (!Moving)
                    {
                        walk = 0;
                        if (motion != null) motion.WalkAmount = 0;
                        if (motion != null && motion.Current == HumanMotion.Act.Walk) motion.Play(HumanMotion.Act.Idle);
                        Arrive();
                        return;
                    }
                }
                else
                {
                    var direction = to.normalized;
                    var position = transform.position + direction * step;
                    position.y = Mathf.Lerp(transform.position.y, target.y, Mathf.Clamp01(step / Mathf.Max(0.01f, to.magnitude)));
                    transform.position = position;
                    var look = Quaternion.LookRotation(direction);
                    transform.rotation = Quaternion.RotateTowards(transform.rotation, look, 540 * Time.deltaTime);
                }
                walk = Mathf.MoveTowards(walk, 1, Time.deltaTime * 4);
                if (motion != null && motion.Current != HumanMotion.Act.Walk) motion.Play(HumanMotion.Act.Walk);
            }
            else
            {
                walk = Mathf.MoveTowards(walk, 0, Time.deltaTime * 5);
                if (motion != null && motion.Current == HumanMotion.Act.Walk && walk <= 0.01f) motion.Play(HumanMotion.Act.Idle);
            }
            if (motion != null) motion.WalkAmount = walk;

            if (settleStart >= 0)
            {
                var t = Mathf.SmoothStep(0, 1, Mathf.Clamp01((Time.time - settleStart) / 0.6f));
                if (finalPosition != null) transform.position = Vector3.Lerp(settleFrom, finalPosition.Value, t);
                if (finalRotation != null) transform.rotation = Quaternion.Slerp(settleRotationFrom, finalRotation.Value, t);
                if (t >= 1) settleStart = -1;
            }
        }
    }
}
