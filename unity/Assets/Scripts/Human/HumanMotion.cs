using UnityEngine;

namespace BizimKedimiz.Human
{
    /// <summary>
    /// Elle yazılmış hareket: dinlenme duruşu (kollar yanda, parmaklar hafif kıvrık), nefes, baş hareketi,
    /// göz kırpma ve el sallama. Kemiklerin bağlama yönleri dünya eksenine hizalı olduğundan her kemik
    /// "karakter uzayında şu yöne baksın" diye yönlendirilir.
    /// </summary>
    public sealed class HumanMotion : MonoBehaviour
    {
        private HumanAvatar avatar;
        private float seed, nextBlink, blinkUntil, waveUntil, waveStart;
        private Vector3 lookTarget;
        private bool hasLook;

        public bool Waving => Time.time < waveUntil;

        public void Bind(HumanAvatar owner)
        {
            avatar = owner;
            seed = Random.value * 100;
            nextBlink = Time.time + Random.Range(1f, 3f);
        }

        public void Wave(float seconds = 2.6f)
        {
            waveStart = Time.time;
            waveUntil = Time.time + seconds;
        }

        public void LookAt(Vector3 world) { lookTarget = world; hasLook = true; }
        public void ClearLook() => hasLook = false;

        private Transform B(string name) => avatar.BoneMap.TryGetValue(name, out var t) ? t : null;

        private Vector3 Rest(string bone) => (avatar.BindTail(bone) - avatar.BindHead(bone)).normalized;

        /// <summary>Kemiği karakter uzayındaki bir yöne çevirir (ebeveynin o anki dönüşünü hesaba katar).</summary>
        private void Aim(string name, Vector3 direction, float blend = 1)
        {
            var bone = B(name);
            if (bone == null) return;
            var parent = Quaternion.Inverse(avatar.transform.rotation) * bone.parent.rotation;
            var local = Quaternion.FromToRotation(Rest(name), Quaternion.Inverse(parent) * direction.normalized);
            bone.localRotation = Quaternion.Slerp(Quaternion.identity, local, blend);
        }

        private void Turn(string name, Vector3 axis, float degrees)
        {
            var bone = B(name);
            if (bone != null) bone.localRotation = Quaternion.AngleAxis(degrees, axis);
        }

        private void LateUpdate() => Tick(Time.time);

        public void Tick(float now)
        {
            if (avatar == null || avatar.Bones == null) return;
            var t = now + seed;

            // Gövde: nefes ve hafif ağırlık aktarımı.
            Turn("pelvis", Vector3.forward, Mathf.Sin(t * 0.45f) * 1.2f);
            Turn("spine_01", Vector3.right, Mathf.Sin(t * 1.7f) * 0.6f);
            Turn("spine_02", Vector3.right, Mathf.Sin(t * 1.7f + 0.4f) * 0.8f);
            Turn("spine_03", Vector3.right, -1.5f + Mathf.Sin(t * 1.7f + 0.8f) * 1.1f);

            // Baş: bakılacak yer varsa ona, yoksa yavaşça etrafa.
            var yaw = Mathf.Sin(t * 0.31f) * 9 + Mathf.Sin(t * 0.13f) * 5;
            var pitch = Mathf.Sin(t * 0.23f) * 3 - 2;
            if (hasLook && B("head") != null)
            {
                var local = avatar.transform.InverseTransformPoint(lookTarget) - avatar.transform.InverseTransformPoint(B("head").position);
                yaw = Mathf.Clamp(Mathf.Atan2(local.x, local.z) * Mathf.Rad2Deg, -50, 50);
                pitch = Mathf.Clamp(-Mathf.Atan2(local.y, new Vector2(local.x, local.z).magnitude) * Mathf.Rad2Deg, -20, 25);
            }
            var neck = B("neck_01");
            if (neck != null) neck.localRotation = Quaternion.Euler(pitch * 0.4f, yaw * 0.4f, 0);
            var head = B("head");
            if (head != null) head.localRotation = Quaternion.Euler(pitch * 0.6f, yaw * 0.6f, Mathf.Sin(t * 0.37f) * 1.5f);

            // Kollar: hafif dışa açık, dirsekler hafif kırık.
            var wave = Waving ? Mathf.Clamp01(Mathf.Min((Time.time - waveStart) * 4, (waveUntil - Time.time) * 4)) : 0;
            foreach (var side in new[] { "l", "r" })
            {
                var sign = Mathf.Sign(avatar.BindHead("upperarm_" + side).x);
                var swing = Mathf.Sin(t * 1.7f + (side == "l" ? 0 : 1)) * 0.015f;
                Turn("clavicle_" + side, Vector3.forward, 0);
                var upper = new Vector3(sign * 0.16f, -1, 0.04f + swing);
                var lower = new Vector3(sign * 0.08f, -1, 0.22f);
                var hand = new Vector3(sign * 0.02f, -1, 0.18f);
                if (side == "r" && wave > 0)
                {
                    var flap = Mathf.Sin((Time.time - waveStart) * 11) * 0.45f;
                    upper = Vector3.Slerp(upper, new Vector3(sign * 0.85f, 0.35f, 0.2f), wave);
                    lower = Vector3.Slerp(lower, new Vector3(sign * (0.15f + flap), 1, 0.25f), wave);
                    hand = Vector3.Slerp(hand, new Vector3(sign * (0.1f + flap), 1, 0.1f), wave);
                }
                Aim("upperarm_" + side, upper);
                Aim("lowerarm_" + side, lower);
                Aim("hand_" + side, hand);
                foreach (var finger in new[] { "index", "middle", "ring", "pinky" })
                    for (var k = 1; k <= 3; k++)
                    {
                        var name = $"{finger}_0{k}_{side}";
                        var rest = Rest(name);
                        var axis = Vector3.Cross(rest, Vector3.down);
                        if (axis.sqrMagnitude < 1e-6f) continue;
                        var curl = (wave > 0 && side == "r" ? 6 : 18) + k * 6 + (finger == "pinky" ? 6 : 0);
                        Turn(name, axis.normalized, curl);
                    }
            }

            // Göz kırpma.
            if (Time.time > nextBlink)
            {
                blinkUntil = Time.time + 0.14f;
                nextBlink = Time.time + Random.Range(2.5f, 5.5f);
            }
            var blink = Time.time < blinkUntil ? Mathf.Sin((blinkUntil - Time.time) / 0.14f * Mathf.PI) : 0;
            avatar.SetBlink(blink);
        }
    }
}
