using System;
using System.Collections.Generic;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.Networking;

namespace BizimKedimiz.Data
{
    internal sealed partial class UnityWorld
    {
        [Serializable]
        private sealed class Config
        {
            public string apiKey;
            public string databaseUrl;
            public string googleClientId;
        }

        private const string SessionKey = "unity-cloud-session";

        [Serializable]
        private sealed class Session
        {
            public string uid, email, refresh;
        }

        private readonly Config config;
        private readonly SemaphoreSlim refreshGate = new(1);
        private string token, refresh;
        private DateTimeOffset expiry;
        private int generation;

        public string UserId { get; private set; }
        public string Email { get; private set; }
        public string Room { get; private set; }
        /// <summary>Google hesabındaki ad (yalnızca Google girişinde gelir).</summary>
        public string DisplayName { get; private set; }
        public bool Configured => config != null && !string.IsNullOrWhiteSpace(config.apiKey) &&
            Uri.TryCreate(config.databaseUrl, UriKind.Absolute, out var uri) && uri.Scheme == "https";
        public bool SignedIn => UserId != null;
        public string GoogleClientId => config?.googleClientId;

        internal UnityWorld()
        {
            var asset = Resources.Load<TextAsset>("UnityCloud");
            if (asset != null) config = JsonUtility.FromJson<Config>(asset.text);
        }

        internal async Task SignIn(string email, string password, bool register)
        {
            var run = ++generation;
            var data = await Auth(register ? "signUp" : "signInWithPassword", new JObject
            {
                ["email"] = email.Trim(), ["password"] = password, ["returnSecureToken"] = true
            });
            await CompleteSignIn(run, data);
        }

        /// <summary>Google kimlik jetonuyla giriş. Eski uygulamadan taşınan Google hesapları aynı kimlikle açılır.</summary>
        internal async Task SignInWithGoogle(string idToken)
        {
            var run = ++generation;
            var data = await Auth("signInWithIdp", new JObject
            {
                ["postBody"] = "id_token=" + Uri.EscapeDataString(idToken) + "&providerId=google.com",
                ["requestUri"] = "http://localhost",
                ["returnSecureToken"] = true,
                ["returnIdpCredential"] = true
            });
            await CompleteSignIn(run, data);
        }

        private async Task CompleteSignIn(int run, JToken data)
        {
            CheckSession(run);
            UserId = (string)data["localId"];
            Email = (string)data["email"];
            DisplayName = (string)data["firstName"] ?? (string)data["displayName"] ?? (string)data["fullName"];
            ReadTokens(data, "idToken", "refreshToken", "expiresIn");
            try
            {
                Room = (string)await Read($"worldByUser/{UserId}");
                CheckSession(run);
                Persist();
            }
            catch
            {
                if (run == generation) SignOut();
                throw;
            }
        }

        /// <summary>Önceki oturumu cihazdan geri yükler. Çevrimdışıysa oturum açık kalır, yenileme sonra denenir.</summary>
        internal async Task<bool> TryRestore()
        {
            if (!Configured || SignedIn) return SignedIn;
            Session saved;
            try { saved = JsonUtility.FromJson<Session>(PlayerPrefs.GetString(SessionKey, "")); }
            catch (ArgumentException) { saved = null; }
            if (saved == null || string.IsNullOrEmpty(saved.uid) || string.IsNullOrEmpty(saved.refresh)) return false;
            var run = ++generation;
            UserId = saved.uid;
            Email = saved.email;
            refresh = saved.refresh;
            expiry = DateTimeOffset.MinValue;
            try
            {
                Room = (string)await Read($"worldByUser/{UserId}");
                CheckSession(run);
                Persist();
                return true;
            }
            catch (CloudError error) when (error.Code is 400 or 401 or 403)
            {
                if (run == generation) SignOut();
                return false;
            }
            catch (CloudError)
            {
                return run == generation && SignedIn;
            }
        }

        private void Persist()
        {
            if (!SignedIn || string.IsNullOrEmpty(refresh)) return;
            PlayerPrefs.SetString(SessionKey, JsonUtility.ToJson(new Session { uid = UserId, email = Email, refresh = refresh }));
            PlayerPrefs.Save();
        }

        internal Task ResetPassword(string email) => Auth("sendOobCode", new JObject
        {
            ["email"] = email.Trim(), ["requestType"] = "PASSWORD_RESET"
        });

        /// <summary>Hesaptan çıkar ve cihazdaki oturumu siler.</summary>
        internal void SignOut()
        {
            Detach();
            PlayerPrefs.DeleteKey(SessionKey);
            PlayerPrefs.Save();
        }

        /// <summary>Sahne kapanırken bellekteki oturumu bırakır; cihazdaki oturum kalır.</summary>
        internal void Detach()
        {
            generation++;
            UserId = Email = Room = token = refresh = null;
        }

