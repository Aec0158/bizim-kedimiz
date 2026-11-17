export function growthStage(count = 0) {
  return count < 10 ? { id: 'kitten', title: 'Yavru', scale: .78 } : count < 30 ? { id: 'young', title: 'Genç kedi', scale: .9 } : { id: 'adult', title: 'Yetişkin', scale: 1.05 }
}
export function badgesFor(events = []) {
 const list = (Array.isArray(events) ? events : Object.values(events || {})).filter(e => e && typeof e === 'object')
 return [
  { id: 'first', title: 'İlk pati', icon: '🐾', earned: list.length >= 1, detail: 'İlk bakımınızı yapın' },
  { id: 'together', title: 'İki kalp', icon: '💞', earned: new Set(list.map(e => e.actorUid || e.actor)).size >= 2, detail: 'İkiniz de bakım yapın' },
  { id: 'routine', title: 'Dört dörtlük', icon: '🌟', earned: new Set(list.map(e => e.action)).size >= 4, detail: 'Dört bakım türünü deneyin' },
  { id: 'grown', title: 'Birlikte büyüdük', icon: '🏅', earned: list.length >= 30, detail: '30 bakıma ulaşın' },
 ]
}
export const accessories = [['none', 'Sade', 0], ['bow', '🎀 Fiyonk', 5], ['crown', '👑 Taç', 20]]
export const roomStyles = [['warm', 'Doğal Ahşap', 0], ['garden', 'Adaçayı & Keten', 10], ['night', 'Gece Mavisi', 20]]

export const toys = [['yarn', '🧶 Yumak', 0], ['ball', '⚽ Top', 5], ['mouse', '🐭 Fare', 15]]

export const coats = [['peach','Turuncu tekir',1,'#efa04b'],['silver','Beyaz',2,'#ece9df'],['cocoa','Kiremit',3,'#a84529'],['kara','Kara',3,'#23252b'],['sari','Sarı',2,'#ffc14d']]
