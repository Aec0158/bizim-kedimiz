using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace BizimKedimiz
{
    /// <summary>
    /// Çevrimdışı rekor kuyruğu (eski uygulamanın offlineScores.js'i): ortak eve yazılamayan rekor cihazda bekler,
    /// bağlantı gelince gönderilir. Aynı oda/kişi/oyun/zorluk için yalnız en yüksek skor tutulur; bir gönderimin
    /// onayı yalnız ondan büyük olmayan kayıtları siler, böylece bu arada gelen daha yeni rekor kaybolmaz.
    /// Saf mantıktır: depolama metin olarak verilir (PlayerPrefs dışarıda).
    /// </summary>
    public static class ScoreQueue
    {
        public const string StorageKey = "unity-score-queue";
        public const int MaxEntries = 12;
        public const int MaxScore = 100000;
        private static readonly string[] Games = { "stack", "catch", "memory", "number" };

        [Serializable]
        public sealed class Entry
        {
            public string room, uid, game;
            public int level, score;
            public long at;

            public bool SameSlot(Entry other) =>
                other != null && other.room == room && other.uid == uid && other.game == game && other.level == level;
        }

        [Serializable]
        private sealed class Stored
        {
            public List<Entry> entries = new();
        }

        public static bool Valid(Entry entry) =>
            entry != null && !string.IsNullOrEmpty(entry.room) && !string.IsNullOrEmpty(entry.uid) &&
            Array.IndexOf(Games, entry.game) >= 0 && entry.level is >= 0 and <= 2 &&
            entry.score is >= 0 and <= MaxScore;

        /// <summary>Kayıtlı kuyruğu okur; bozuk veya geçersiz kayıtları atlar.</summary>
        public static List<Entry> Read(string json)
        {
            if (string.IsNullOrWhiteSpace(json)) return new List<Entry>();
            try
            {
                var stored = JsonUtility.FromJson<Stored>(json);
                return stored?.entries?.Where(Valid).Take(MaxEntries).ToList() ?? new List<Entry>();
            }
            catch (ArgumentException) { return new List<Entry>(); }
        }

        public static string Write(IEnumerable<Entry> entries) =>
            JsonUtility.ToJson(new Stored { entries = entries.Where(Valid).Take(MaxEntries).ToList() });

        /// <summary>Rekoru kuyruğa ekler; aynı yuvada daha yüksek bir skor zaten bekliyorsa onu korur.</summary>
        public static string Add(string json, Entry entry)
        {
            if (!Valid(entry)) throw new ArgumentException("Geçersiz skor.", nameof(entry));
            var entries = Read(json);
            var index = entries.FindIndex(e => e.SameSlot(entry));
            if (index < 0)
            {
                // Kuyruk doluysa en eski kayıt yer açar.
                if (entries.Count >= MaxEntries) entries.RemoveAt(0);
                entries.Add(entry);
            }
            else if (entry.score > entries[index].score) entries[index] = entry;
            return Write(entries);
        }

        /// <summary>Gönderilen skoru onaylar: aynı yuvada ondan büyük olmayan kayıtları siler, daha yenisini bırakır.</summary>
        public static string Acknowledge(string json, Entry sent) =>
            Write(Read(json).Where(e => !e.SameSlot(sent) || e.score > sent.score));

        /// <summary>Bu oda ve kişi için bekleyen kayıtlar.</summary>
        public static List<Entry> Pending(string json, string room, string uid) =>
            Read(json).Where(e => e.room == room && e.uid == uid).ToList();

        /// <summary>Hesap silinince o kişinin bekleyen kayıtlarını atar.</summary>
        public static string Forget(string json, string uid) => Write(Read(json).Where(e => e.uid != uid));
    }
}