        internal async Task CreateWorld()
        {
            var run = generation;
            // A random 48-bit code avoids guessable invites and room-name collisions.
            var bytes = new byte[6];
            using (var random = RandomNumberGenerator.Create()) random.GetBytes(bytes);
            const string alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
            ulong value = 0;
            foreach (var b in bytes) value = (value << 8) | b;
            var code = new char[10];
            for (var i = code.Length - 1; i >= 0; i--)
            {
                code[i] = alphabet[(int)(value & 31)];
                value >>= 5;
            }
            var room = new string(code);
            await Write($"worlds/{room}", new JObject { ["owner"] = UserId });
            CheckSession(run);
            await RememberRoom(room);
        }

        internal async Task AskToJoin(string code, string displayName)
        {
            var run = generation;
            await Write($"worlds/{code}/requests/{UserId}", new JValue(displayName));
            CheckSession(run);
            await RememberRoom(code);
        }

        private async Task RememberRoom(string room)
        {
            var run = generation;
            var uid = UserId;
            await Write($"worldByUser/{uid}", new JValue(room));
            CheckSession(run);
            Room = room;
        }

        internal async Task ClearRequest()
        {
            var room = Room;
            var uid = UserId;
            if (!string.IsNullOrEmpty(room))
                await Write($"worlds/{room}/requests/{uid}", null);
            await RememberRoom(null);
        }

        internal async Task<string> Owner()
        {
            try { return (string)await Read($"worlds/{Room}/owner"); }
            catch (CloudError error) when (error.Code is 401 or 403) { return null; }
        }

        internal Task<JToken> Partner() => Read($"worlds/{Room}/partner");
        internal Task<JToken> Requests() => Read($"worlds/{Room}/requests");
        internal Task Approve(string partner) => Write($"worlds/{Room}/partner", new JValue(partner));
        internal Task Decline(string user) => Write($"worlds/{Room}/requests/{user}", null);

        internal Task<JToken> Notes() => Read($"worlds/{Room}/notes", "orderBy=%22at%22&limitToLast=50");

        internal Task SendNote(string text) => Write($"worlds/{Room}/notes/{Guid.NewGuid():N}", new JObject
        {
            ["uid"] = UserId,
            ["text"] = text,
            ["at"] = new JObject { [".sv"] = "timestamp" }
        });

        /// <summary>Metin veya medya mesajı. Medya önce <see cref="UploadMedia"/> ile yüklenir.</summary>
        internal Task SendMessage(string text, string mediaId = null, string kind = null, bool once = false, string name = null, long size = 0)
        {
            var message = new JObject
            {
                ["uid"] = UserId,
                ["text"] = text,
                ["at"] = new JObject { [".sv"] = "timestamp" }
            };
            if (mediaId != null)
            {
                message["media"] = mediaId;
                message["kind"] = kind;
                if (once) message["once"] = true;
                if (!string.IsNullOrEmpty(name)) message["name"] = name.Length > 120 ? name.Substring(0, 120) : name;
                message["size"] = size;
            }
            return Write($"worlds/{Room}/notes/{Guid.NewGuid():N}", message);
        }

        private const int ChunkChars = 262144;

        /// <summary>Medyayı base64 parçalar halinde odaya yükler (Storage gerekmez). İlerleme 0–1 arası bildirilir.</summary>
        internal async Task<string> UploadMedia(byte[] bytes, string mime, string name, bool once, string recipient, Action<float> progress)
        {
            var id = Guid.NewGuid().ToString("N");
            var encoded = Convert.ToBase64String(bytes);
            var count = (encoded.Length + ChunkChars - 1) / ChunkChars;
            await Write($"worlds/{Room}/mediaIndex/{id}", new JObject
            {
                ["sender"] = UserId, ["recipient"] = recipient, ["mime"] = mime,
                ["name"] = name.Length > 120 ? name.Substring(0, 120) : name,
                ["count"] = count, ["size"] = bytes.Length, ["once"] = once
            });
            for (var i = 0; i < count; i++)
            {
                var start = i * ChunkChars;
                await Write($"worlds/{Room}/media/{id}/chunks/{i}", new JValue(encoded.Substring(start, Math.Min(ChunkChars, encoded.Length - start))));
                progress?.Invoke((i + 1f) / count);
            }
            await Write($"worlds/{Room}/mediaIndex/{id}/ready", new JValue(true));
            return id;
        }

        // Ortak ev verisi (kedi, kiler, bakım, mağaza, rekorlar, profiller) için ham erişim.
        internal Task<JToken> ReadPath(string path) => Read(path);
        internal Task PatchPath(string path, JObject values) =>
            Database(path, "PATCH", values.ToString(Newtonsoft.Json.Formatting.None));

