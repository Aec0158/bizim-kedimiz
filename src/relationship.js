export const dailyQuestions = [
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

export function sharedDayKey(timestamp = Date.now()) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(timestamp))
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
