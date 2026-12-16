using UnityEngine;
using UnityEngine.AI;

namespace BizimKedimiz
{
    [RequireComponent(typeof(NavMeshAgent), typeof(Animator))]
    public sealed class CatWalker : MonoBehaviour
    {
        private const float Reach = .035f;
        private const float WalkClipSeconds = .792f;
        private static readonly int Speed = Animator.StringToHash("Speed");
        private static readonly int WalkRate = Animator.StringToHash("WalkRate");
        private static readonly int Rest = Animator.StringToHash("Rest");
        public Transform marker;
        public Transform contactShadow;
        public bool roam = true;
        public bool Walking { get; private set; }
        /// <summary>Yerleştirilen mama/su/kum kabı, yatak, ağaç gibi ilgi noktaları (düzenleyici günceller).</summary>
        public readonly System.Collections.Generic.List<Vector3> interestPoints = new();

        private NavMeshAgent agent;
        private Animator animator;
        private NavMeshPath path;
        private NavMeshQueryFilter filter;
        private float nextRoam;
        private float markerUntil;
        private float baseScale = 1, growth = 1;

        /// <summary>Sahnedeki ölçeğe göre büyüme oranı (yavru küçük, yetişkin 1). Adım uzunluğu bununla ölçeklenir.</summary>
        public float SizeRatio => baseScale > 0 ? transform.localScale.x / baseScale : 1;

        private void Awake()
        {
            agent = GetComponent<NavMeshAgent>();
            animator = GetComponent<Animator>();
            baseScale = transform.localScale.x;
            path = new NavMeshPath();
            filter = new NavMeshQueryFilter { agentTypeID = agent.agentTypeID, areaMask = agent.areaMask };
            ScheduleRoam();
            marker.gameObject.SetActive(false);
        }

        public void Halt()
        {
            if (agent.isOnNavMesh) agent.ResetPath();
            Walking = false;
            animator.SetInteger(Rest, 0);
            ScheduleRoam();
        }

        /// <summary>
        /// Kedinin büyüme aşamasına göre boyu (sahnedeki yetişkin boyunun oranı). Yalnız görsel kökü ölçekler;
        /// konum ve NavMesh ajanı yerinde kalır. <paramref name="instant"/> değilse birkaç saniyede büyür.
        /// </summary>
        public void SetGrowth(float factor, bool instant)
        {
            growth = Mathf.Clamp(factor, .5f, 1.5f);
            if (instant) transform.localScale = Vector3.one * (baseScale * growth);
        }

        public bool WalkTo(Vector3 point) => SetDestination(point, true);

        /// <summary>Hedef halkası göstermeden bir noktaya yürür (mama kabına gitmek gibi).</summary>
        public bool Approach(Vector3 point) => SetDestination(point, false);

        private bool SetDestination(Vector3 point, bool showMarker)
        {
            if (!agent.isOnNavMesh ||
                !NavMesh.SamplePosition(point, out var hit, .45f, filter) ||
                !agent.CalculatePath(hit.position, path) || path.status != NavMeshPathStatus.PathComplete ||
                !agent.SetPath(path))
                return false;

            Walking = true;
            animator.SetInteger(Rest, 0);
            if (showMarker)
            {
                marker.position = hit.position + Vector3.up * .046f;
                markerUntil = Time.time + 2f;
                marker.gameObject.SetActive(true);
            }
            return true;
        }

        private void Update()
        {
            var size = baseScale * growth;
            if (!Mathf.Approximately(transform.localScale.x, size))
                transform.localScale = Vector3.one * Mathf.MoveTowards(transform.localScale.x, size, Time.deltaTime * .05f);
            var speed = agent.velocity.magnitude;
            animator.SetFloat(Speed, speed);
            animator.SetFloat(WalkRate, Mathf.Max(.08f, speed * WalkClipSeconds / (CatFootPlacement.Stride * SizeRatio)));
            if (marker.gameObject.activeSelf && (Time.time >= markerUntil || !Walking))
                marker.gameObject.SetActive(false);

            if (Walking && !agent.pathPending &&
                (!agent.hasPath || agent.remainingDistance <= agent.stoppingDistance + Reach))
            {
                Walking = false;
                agent.ResetPath();
                ScheduleRoam();
                animator.SetInteger(Rest, Random.Range(0, 3));
            }

            if (!roam || Walking || Time.time < nextRoam)
                return;

            ScheduleRoam();
            if (interestPoints.Count > 0 && Random.value < .45f &&
                SetDestination(interestPoints[Random.Range(0, interestPoints.Count)], false))
                return;
            var offset = Random.insideUnitCircle.normalized * Random.Range(.9f, 2.7f);
            SetDestination(transform.position + new Vector3(offset.x, 0, offset.y), false);
        }

        private void LateUpdate() => contactShadow.position = transform.position + Vector3.up * .045f;

        private void ScheduleRoam() => nextRoam = Time.time + Random.Range(5f, 12f);
    }
}