        internal Task<JToken> MediaInfo(string id) => Read($"worlds/{Room}/mediaIndex/{id}");

        /// <summary>Tek gösterimlik medyayı açıldı olarak işaretler; ikinci kez açılamaz.</summary>
        internal Task MarkOpened(string id) =>
            Write($"worlds/{Room}/mediaIndex/{id}/openedAt", new JObject { [".sv"] = "timestamp" });

        internal async Task<byte[]> DownloadMedia(string id, int count, Action<float> progress)
        {
            var builder = new StringBuilder(count * ChunkChars);
            for (var i = 0; i < count; i++)
            {
                builder.Append((string)await Read($"worlds/{Room}/media/{id}/chunks/{i}"));
                progress?.Invoke((i + 1f) / count);
            }
            return Convert.FromBase64String(builder.ToString());
        }

        internal async Task DeleteMedia(string id, int count)
        {
            for (var i = 0; i < count; i++)
                await Write($"worlds/{Room}/media/{id}/chunks/{i}", null);
        }

        internal Task EditNote(string id, string text) => Write($"worlds/{Room}/notes/{id}/text", new JValue(text));
        internal Task DeleteNote(string id) => Write($"worlds/{Room}/notes/{id}", null);

        internal Task<JToken> DailyAnswer(string day, string user) => Read($"worlds/{Room}/daily/{day}/{user}");
        internal Task SaveDailyAnswer(string day, string text) => Write($"worlds/{Room}/daily/{day}/{UserId}", new JValue(text));
        internal Task<JToken> Plans() => Read($"worlds/{Room}/plans");
        internal Task AddPlan(string text) => Write($"worlds/{Room}/plans/{Guid.NewGuid():N}", new JObject
        {
            ["text"] = text, ["uid"] = UserId, ["done"] = false
        });
        internal Task TogglePlan(string id, bool complete) => Write($"worlds/{Room}/plans/{id}/done", new JValue(complete));
        internal Task<JToken> Reunion() => Read($"worlds/{Room}/reunion");
        internal Task SetReunion(string date) => Write($"worlds/{Room}/reunion", date == null ? null : new JValue(date));
        internal Task<JToken> Moods(string day) => Read($"worlds/{Room}/moods/{day}");
        internal Task SetMood(string day, string mood) => Write($"worlds/{Room}/moods/{day}/{UserId}", new JValue(mood));

        internal Task<JToken> LiveList() => Read($"worlds/{Room}/live", "orderBy=%22createdAt%22&limitToLast=12");
        internal Task<JToken> LiveSession(string id) => Read($"worlds/{Room}/live/{id}");
        internal async Task<string> Invite(string game, string guest)
        {
            var id = Guid.NewGuid().ToString("N");
            await Write($"worlds/{Room}/live/{id}", new JObject
            {
                ["kind"] = game, ["host"] = UserId, ["guest"] = guest,
                ["seed"] = UnityEngine.Random.Range(0, 1000000), ["createdAt"] = ServerTimestamp()
            });
            return id;
        }

        internal Task StartLive(string id) => Write($"worlds/{Room}/live/{id}/startedAt", ServerTimestamp());
        internal Task CloseLive(string id) => Write($"worlds/{Room}/live/{id}/closed",
            new JObject { ["uid"] = UserId, ["at"] = ServerTimestamp() });
        internal Task MoveLive(string id, int index, JObject move)
        {
            move["uid"] = UserId;
            move["at"] = ServerTimestamp();
            return Write($"worlds/{Room}/live/{id}/moves/{index}", move);
        }
        internal Task ReactLive(string id, string emoji) => Write($"worlds/{Room}/live/{id}/reactions/{UserId}",
            new JObject { ["emoji"] = emoji, ["at"] = ServerTimestamp() });
        internal Task<JToken> LiveRecords() => Read($"worlds/{Room}/liveRecords");
        internal Task SaveLiveRecord(string id, string user, int score) =>
            Write($"worlds/{Room}/liveRecords/{user}", new JObject { ["session"] = id, ["score"] = score });

        private static JObject ServerTimestamp() => new() { [".sv"] = "timestamp" };

        internal Task<JToken> ReadFurnishings(string room) => Read($"worlds/{room}/furnishings");

        /// <summary>Eski uygulamadan taşınan oda kaydı (yalnızca okunur, sunucu tarafında yazıldı).</summary>
        internal Task<JToken> ReadLegacy() => Read($"worlds/{Room}/legacy");

        internal Task WriteFurnishings(string room, JObject changes) =>
            Database($"worlds/{room}/furnishings", "PATCH", changes.ToString(Newtonsoft.Json.Formatting.None));

