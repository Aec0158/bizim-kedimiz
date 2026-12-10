using UnityEngine;

namespace BizimKedimiz.Human
{
    /// <summary>
    /// Elle yazılmış hareket. Kemiklerin bağlama yönleri dünya eksenine hizalı olduğundan her kemik
    /// "karakter uzayında şu yöne baksın" diye yönlendirilir. Duruşlar: ayakta, yürüme, oturma, uzanma,
    /// çömelme, uzanıp bir şeyle uğraşma, kitap okuma, sarılma, öpme, beşlik, dans ve el sallama.
    /// Duruşlar arasında yumuşak geçiş yapılır.
    /// </summary>
    public sealed class HumanMotion : MonoBehaviour
    {
        public enum Act { Idle, Walk, Sit, Lie, Kneel, Reach, Read, Hug, Kiss, HighFive, Dance, Play }

        private HumanAvatar avatar;
        private float seed, nextBlink, blinkUntil, waveUntil, waveStart, phase;
        private Vector3 lookTarget;
        private bool hasLook;
        private Vector3 pelvisRest;
        private float hipHeight;
        private Act act = Act.Idle, previous = Act.Idle;
        private float actStart = -10;

        /// <summary>Yürürken 0–1 arası hız (adım sıklığı ve kol salınımı).</summary>
        public float WalkAmount { get; set; }
        /// <summary>Oturma yüksekliği (karakterin bulunduğu zeminden, metre).</summary>
        public float SeatHeight { get; set; } = 0.45f;
        public bool EyesClosed { get; set; }
        public Act Current => act;
        public bool Waving => Time.time < waveUntil;

        public void Bind(HumanAvatar owner)
        {
            avatar = owner;
            seed = Random.value * 100;
            nextBlink = Time.time + Random.Range(1f, 3f);
            var pelvis = B("pelvis");
            pelvisRest = pelvis != null ? pelvis.localPosition : Vector3.zero;
            hipHeight = Mathf.Max(0.6f, (avatar.BindHead("thigh_l").y + avatar.BindHead("thigh_r").y) / 2);
        }

