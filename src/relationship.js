export const dailyQuestions = [
  'Birlikte bir kitap yazsak adı ne olurdu?',
  'Bana en son ne zaman içinden teşekkür ettin?',
  'En sevdiğin mevsimi benimle nasıl geçirmek istersin?',
  'Birlikte bir sabah rutini seçelim: ne olsun?',
  'Sana huzur veren bir kokuyu anlatır mısın?',
  'Birlikte izlemek istediğin eski bir film var mı?',
  'Bugün seni en çok ne yordu?',
  'Kedimizin bir dileği olsa sence ne isterdi?',
  'Birlikte fotoğraf çekilmek istediğin yer neresi?',
  'Bu hafta kendin için yaptığın güzel şey ne?',
  'Birbirimize yeni bir lakap bulsak ne seçerdin?',
  'Seni tanıdığımda şaşırdığım bir özelliğin ne olabilir?',
  'Yalnızken yaptığın hangi şeyi birlikte denemeliyiz?',
  'Birbirimize bir kartpostal yazsak ilk cümlen ne olur?',
  'Çocukken hayal ettiğin bir geziyi anlat.',
  'Birlikte gönüllü bir iş yapsak ne olsun?',
  'Bana tarif etmek istediğin güzel bir manzara var mı?',
  'Önümüzdeki ay birbirimize nasıl daha çok zaman ayırabiliriz?',
  'İkimizin bir takımı olsa sloganımız ne olurdu?',
  'Birlikte dinlenmek senin için nasıl bir gün demek?',
  'Yeni bir şehirde ilk hangi sokağa yürümek istersin?',
  'Benimle paylaşmak istediğin komik bir hatıran ne?',
  'Bugün kendinle ilgili öğrendiğin şey ne?',
  'En sevdiğin tatlıyı birlikte ne zaman yapalım?',
  'Birlikte bir kursa gitsek ne öğrenelim?',
  'Bu aralar seni heyecanlandıran küçük bir planın var mı?',
  'İkimiz için bir piknik sepetine ne koyarsın?',
  'Birlikte geçirdiğimiz hangi sessiz anı seviyorsun?',
  'Bana sormak istediğin ama henüz sormadığın tatlı bir soru ne?',
  'Bugün birbirimize verebileceğimiz küçük söz ne olsun?',

  'Birlikte bir gelenek başlatsak ne olsun?',
  'Çocukluğundaki hangi güzel anıyı benimle paylaşmak istersin?',
  'Bugün seni güldüren en küçük şey neydi?',
  'İkimiz için bir şarkı seçsen hangisi olurdu?',
  'Birlikte hangi yemeği yapmayı deneyelim?',
  'Sana en iyi gelen ortak anımız hangisi?',
  'Bu ay birlikte gerçekleştirebileceğimiz küçük hedef ne?',
  'Hayalindeki evimizin en sevdiğin köşesi nasıl olurdu?',
  'Sana hangi konuda daha çok destek olabilirim?',
  'Birlikte bir günlüğüne nereye ışınlanmak isterdin?',
  'Bana öğretmek istediğin bir şey var mı?',
  'İlişkimizde korumak istediğin küçük alışkanlık ne?',
  'Birlikte çekildiğimiz hangi fotoğrafı seviyorsun?',
  'Bir sonraki buluşma için sürpriz bir fikir söyle.',
  'Bugün ne için şükrettin?',
  'Gelecekte birlikte hatırlamak istediğin bir an anlat.',

  'Birlikte yaşadığımız hangi anı yeniden yaşamak isterdin?',
  'Bugün sana kendini sevildiğini hissettirecek küçük şey ne?',
  'Bir sonraki buluşmamızda ilk ne yapmak istersin?',
  'Bende en çok özlediğin küçük alışkanlık hangisi?',
  'Birlikte keşfetmek istediğin yeni bir yer neresi?',
  'Zor bir gününde sana nasıl destek olmamı istersin?',
  'İkimizin birlikte başardığı ve seni gururlandıran şey ne?',
  'Birlikte geçireceğimiz sıradan, güzel bir gün nasıl görünürdü?',
  'İlk konuştuğumuz günle ilgili aklında kalan şey ne?',
  'Bu hafta beraber yapabileceğimiz uzaktan bir etkinlik ne olsun?',
  'Bana söylemek isteyip de doğru anı beklediğin tatlı bir şey var mı?',
  'İlişkimizde sana en çok güven veren şey ne?',
  'Birlikte öğrenmek ya da denemek istediğin bir şey seç.',
  'Bir sonraki görüntülü konuşmamıza hangi küçük ritüeli ekleyelim?',
]

export function dailyQuestionFor(dayKey) {
  const day = Math.floor(Date.parse(`${dayKey}T00:00:00Z`) / 86_400_000)
  const index = Number.isFinite(day) ? ((day % dailyQuestions.length) + dailyQuestions.length) % dailyQuestions.length : 0
  return dailyQuestions[index]
}

const dayFormatter = new Intl.DateTimeFormat('en', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
export function sharedDayKey(timestamp = Date.now()) {
  const parts = dayFormatter.formatToParts(new Date(timestamp))
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]))
  return `${values.year}-${values.month}-${values.day}`
}

export function formatQuestionDate(dayKey) {
  return new Date(`${dayKey}T12:00:00Z`).toLocaleDateString('tr-TR', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}
