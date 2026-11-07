import { useEffect, useMemo, useState } from 'react'
import confetti from 'canvas-confetti'
import { Activity, CalendarDays, Cat, Check, ChartNoAxesColumnIncreasing, ChevronDown, Copy, Heart, MessageCircle, PawPrint, Send, Sparkles, Utensils, Sun, Settings2 } from 'lucide-react'
import { calculateNeed, careActions, careForPet, generateRoomCode, normalizeRoomCode } from './domain.js'
import { summarizeCare } from './analytics.js'

const initial = { pet: { hunger: 84, joy: 91, energy: 76, actions: {}, updatedAt: Date.now() }, messages: [], mood: {}, reunion: '', activity: null, careLog: [] }
const themes = [{ id: 'rose', color: '#d98d90', name: 'Gül kurusu' }, { id: 'sage', color: '#91a899', name: 'Adaçayı' }, { id: 'blue', color: '#8da8c5', name: 'Buz mavisi' }]
const actionIcons = { feed: Utensils, pet: Heart, play: Sparkles }
const actions = careActions.map(action => ({ ...action, icon: actionIcons[action.id] }))
const fmt = (ms) => { const m = Math.ceil(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} sa ${m % 60} dk` : `${m} dk` }
const roomPath = (room) => `rooms/${room}`
const careLogList = (value) => Array.isArray(value) ? value : Object.values(value || {})
function PetCharacter({ mood, label, onInteract }) {
  return <button type="button" className={`cat-mascot cat-mascot-${mood}`} aria-label={`${label}. Okşamak için dokun`} onClick={onInteract}>
    <svg viewBox="0 0 160 160" role="img" aria-hidden="true">
      <path className="mascot-tail" d="M38 111C17 111 15 89 27 78"/>
      <path className="mascot-body" d="M35 59 26 30c-2-7 4-10 10-5l23 19a57 57 0 0 1 42 0l23-19c6-5 12-2 10 5l-9 29c10 12 15 27 13 43-3 31-24 47-58 47s-55-16-58-47c-2-16 3-31 13-43Z"/>
      <path className="mascot-ear-left" d="m32 34 5 25 15-13Z"/><path className="mascot-ear-right" d="m128 34-5 25-15-13Z"/>
      <ellipse className="mascot-belly" cx="80" cy="117" rx="25" ry="18"/>
      <path className="mascot-whiskers" d="m52 87-20-5m20 12-22 2m78-9 20-5m-20 12 22 2"/>
      {mood === 'sleepy' ? <><path className="mascot-eye" d="M56 77q7 8 14 0m20 0q7 8 14 0"/><path className="mascot-mouth" d="M76 92q4 5 8 0"/><text className="mascot-zzz" x="115" y="48">z</text></> : mood === 'lonely' || mood === 'hungry' ? <><path className="mascot-eye" d="m55 78 8-5 8 5m20 0 8-5 8 5"/><path className="mascot-mouth" d="M74 96q6-8 12 0"/><path className="mascot-tear" d="M111 83q-7 9 0 12 7-3 0-12"/></> : <><ellipse className="mascot-eye" cx="63" cy="77" rx="5" ry="7"/><ellipse className="mascot-eye" cx="97" cy="77" rx="5" ry="7"/><circle className="mascot-eye-shine" cx="64.5" cy="74" r="1.6"/><circle className="mascot-eye-shine" cx="98.5" cy="74" r="1.6"/><path className="mascot-mouth" d="M72 91q8 12 16 0"/><path className="mascot-cheek" d="M43 91q8-6 14 0m46 0q8-6 14 0"/></>}
      <path className="mascot-paws" d="M52 137q8-6 16 0m24 0q8-6 16 0"/><path className="mascot-collar" d="M63 126q17 12 34 0"/><circle className="mascot-bell" cx="80" cy="136" r="4"/>
    </svg>
  </button>
}

function CareAnalytics({ data, person, now }) {
  const [days, setDays] = useState(7)
  const summary = useMemo(() => summarizeCare(data.careLog, now, days), [data.careLog, now, days])
  const actionMeta = [
    { id: 'feed', label: 'Besleme', icon: Utensils },
    { id: 'pet', label: 'Okşama', icon: Heart },
    { id: 'play', label: 'Oyun', icon: Sparkles },
  ]
  const names = new Set([
    person,
    ...summary.byPerson.map(item => item.name),
    ...Object.keys(data.mood || {}),
    ...(data.messages || []).map(message => message.sender),
  ].filter(Boolean))
  const otherName = [...names].find(name => name !== person) || 'Partnerin'
  const compare = [person || 'Sen', otherName].map(name => summary.byPerson.find(item => item.name === name) || { name, total: 0, feed: 0, pet: 0, play: 0 })
  const maxCount = Math.max(1, ...compare.map(item => item.total))
  const leader = summary.leaders.length > 1 ? 'Eşit ilgi gösterdiniz!' : summary.leaders[0] ? `${summary.leaders[0]} bu dönemde daha çok ilgilendi` : 'Henüz bakım kaydı yok'

  return <>
    <div className="welcome-line analytics-welcome"><div><div className="eyebrow">BİRLİKTE BÜYÜYEN HİKÂYENİZ</div><h1>Bakım analizimiz <span className="wave">✦</span></h1><p>Misket’e kim, ne zaman nasıl iyi bakmış?</p></div><ChartNoAxesColumnIncreasing className="analytics-title-icon" size={26}/></div>
    <div className="analytics-period" role="group" aria-label="Analiz dönemi"><button className={days === 7 ? 'selected' : ''} onClick={() => setDays(7)}>Son 7 gün</button><button className={days === 30 ? 'selected' : ''} onClick={() => setDays(30)}>Son 30 gün</button></div>
    <section className="analytics-hero"><div className="analytics-hero-icon"><Heart size={20} fill="currentColor"/></div><div><span className="eyebrow">{days === 7 ? 'BU HAFTANIN' : 'BU AYIN'} KÜÇÜK ÖZETİ</span><h2>{leader}</h2><p>İkiniz toplam <b>{summary.total}</b> kez Misket’le ilgilendiniz.</p></div><div className="analytics-total"><b>{summary.total}</b><span>bakım</span></div></section>
    <div className="analytics-people">{compare.map((member, index) => <section className={`analytics-person person-${index}`} key={member.name}><div className="analytics-person-heading"><span className="analytics-avatar">{member.name.slice(0, 1).toLocaleUpperCase('tr-TR')}</span><div><h2>{member.name}</h2><span>{member.total ? 'Misket’le ilgilendi' : 'Henüz bakım kaydı yok'}</span></div><b className="analytics-score">{member.total}<small> kez</small></b></div><div className="analytics-share-track"><span style={{ width: `${member.total / maxCount * 100}%` }}/></div><div className="analytics-actions">{actionMeta.map(action => { const Icon = action.icon; return <div className="analytics-action" key={action.id}><span className={`analytics-action-icon ${action.id}`}><Icon size={15}/></span><span>{action.label}</span><b>{member[action.id]}</b></div> })}</div></section>)}</div>
    <section className="analytics-breakdown"><div className="analytics-section-heading"><span className="eyebrow">SİZİN BAKIM RUTİNİNİZ</span><span>{days === 7 ? '7 günlük' : '30 günlük'} karşılaştırma</span></div>{actionMeta.map(action => { const Icon = action.icon; const total = summary.byAction[action.id]; return <div className="analytics-total-row" key={action.id}><span className={`analytics-action-icon ${action.id}`}><Icon size={16}/></span><span>{action.label}</span><div className="analytics-total-track"><span style={{ width: `${summary.total ? total / summary.total * 100 : 0}%` }}/></div><b>{total}</b></div> })}</section>
    <p className="analytics-footnote"><Sparkles size={14}/> Bakım istatistikleri bu özellik açıldıktan sonra kaydedilen hareketlerden hesaplanır.</p>
  </>
}

const firebaseReady = [
  import.meta.env.VITE_FIREBASE_API_KEY,
  import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  import.meta.env.VITE_FIREBASE_DATABASE_URL,
  import.meta.env.VITE_FIREBASE_PROJECT_ID,
  import.meta.env.VITE_FIREBASE_APP_ID,
].every(Boolean)

export default function App() {
  const params = new URLSearchParams(location.search)
  const [room, setRoom] = useState(() => normalizeRoomCode(params.get('room') || localStorage.getItem('bizim-room')))
  const [person, setPerson] = useState(localStorage.getItem('bizim-person') || '')
  const [name, setName] = useState('')
  const [theme, setTheme] = useState(localStorage.getItem('bizim-theme') || 'rose')
  const [data, setData] = useState(initial)
  const [tab, setTab] = useState('ev')
  const [draft, setDraft] = useState('')
  const [mood, setMood] = useState('')
  const [reunion, setReunion] = useState('')
  const [now, setNow] = useState(Date.now())
  const [toast, setToast] = useState('')
  const [busy, setBusy] = useState(false)
  const [onlineCount, setOnlineCount] = useState(0)
  const [moments, setMoments] = useState([])
  const palette = themes.find(t => t.id === theme)?.color || themes[0].color

  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i) }, [])
  useEffect(() => {
    if (!room || !firebaseReady) return
    let off
    let cancelled = false
    Promise.all([import('./firebase'), import('firebase/database')]).then(async ([client, database]) => {
      if (!client.auth || !client.db) return
      const cred = await client.signInAnonymously(client.auth)
      if (cancelled) return
      const userRef = database.ref(client.db, `rooms/${room}/presence/${cred.user.uid}`)
      database.onDisconnect(userRef).remove()
      await database.set(userRef, { name: person || 'Bir ziyaretçi', online: true, at: database.serverTimestamp() })
      const roomOff = database.onValue(database.ref(client.db, roomPath(room)), snap => { const value = snap.val() || {}; setData({ ...initial, ...value, pet: { ...initial.pet, ...(value.pet || {}) }, careLog: careLogList(value.careLog) }) })
      const presenceOff = database.onValue(database.ref(client.db, `rooms/${room}/presence`), snap => setOnlineCount(Object.keys(snap.val() || {}).length))
      off = () => { roomOff(); presenceOff() }
      if (cancelled) off()
    }).catch(() => setOnlineCount(0))
    return () => { cancelled = true; off?.() }
  }, [room, person])
  useEffect(() => {
    if (!room || firebaseReady) return
    const sync = () => { try { const value = JSON.parse(localStorage.getItem(`bizim-data-${room}`)) || initial; setData({ ...initial, ...value, pet: { ...initial.pet, ...(value.pet || {}) }, careLog: careLogList(value.careLog) }) } catch {} }
    sync(); window.addEventListener('storage', sync); return () => window.removeEventListener('storage', sync)
  }, [room])
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t) } }, [toast])

  const commit = async (patch) => {
    const merged = { ...data, ...patch }
    setData(merged)
    if (firebaseReady && room) {
      try {
        const [{ db }, database] = await Promise.all([import('./firebase'), import('firebase/database')])
        await database.update(database.ref(db, roomPath(room)), patch)
      } catch {
        setData(data)
        setToast('Oda eşitlenemedi. İnternet ve Firebase ayarlarını kontrol et.')
        return false
      }
    }
    else if (room) { localStorage.setItem(`bizim-data-${room}`, JSON.stringify(merged)); window.dispatchEvent(new Event('storage')) }
    return true
  }
  const appendCareEvent = async (event) => {
    if (firebaseReady && room) {
      const [{ db }, database] = await Promise.all([import('./firebase'), import('firebase/database')])
      const logRef = database.ref(db, `${roomPath(room)}/careLog`)
      const result = await database.runTransaction(logRef, current => [...careLogList(current), event].slice(-4000))
      if (!result.committed) throw new Error('Care log transaction aborted')
      setData(previous => ({ ...previous, careLog: careLogList(result.snapshot.val()) }))
      return
    }
    if (room) {
      let persisted = {}
      try { persisted = JSON.parse(localStorage.getItem(`bizim-data-${room}`)) || {} } catch {}
      const careLog = [...careLogList(persisted.careLog), event].slice(-4000)
      localStorage.setItem(`bizim-data-${room}`, JSON.stringify({ ...persisted, careLog }))
      setData(previous => ({ ...previous, careLog }))
      window.dispatchEvent(new Event('storage'))
    }
  }
  const createRoom = async (e) => {
    e.preventDefault(); if (!name.trim()) return
    setBusy(true)
    const id = generateRoomCode()
    try {
      if (firebaseReady) {
        const [client, database] = await Promise.all([import('./firebase'), import('firebase/database')])
        await client.signInAnonymously(client.auth)
        await database.set(database.ref(client.db, roomPath(id)), initial)
      } else localStorage.setItem(`bizim-data-${id}`, JSON.stringify(initial))
      localStorage.setItem('bizim-room', id); localStorage.setItem('bizim-person', name.trim()); localStorage.setItem('bizim-theme', theme)
      setPerson(name.trim()); setRoom(id); history.replaceState({}, '', `?room=${id}`)
    } catch {
      setToast('Oda oluşturulamadı. Firebase bağlantısını ve ayarlarını kontrol et.')
    } finally {
      setBusy(false)
    }
  }
  const joinRoom = (e) => { e.preventDefault(); if (!name.trim()) return; localStorage.setItem('bizim-person', name.trim()); localStorage.setItem('bizim-theme', theme); localStorage.setItem('bizim-room', room); setPerson(name.trim()); history.replaceState({}, '', `?room=${room}`) }
  const copyLink = async () => {
    const invite = `${location.origin}${location.pathname}?room=${room}`
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(invite)
      else throw new Error('Clipboard API unavailable')
      setToast('Davet bağlantısı kopyalandı!')
    } catch {
      const field = document.createElement('textarea')
      field.value = invite
      field.setAttribute('readonly', '')
      field.style.position = 'fixed'
      field.style.opacity = '0'
      document.body.appendChild(field)
      field.select()
      const copied = document.execCommand('copy')
      field.remove()
      setToast(copied ? 'Davet bağlantısı kopyalandı!' : 'Bağlantı kopyalanamadı; adres çubuğundan paylaşabilirsin.')
    }
  }
  const needValue = (prop) => {
    return calculateNeed(data.pet, prop, now)
  }
  const act = async (a) => {
    const until = data.pet.actions?.[a.id] || 0
    if (until > now) return
    const verb = { feed: 'besledi', pet: 'okşadı', play: 'oynattı' }[a.id]
    const nextPet = careForPet(data.pet, a.id, now)
    if (!nextPet) return
    const activity = { text: `${person || 'Sen'} kediyi ${verb}!`, at: now }
    if (!await commit({ pet: nextPet, activity })) return
    try { await appendCareEvent({ id: `${now}-${Math.random().toString(36).slice(2, 8)}`, actor: person || 'Sen', action: a.id, at: now }) }
    catch { setToast('Bakım yapıldı ancak analiz kaydı eşitlenemedi.'); return }
    setMoments([{ id: now, icon: a.id === 'feed' ? '⭐' : '💗', left: `${40 + Math.random() * 28}%` }, ...moments].slice(0, 4))
    setTimeout(() => setMoments(v => v.filter(x => x.id !== now)), 1500)
    setToast(activity.text)
  }
  const cuddle = async () => { if (!await commit({ activity: { text: `${person || 'Sen'} sana kocaman bir sarılma gönderdi!`, at: now } })) return; confetti({ particleCount: 80, spread: 90, origin: { y: .55 }, colors: ['#e88b9a', '#f5be9b', '#d9a0c7'] }); setToast('Sarılma gönderildi 💗') }
  const sendMessage = async (e) => { e.preventDefault(); if (!draft.trim()) return; const msg = { id: `${now}-${Math.random()}`, text: draft.trim(), sender: person || 'Sen', at: now }; const messages = [...(data.messages || []), msg].slice(-80); if (await commit({ messages })) setDraft('') }
  const saveMood = async (value) => { if (await commit({ mood: { ...(data.mood || {}), [person || 'Sen']: value } })) { setMood(value); setToast('Bugünkü ruh halin paylaşıldı') } }
  const selectedMood = mood || data.mood?.[person]
  const saveReunion = async (e) => { e.preventDefault(); if (await commit({ reunion })) setToast('Kavuşma tarihi kaydedildi') }
  const statuses = useMemo(() => {
    const values = [needValue('hunger'), needValue('joy'), needValue('energy')]
    return values
  }, [data.pet, now])
  const statusText = statuses[0] < 30 ? 'Biraz acıktı' : statuses[1] < 30 ? 'Sevgi bekliyor' : statuses[2] < 30 ? 'Oyun zamanı' : 'Çok mutlu hissediyor'
  const petMood = statuses[0] < 30 ? 'hungry' : statuses[1] < 30 ? 'lonely' : statuses[2] < 30 ? 'sleepy' : 'happy'
  const petCharacterTap = () => {
    const action = actions.find(item => item.id === 'pet')
    const wait = Math.max(0, (data.pet.actions?.pet || 0) - now)
    if (wait) { setToast(`Misket biraz dinleniyor · ${fmt(wait)}`); return }
    act(action)
  }

  if (!room || !person) return <main className="welcome-page"><div className="welcome-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="welcome-cat">🐈</div><span className="float-heart">♥</span><span className="float-star">✦</span><span className="art-caption">aynı evde değil,<br/>aynı kalpte 🧡</span></div><section className="welcome-card"><div className="brand-mark"><PawPrint size={18}/></div><span className="eyebrow">UZAKLAR YAKIN OLSUN</span><h1>Bizim Kedimiz</h1><p>Birlikte büyüttüğünüz minicik bir dünya.<br/>İsmini seç, odanı kur ve sevginizi paylaş.</p><form onSubmit={room ? joinRoom : createRoom}><label htmlFor="name">Sana nasıl seslenelim?</label><input id="name" value={name} onChange={e => setName(e.target.value)} placeholder="İsmini yaz" required maxLength={24}/><label>Renk teman</label><div className="theme-picker">{themes.map(t => <button type="button" key={t.id} aria-label={t.name} title={t.name} className={theme === t.id ? 'theme-dot selected' : 'theme-dot'} style={{ '--dot': t.color }} onClick={() => { setTheme(t.id); localStorage.setItem('bizim-theme', t.id) }}/>)}</div>{room ? <button className="primary-button full" disabled={busy}>{busy ? 'Bağlanıyor…' : `Odaya katıl · ${room}`}<Heart size={17}/></button> : <button className="primary-button full" disabled={busy}>{busy ? 'Odan hazırlanıyor…' : 'Ortak oda oluştur'}<Heart size={17}/></button>}</form>{room && <button className="text-button" onClick={() => { setRoom(''); history.replaceState({}, '', location.pathname) }}>Yeni oda oluştur</button>}<div className="welcome-foot"><span className="online-dot"/> Ücretsiz ve sadece size özel <span>·</span> {firebaseReady ? 'Canlı senkronizasyon hazır' : 'Demo modu'}</div></section></main>

  return <div className="app-shell" style={{ '--accent': palette }}><header className="topbar"><a className="brand" href="#ev"><span className="brand-icon"><PawPrint size={18}/></span><span>bizim<span className="brand-highlight">kedimiz</span></span></a><div className="room-pill"><span className={firebaseReady && onlineCount > 1 ? 'online-dot' : 'offline-dot'}/> <span>{firebaseReady ? (onlineCount > 1 ? 'İkiniz de buradasınız' : 'Partnerin bekleniyor') : 'Demo oda'}</span><span className="pill-sep">·</span><span className="room-code">{room}</span><button aria-label="Davet bağlantısını kopyala" onClick={copyLink}><Copy size={14}/></button></div><button className="profile-chip"><span className="avatar" style={{ background: palette }}>{person.slice(0,1).toUpperCase()}</span><span>{person}</span><ChevronDown size={14}/></button></header>
    <div className="layout"><aside className="sidebar"><div className="side-label">BİZİM ALANIMIZ</div><button onClick={() => setTab('ev')} className={tab === 'ev' ? 'nav-item active' : 'nav-item'}><Cat size={18}/>Kedimiz</button><button onClick={() => setTab('notlar')} className={tab === 'notlar' ? 'nav-item active' : 'nav-item'}><MessageCircle size={18}/>Notlarımız<span className="nav-count">{data.messages?.length || 0}</span></button><button onClick={() => setTab('analiz')} className={tab === 'analiz' ? 'nav-item active' : 'nav-item'}><ChartNoAxesColumnIncreasing size={18}/>Analiz</button><button onClick={() => setTab('biz')} className={tab === 'biz' ? 'nav-item active' : 'nav-item'}><Heart size={18}/>Bizim hikâyemiz</button><div className="sidebar-bottom"><div className="mini-note"><div className="note-spark">✦</div><p>“Mesafeler sadece ne kadar çok özlediğimizi gösterir.”</p><span>— sizin küçük evreniniz</span></div><div className="mode-note"><span className="mode-icon"><Settings2 size={15}/></span><span>{firebaseReady ? 'Firebase ile bağlı' : 'Yerel demo modu'}</span><span className="mode-status"/></div></div></aside>
    <main className="main-content">{tab === 'ev' ? <><div className="welcome-line"><div><div className="eyebrow">{new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }).toLocaleUpperCase('tr-TR')}</div><h1>Merhaba, {person} <span className="wave">✦</span></h1><p>Birlikte küçük bir mutluluk kontrolü yapalım mı?</p></div><button className="hug-button" onClick={cuddle}><Heart size={17} fill="currentColor"/> Sarıl gönder</button></div><div className="content-grid"><section className="pet-card"><div className="pet-card-top"><div><span className="pet-kicker"><span className="sparkle-dot">✦</span> ORTAK MİNİĞİNİZ</span><h2>Misket</h2><p className="pet-status"><span className="status-dot"/>{statusText}</p></div><button className="more-button"><span>•••</span></button></div><div className="cat-scene game-room"><div className="scene-window"><span/><span/><span/><span/></div><div className="scene-sun"/><div className="plant plant-left">♧</div><div className="plant plant-right">♧</div><div className="cat-shadow"/><PetCharacter mood={petMood} label={statusText} onInteract={petCharacterTap}/><div className="pet-speech">{petMood === "happy" ? "Miyav! Burada olman çok güzel." : petMood === "hungry" ? "Karnım gurulduyor…" : petMood === "sleepy" ? "Biraz oyun, sonra uyku!" : "Seni özledim, biraz okşar mısın?"}</div><div className="scene-rug"/><div className="scene-toy">✿</div>{moments.map(m => <span className="love-float" key={m.id} style={{ left: m.left }}>{m.icon}</span>)}<div className="scene-floor"/></div><div className="pet-bottom"><span><Sparkles size={15}/> Bugün de birlikte büyüyor</span><span>♡ <b>{needValue('joy')}</b></span></div></section><section className="care-card"><div className="section-heading"><div><span className="eyebrow">MİNİK BAKIM RUTİNİ</span><h2>Ona iyi bakalım</h2></div><span className="care-day"><Sun size={14}/> Bugün</span></div><div className="needs-list">{actions.map(a => { const Icon = a.icon; const value = needValue(a.prop); const wait = Math.max(0, (data.pet.actions?.[a.id] || 0) - now); return <div className="need-row" key={a.id}><div className={`need-icon ${a.id}`}><Icon size={18}/></div><div className="need-info"><div className="need-title"><b>{a.id === 'feed' ? 'Yemek' : a.id === 'pet' ? 'Mutluluk' : 'Enerji'}</b><span>{value}%</span></div><div className="progress-track"><div className={`progress-fill ${a.id}`} style={{ width: `${value}%` }}/></div><span className="need-detail">{a.detail}</span></div><button className="care-action" disabled={wait > 0} onClick={() => act(a)}>{wait ? fmt(wait) : a.label}</button></div> })}</div><div className="care-tip"><span>✦</span><p>İkiniz de bakım yaptıkça Misket daha mutlu oluyor.</p></div></section><section className="reunion-card"><div className="reunion-icon"><CalendarDays size={20}/></div><div className="reunion-copy"><span className="eyebrow">BİR SONRAKİ KAVUŞMA</span>{data.reunion ? <><h3>{new Date(data.reunion).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</h3><p>{Math.max(0, Math.ceil((new Date(data.reunion).getTime() - now) / 86400000))} gün kaldı. Her gün biraz daha yakın.</p></> : <><h3>O güzel günü belirleyin</h3><p>Birlikte olacak tarihe geri sayım başlatın.</p></>}</div><form className="date-form" onSubmit={saveReunion}><input aria-label="Kavuşma tarihi" type="date" value={reunion || data.reunion || ''} onChange={e => setReunion(e.target.value)}/><button aria-label="Tarihi kaydet"><Check size={16}/></button></form></section><section className="mood-card"><div className="mood-heading"><span className="eyebrow">KÜÇÜK BİR YOKLAMA</span><h3>Bugün nasıl hissediyorsun?</h3><p>Birbirinizin gününe minicik bir pencere açın.</p></div><div className="moods">{[['Mutlu','☀️'],['Yorgun','😮‍💨'],['Özlem dolu','💌'],['Huzurlu','☁️']].map(([x,em]) => <button className={selectedMood === x ? 'mood-option chosen' : 'mood-option'} key={x} onClick={() => saveMood(x)}><span>{em}</span>{x}</button>)}</div>{Object.entries(data.mood || {}).filter(([k]) => k !== person).map(([k,v]) => <div className="partner-mood" key={k}><span className="online-dot"/>{k} bugün <b>{v.toLocaleLowerCase()}</b> hissediyor</div>)}</section><section className="activity-card"><span className="activity-icon"><Activity size={17}/></span><div><span className="eyebrow">SON HAREKET</span><p>{data.activity?.text || 'İlk anınızı birlikte yaratın. Misket sizi bekliyor!'}</p></div>{data.activity && <span className="activity-time">az önce</span>}</section></div></> : tab === 'notlar' ? <><div className="welcome-line"><div><div className="eyebrow">SİZE ÖZEL KÜÇÜK KÖŞE</div><h1>Notlarımız <span className="wave">♡</span></h1><p>Aranızdaki mesafeye rağmen hep yakın.</p></div><div className="notes-badge"><MessageCircle size={16}/>{data.messages?.length || 0} not</div></div><section className="chat-card"><div className="chat-head"><div className="chat-avatar"><Heart size={18}/></div><div><b>Bizim küçük sohbetimiz</b><span>Sadece ikiniz görebilirsiniz</span></div><span className="online-dot"/></div><div className="messages">{data.messages?.length ? data.messages.map(m => <div key={m.id} className={m.sender === person ? 'message-row mine' : 'message-row'}><span className="message-avatar" style={{ background: m.sender === person ? palette : '#d8b5a3' }}>{m.sender.slice(0,1)}</span><div className="bubble-wrap"><span className="sender-name">{m.sender}</span><div className="bubble">{m.text}</div><span className="message-time">{new Date(m.at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</span></div></div>) : <div className="empty-chat"><div>💌</div><h3>İlk küçük notu bırak</h3><p>Belki gününü güzelleştirecek bir cümle, belki sadece “aklımdasın”.</p></div>}</div><form className="message-form" onSubmit={sendMessage}><input value={draft} onChange={e => setDraft(e.target.value)} maxLength={300} placeholder="Ona küçük bir not bırak…"/><button disabled={!draft.trim()}><Send size={17}/> Gönder</button></form></section></> : tab === 'analiz' ? <CareAnalytics data={data} person={person} now={now}/> : <><div className="welcome-line"><div><div className="eyebrow">İKİ KALP, BİR HİKÂYE</div><h1>Bizim hikâyemiz <span className="wave">✦</span></h1><p>Mesafe araya girebilir, bağınızı silemez.</p></div></div><section className="story-card"><div className="story-illustration">💌</div><span className="eyebrow">SİZİN KÜÇÜK EVRENİNİZ</span><h2>Her gün biraz daha yakın.</h2><p>Birbirinize bıraktığınız notlar, Misket'e gösterdiğiniz sevgi ve beklediğiniz o güzel gün… Hepsi sizin hikâyenizin bir parçası.</p><div className="story-stats"><div><b>{data.messages?.length || 0}</b><span>küçük not</span></div><div><b>{needValue('joy')}%</b><span>Misket'in mutluluğu</span></div><div><b>{room}</b><span>ortak odanız</span></div></div><button className="primary-button" onClick={() => setTab('ev')}>Kedimize dön <Cat size={17}/></button></section></>}
      <footer className="app-footer"><span>biraz sevgi, biraz pati izi <Heart size={12} fill="currentColor"/></span><span>© 2026 bizim kedimiz</span></footer>
    </main></div>{toast && <div className="toast"><span className="toast-heart">♥</span>{toast}</div>}</div>
}