        public void Play(Act next)
        {
            if (next == act) return;
            previous = act;
            act = next;
            actStart = Time.time;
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

        private void Aim(string name, Vector3 direction)
        {
            var bone = B(name);
            if (bone == null || direction.sqrMagnitude < 1e-6f) return;
            var parent = Quaternion.Inverse(avatar.transform.rotation) * bone.parent.rotation;
            bone.localRotation = Quaternion.FromToRotation(Rest(name), Quaternion.Inverse(parent) * direction.normalized);
        }

        private void Turn(string name, Quaternion rotation)
        {
            var bone = B(name);
            if (bone != null) bone.localRotation = rotation;
        }

        /// <summary>Bir duruşun bütün yönleri; iki duruş arasında karıştırılır.</summary>
        private struct Pose
        {
            public Vector3 UpperL, UpperR, LowerL, LowerR, HandL, HandR, ThighL, ThighR, CalfL, CalfR;
            public float Drop, Lean, HeadPitch, HeadRoll, Sway, Curl;

            public static Pose Lerp(Pose a, Pose b, float t) => new()
            {
                UpperL = Vector3.Slerp(a.UpperL, b.UpperL, t), UpperR = Vector3.Slerp(a.UpperR, b.UpperR, t),
                LowerL = Vector3.Slerp(a.LowerL, b.LowerL, t), LowerR = Vector3.Slerp(a.LowerR, b.LowerR, t),
                HandL = Vector3.Slerp(a.HandL, b.HandL, t), HandR = Vector3.Slerp(a.HandR, b.HandR, t),
                ThighL = Vector3.Slerp(a.ThighL, b.ThighL, t), ThighR = Vector3.Slerp(a.ThighR, b.ThighR, t),
                CalfL = Vector3.Slerp(a.CalfL, b.CalfL, t), CalfR = Vector3.Slerp(a.CalfR, b.CalfR, t),
                Drop = Mathf.Lerp(a.Drop, b.Drop, t), Lean = Mathf.Lerp(a.Lean, b.Lean, t),
                HeadPitch = Mathf.Lerp(a.HeadPitch, b.HeadPitch, t), HeadRoll = Mathf.Lerp(a.HeadRoll, b.HeadRoll, t),
                Sway = Mathf.Lerp(a.Sway, b.Sway, t), Curl = Mathf.Lerp(a.Curl, b.Curl, t)
            };
        }

        private Pose Build(Act which, float t, float sl, float sr)
        {
            var p = new Pose
            {
                UpperL = new Vector3(sl * 0.16f, -1, 0.04f), UpperR = new Vector3(sr * 0.16f, -1, 0.04f),
                LowerL = new Vector3(sl * 0.08f, -1, 0.22f), LowerR = new Vector3(sr * 0.08f, -1, 0.22f),
                HandL = new Vector3(sl * 0.02f, -1, 0.18f), HandR = new Vector3(sr * 0.02f, -1, 0.18f),
                ThighL = new Vector3(sl * 0.03f, -1, 0), ThighR = new Vector3(sr * 0.03f, -1, 0),
                CalfL = new Vector3(0, -1, -0.02f), CalfR = new Vector3(0, -1, -0.02f),
                Lean = -1.5f, HeadPitch = -2, Curl = 18
            };
            var breathe = Mathf.Sin(t * 1.7f);
            switch (which)
            {
                case Act.Walk:
                {
                    var amount = Mathf.Clamp01(WalkAmount);
                    float Swing(float offset) => Mathf.Sin(phase + offset) * 0.5f * amount;
                    float Bend(float offset) => Mathf.Max(0, Mathf.Sin(phase + offset + 1.1f)) * 0.9f * amount;
                    var l = Swing(0); var r = Swing(Mathf.PI);
                    p.ThighL = new Vector3(sl * 0.04f, -Mathf.Cos(l), Mathf.Sin(l));
                    p.ThighR = new Vector3(sr * 0.04f, -Mathf.Cos(r), Mathf.Sin(r));
                    p.CalfL = new Vector3(0, -Mathf.Cos(l - Bend(0)), Mathf.Sin(l - Bend(0)));
                    p.CalfR = new Vector3(0, -Mathf.Cos(r - Bend(Mathf.PI)), Mathf.Sin(r - Bend(Mathf.PI)));
                    p.UpperL = new Vector3(sl * 0.12f, -1, -r * 0.7f);
                    p.UpperR = new Vector3(sr * 0.12f, -1, -l * 0.7f);
                    p.LowerL = new Vector3(sl * 0.06f, -1, 0.3f - r * 0.4f);
                    p.LowerR = new Vector3(sr * 0.06f, -1, 0.3f - l * 0.4f);
                    p.Drop = -Mathf.Abs(Mathf.Cos(phase)) * 0.025f * amount + 0.012f * amount;
                    p.Lean = 3 * amount;
                    p.Sway = Mathf.Sin(phase) * 2.5f * amount;
                    break;
                }
                case Act.Sit:
                    p.ThighL = new Vector3(sl * 0.1f, -0.12f, 1); p.ThighR = new Vector3(sr * 0.1f, -0.12f, 1);
                    p.CalfL = new Vector3(sl * 0.02f, -1, 0.15f); p.CalfR = new Vector3(sr * 0.02f, -1, 0.15f);
                    p.UpperL = new Vector3(sl * 0.2f, -1, 0.35f); p.UpperR = new Vector3(sr * 0.2f, -1, 0.35f);
                    p.LowerL = new Vector3(-sl * 0.15f, -0.25f, 1); p.LowerR = new Vector3(-sr * 0.15f, -0.25f, 1);
                    p.HandL = p.LowerL; p.HandR = p.LowerR;
                    p.Drop = hipHeight - SeatHeight - 0.06f;
                    p.Lean = -5;
                    break;
                case Act.Lie:
                    p.UpperL = new Vector3(sl * 0.12f, -1, 0); p.UpperR = new Vector3(sr * 0.12f, -1, 0);
                    p.LowerL = new Vector3(sl * 0.05f, -1, 0.1f); p.LowerR = new Vector3(sr * 0.05f, -1, 0.1f);
                    p.ThighL = new Vector3(sl * 0.05f, -1, 0.05f); p.ThighR = new Vector3(sr * 0.03f, -1, 0.12f);
                    p.CalfL = new Vector3(0, -1, -0.05f); p.CalfR = new Vector3(0, -1, -0.1f);
                    p.Lean = 0; p.HeadPitch = 0; p.HeadRoll = 8;
                    break;
                case Act.Kneel:
                    p.ThighL = new Vector3(sl * 0.3f, -0.45f, 1); p.ThighR = new Vector3(sr * 0.25f, -0.95f, 0.35f);
                    p.CalfL = new Vector3(0, -1, -0.1f); p.CalfR = new Vector3(0, -0.15f, -1);
                    p.UpperL = new Vector3(sl * 0.15f, -0.75f, 0.75f); p.UpperR = new Vector3(sr * 0.15f, -0.8f, 0.7f);
                    p.LowerL = new Vector3(-sl * 0.1f, -0.7f, 0.8f); p.LowerR = new Vector3(-sr * 0.1f, -0.75f, 0.75f);
                    p.HandL = p.LowerL; p.HandR = p.LowerR;
                    p.Drop = hipHeight * 0.48f;
                    p.Lean = 22; p.HeadPitch = 18;
                    // Bir şeyi temizler gibi eller ileri geri.
                    var scrub = Mathf.Sin(t * 7) * 0.18f;
                    p.LowerR += new Vector3(scrub, 0, scrub * 0.5f);
                    break;
                case Act.Reach:
                case Act.Play:
                {
                    var busy = Mathf.Sin(t * (which == Act.Play ? 9 : 4)) * 0.12f;
                    p.UpperL = new Vector3(sl * 0.2f, -0.65f, 0.75f); p.UpperR = new Vector3(sr * 0.2f, -0.65f, 0.75f);
                    p.LowerL = new Vector3(-sl * 0.2f + busy, -0.35f, 1); p.LowerR = new Vector3(-sr * 0.2f - busy, -0.35f, 1);
                    p.HandL = new Vector3(-sl * 0.1f, -0.6f, 1); p.HandR = new Vector3(-sr * 0.1f, -0.6f, 1);
                    p.Lean = 8; p.HeadPitch = 14; p.Curl = 30;
                    break;
                }
                case Act.Read:
                    p.UpperL = new Vector3(sl * 0.25f, -1, 0.2f); p.UpperR = new Vector3(sr * 0.25f, -1, 0.2f);
                    p.LowerL = new Vector3(-sl * 0.35f, 0.35f, 1); p.LowerR = new Vector3(-sr * 0.35f, 0.35f, 1);
                    p.HandL = new Vector3(-sl * 0.5f, 0.6f, 0.6f); p.HandR = new Vector3(-sr * 0.5f, 0.6f, 0.6f);
                    p.HeadPitch = 22 + Mathf.Sin(t * 0.5f) * 3; p.Curl = 35;
                    break;
                case Act.Hug:
                    p.UpperL = new Vector3(sl * 0.3f, -0.2f, 1); p.UpperR = new Vector3(sr * 0.3f, -0.05f, 1);
                    p.LowerL = new Vector3(-sl * 1, -0.1f, 0.35f); p.LowerR = new Vector3(-sr * 1, 0.05f, 0.35f);
                    p.HandL = new Vector3(-sl * 1, -0.2f, -0.1f); p.HandR = new Vector3(-sr * 1, 0, -0.1f);
                    p.Lean = 6 + breathe; p.HeadRoll = 12; p.HeadPitch = 4; p.Sway = Mathf.Sin(t * 1.3f) * 3;
                    break;
                case Act.Kiss:
                    p.UpperL = new Vector3(sl * 0.25f, -0.7f, 0.7f); p.UpperR = new Vector3(sr * 0.25f, -0.7f, 0.7f);
                    p.LowerL = new Vector3(-sl * 0.8f, -0.1f, 0.6f); p.LowerR = new Vector3(-sr * 0.8f, -0.1f, 0.6f);
                    p.Lean = 9; p.HeadPitch = 6; p.HeadRoll = 14;
                    break;
                case Act.HighFive:
                {
                    var tap = Mathf.Sin(Mathf.Clamp01((Time.time - actStart) / 0.9f) * Mathf.PI) * 0.15f;
                    p.UpperR = new Vector3(sr * 0.25f, 0.95f, 0.45f + tap);
                    p.LowerR = new Vector3(sr * 0.05f, 1, 0.3f + tap);
                    p.HandR = new Vector3(0, 1, 0.1f);
                    p.Curl = 4;
                    p.Lean = 3;
                    break;
                }
                case Act.Dance:
                {
                    var beat = t * 4.2f;
                    p.UpperL = new Vector3(sl * 0.8f, Mathf.Sin(beat) * 0.7f, 0.3f);
                    p.UpperR = new Vector3(sr * 0.8f, Mathf.Sin(beat + Mathf.PI) * 0.7f, 0.3f);
                    p.LowerL = new Vector3(sl * 0.3f, 0.6f + Mathf.Sin(beat) * 0.3f, 0.4f);
                    p.LowerR = new Vector3(sr * 0.3f, 0.6f + Mathf.Sin(beat + Mathf.PI) * 0.3f, 0.4f);
                    var step = Mathf.Sin(beat * 0.5f) * 0.25f;
                    p.ThighL = new Vector3(sl * 0.06f, -1, Mathf.Max(0, step)); p.ThighR = new Vector3(sr * 0.06f, -1, Mathf.Max(0, -step));
                    p.CalfL = new Vector3(0, -1, -Mathf.Max(0, step)); p.CalfR = new Vector3(0, -1, -Mathf.Max(0, -step));
                    p.Drop = Mathf.Abs(Mathf.Sin(beat)) * 0.05f;
                    p.Sway = Mathf.Sin(beat * 0.5f) * 9; p.HeadRoll = Mathf.Sin(beat * 0.5f) * 8;
                    break;
                }
            }
            return p;
        }

        private void LateUpdate() => Tick(Time.time);

        public void Tick(float now)
        {
            if (avatar == null || avatar.Bones == null) return;
            var t = now + seed;
            phase += Time.deltaTime * Mathf.Lerp(5.5f, 8.5f, Mathf.Clamp01(WalkAmount));
            var sl = Mathf.Sign(avatar.BindHead("upperarm_l").x);
            var sr = -sl;
            var blend = Mathf.SmoothStep(0, 1, Mathf.Clamp01((Time.time - actStart) / 0.45f));
            var pose = blend >= 1 ? Build(act, t, sl, sr) : Pose.Lerp(Build(previous, t, sl, sr), Build(act, t, sl, sr), blend);

            // Gövde.
            var pelvis = B("pelvis");
            if (pelvis != null) pelvis.localPosition = pelvisRest - new Vector3(0, pose.Drop, 0);
            var breathe = Mathf.Sin(t * 1.7f);
            Turn("pelvis", Quaternion.Euler(0, 0, Mathf.Sin(t * 0.45f) * 1.2f + pose.Sway));
            Turn("spine_01", Quaternion.Euler(breathe * 0.6f + pose.Lean * 0.3f, 0, -pose.Sway * 0.5f));
            Turn("spine_02", Quaternion.Euler(breathe * 0.8f + pose.Lean * 0.35f, 0, -pose.Sway * 0.3f));
            Turn("spine_03", Quaternion.Euler(breathe * 1.1f + pose.Lean * 0.35f, 0, 0));

            // Baş.
            var yaw = Mathf.Sin(t * 0.31f) * 9 + Mathf.Sin(t * 0.13f) * 5;
            var pitch = Mathf.Sin(t * 0.23f) * 3 + pose.HeadPitch;
            if (hasLook && B("head") != null)
            {
                var local = avatar.transform.InverseTransformPoint(lookTarget) - avatar.transform.InverseTransformPoint(B("head").position);
                yaw = Mathf.Clamp(Mathf.Atan2(local.x, local.z) * Mathf.Rad2Deg, -55, 55);
                pitch = Mathf.Clamp(-Mathf.Atan2(local.y, new Vector2(local.x, local.z).magnitude) * Mathf.Rad2Deg, -20, 30);
            }
            if (act == Act.Lie) yaw *= 0.2f;
            Turn("neck_01", Quaternion.Euler(pitch * 0.4f, yaw * 0.4f, pose.HeadRoll * 0.4f));
            Turn("head", Quaternion.Euler(pitch * 0.6f, yaw * 0.6f, pose.HeadRoll * 0.6f + Mathf.Sin(t * 0.37f) * 1.5f));

            // El sallama her duruşun üstüne sağ kola biner.
            var wave = Waving ? Mathf.Clamp01(Mathf.Min((Time.time - waveStart) * 4, (waveUntil - Time.time) * 4)) : 0;
            if (wave > 0)
            {
                var flap = Mathf.Sin((Time.time - waveStart) * 11) * 0.45f;
                pose.UpperR = Vector3.Slerp(pose.UpperR, new Vector3(sr * 0.85f, 0.35f, 0.2f), wave);
                pose.LowerR = Vector3.Slerp(pose.LowerR, new Vector3(sr * (0.15f + flap), 1, 0.25f), wave);
                pose.HandR = Vector3.Slerp(pose.HandR, new Vector3(sr * (0.1f + flap), 1, 0.1f), wave);
            }

            // Bacaklar.
            Aim("thigh_l", pose.ThighL); Aim("thigh_r", pose.ThighR);
            Aim("calf_l", pose.CalfL); Aim("calf_r", pose.CalfR);
            var footForward = new Vector3(0, -0.45f, 1);
            Aim("foot_l", footForward); Aim("foot_r", footForward);

            // Kollar ve parmaklar.
            foreach (var side in new[] { "l", "r" })
            {
                var left = side == "l";
                Turn("clavicle_" + side, Quaternion.identity);
                Aim("upperarm_" + side, left ? pose.UpperL : pose.UpperR);
                Aim("lowerarm_" + side, left ? pose.LowerL : pose.LowerR);
                Aim("hand_" + side, left ? pose.HandL : pose.HandR);
                foreach (var finger in new[] { "index", "middle", "ring", "pinky" })
                    for (var k = 1; k <= 3; k++)
                    {
                        var name = $"{finger}_0{k}_{side}";
                        var axis = Vector3.Cross(Rest(name), Vector3.down);
                        if (axis.sqrMagnitude < 1e-6f) continue;
                        var curl = (wave > 0 && !left ? 6 : pose.Curl) + k * 6 + (finger == "pinky" ? 6 : 0);
                        Turn(name, Quaternion.AngleAxis(curl, axis.normalized));
                    }
            }

            // Göz kırpma (uyurken kapalı).
            if (Time.time > nextBlink)
            {
                blinkUntil = Time.time + 0.14f;
                nextBlink = Time.time + Random.Range(2.5f, 5.5f);
            }
            var blink = Time.time < blinkUntil ? Mathf.Sin((blinkUntil - Time.time) / 0.14f * Mathf.PI) : 0;
            avatar.SetBlink(EyesClosed ? 1 : blink);
        }
    }
}
