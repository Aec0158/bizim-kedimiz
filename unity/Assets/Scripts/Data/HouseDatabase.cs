using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Firebase.Database;
using Newtonsoft.Json.Linq;

namespace BizimKedimiz.Data
{
    public interface IHouseDatabase
    {
        Task<JToken> Read(string path);
        IDisposable Watch(string path, Action<JToken> changed, Action<string> failed);
        Task Update(string path, Dictionary<string, object> values);
    }

    internal sealed class FirebaseHouseDatabase : IHouseDatabase
    {
        private readonly FirebaseDatabase database;

        public FirebaseHouseDatabase(FirebaseDatabase database) => this.database = database;

        private DatabaseReference Reference(string path) => database.RootReference.Child(path);

        public async Task<JToken> Read(string path) => Parse(await Reference(path).GetValueAsync());

        public IDisposable Watch(string path, Action<JToken> changed, Action<string> failed)
        {
            var reference = Reference(path);
            EventHandler<ValueChangedEventArgs> listener = (_, args) =>
            {
                if (args.DatabaseError != null)
                    failed(args.DatabaseError.Message);
                else
                    changed(Parse(args.Snapshot));
            };
            reference.ValueChanged += listener;
            return new Subscription(() => reference.ValueChanged -= listener);
        }

        public Task Update(string path, Dictionary<string, object> values) =>
            Reference(path).UpdateChildrenAsync(values);

        private static JToken Parse(DataSnapshot snapshot) => snapshot.Exists
            ? JToken.Parse(snapshot.GetRawJsonValue())
            : null;

        private sealed class Subscription : IDisposable
        {
            private readonly Action unsubscribe;
            public Subscription(Action unsubscribe) => this.unsubscribe = unsubscribe;
            public void Dispose() => unsubscribe();
        }
    }

    internal static class HouseJson
    {
        // RTDB represents dense numeric children as arrays in JSON.
        public static IEnumerable<KeyValuePair<string, JToken>> Entries(JToken value)
        {
            if (value is JObject obj)
                return obj;
            if (value is JArray array)
                return array.Select((entry, index) => new KeyValuePair<string, JToken>(
                    index.ToString(System.Globalization.CultureInfo.InvariantCulture), entry))
                    .Where(entry => entry.Value.Type != JTokenType.Null);
            return Enumerable.Empty<KeyValuePair<string, JToken>>();
        }

        public static object DatabaseValue(JToken value) => value switch
        {
            JObject obj => obj.Properties().ToDictionary(p => p.Name, p => DatabaseValue(p.Value)),
            JArray array => array.Select(DatabaseValue).ToList(),
            JValue scalar => scalar.Value,
            _ => null
        };

        public static readonly object Timestamp = new Dictionary<string, object> { [".sv"] = "timestamp" };
    }
}