        private Task<JToken> Auth(string command, JObject payload)
        {
            if (!Configured) throw new InvalidOperationException("Çevrimiçi yapılandırma yüklenemedi.");
            return Request($"https://identitytoolkit.googleapis.com/v1/accounts:{command}?key={config.apiKey}",
                "POST", payload.ToString(Newtonsoft.Json.Formatting.None));
        }

        private Task<JToken> Read(string path, string query = null) => Database(path, "GET", null, query);

        private Task<JToken> Write(string path, JToken payload) =>
            Database(path, "PUT", (payload ?? JValue.CreateNull()).ToString(Newtonsoft.Json.Formatting.None));

        private async Task<JToken> Database(string path, string method, string body, string query = null)
        {
            var run = generation;
            var idToken = await Token();
            CheckSession(run);
            var url = $"{config.databaseUrl.TrimEnd('/')}/{path}.json?auth={UnityWebRequest.EscapeURL(idToken)}";
            if (query != null) url += "&" + query;
            var result = await Request(url, method, body);
            CheckSession(run);
            return result;
        }

        private async Task<string> Token()
        {
            await refreshGate.WaitAsync();
            try
            {
                if (!SignedIn) throw new InvalidOperationException("Önce giriş yap.");
                if (DateTimeOffset.UtcNow < expiry) return token;
                var run = generation;
                var data = await Request($"https://securetoken.googleapis.com/v1/token?key={config.apiKey}", "POST",
                    "grant_type=refresh_token&refresh_token=" + UnityWebRequest.EscapeURL(refresh),
                    "application/x-www-form-urlencoded");
                CheckSession(run);
                ReadTokens(data, "id_token", "refresh_token", "expires_in");
                return token;
            }
            finally { refreshGate.Release(); }
        }

        private void ReadTokens(JToken result, string idName, string refreshName, string secondsName)
        {
            token = (string)result[idName];
            refresh = (string)result[refreshName];
            if (!int.TryParse((string)result[secondsName], NumberStyles.None, CultureInfo.InvariantCulture, out var seconds))
                seconds = 3600;
            expiry = DateTimeOffset.UtcNow.AddSeconds(Math.Max(1, seconds - 90));
        }

        private void CheckSession(int run)
        {
            if (run != generation) throw new OperationCanceledException();
        }

        private static async Task<JToken> Request(string url, string method, string body,
            string contentType = "application/json")
        {
            using var request = new UnityWebRequest(url, method) { downloadHandler = new DownloadHandlerBuffer(), timeout = 15 };
            if (body != null)
            {
                request.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(body));
                request.SetRequestHeader("Content-Type", contentType);
            }
            var pending = request.SendWebRequest();
            while (!pending.isDone) await Task.Yield();
            var raw = request.downloadHandler.text;
            if (request.result != UnityWebRequest.Result.Success)
            {
                var message = "Bağlantı kurulamadı. Tekrar dene.";
                if (!string.IsNullOrWhiteSpace(raw))
                {
                    try
                    {
                        var obj = JObject.Parse(raw);
                        if (obj["error"] is JObject error)
                            message = ((string)error["message"] ?? "").Split(':')[0].Trim() switch
                            {
                                "INVALID_LOGIN_CREDENTIALS" or "INVALID_PASSWORD" or "EMAIL_NOT_FOUND" => "E-posta veya şifre hatalı.",
                                "EMAIL_EXISTS" => "Bu e-posta zaten kayıtlı.",
                                "INVALID_IDP_RESPONSE" or "INVALID_ID_TOKEN" => "Google girişi doğrulanamadı. Tekrar dene.",
                                "OPERATION_NOT_ALLOWED" => "Bu giriş yöntemi şu an kapalı.",
                                "USER_DISABLED" => "Bu hesap devre dışı bırakılmış.",
                                "INVALID_EMAIL" => "Geçerli bir e-posta yaz.",
                                "WEAK_PASSWORD" => "En az 6 karakterli bir şifre yaz.",
                                "TOO_MANY_ATTEMPTS_TRY_LATER" => "Çok fazla deneme yapıldı. Biraz sonra tekrar dene.",
                                "CREDENTIAL_TOO_OLD_LOGIN_AGAIN" => RecentLoginMessage,
                                "USER_NOT_FOUND" => "Bu hesap bulunamadı; daha önce silinmiş olabilir.",
                                _ => message
                            };
                        else if (request.responseCode is 401 or 403)
                            message = "Bu işlem için oda iznin yok veya davet kodu geçersiz.";
                    }
                    catch (Newtonsoft.Json.JsonException) { }
                }
                throw new CloudError(request.responseCode, message);
            }
            var data = JToken.Parse(raw);
            return data.Type == JTokenType.Null ? null : data;
        }

        internal sealed class CloudError : InvalidOperationException
        {
            public long Code { get; }
            public CloudError(long code, string message) : base(message) => Code = code;
        }
    }
}
