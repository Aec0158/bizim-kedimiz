import { useEffect, useMemo, useRef, useState } from 'react'
import confetti from 'canvas-confetti'
import { Activity, CalendarDays, Cat, Check, CheckCircle2, ChartNoAxesColumnIncreasing, ChevronDown, Copy, Heart, LockKeyhole, LogIn, LogOut, MessageCircle, PawPrint, Pencil, Plus, Send, Sparkles, Utensils, Sun, Settings2 } from 'lucide-react'
import { calculateNeed, careActions, careForPet, generateRoomCode, normalizeRoomCode } from './domain.js'
import { summarizeCare } from './analytics.js'
import { dailyQuestionFor, formatQuestionDate, sharedDayKey } from './relationship.js'

const initial = { pet: { hunger: 84, joy: 91, energy: 76, actions: {}, updatedAt: Date.now() }, messages: [], mood: {}, reunion: '', activity: null, careLog: [], dailyAnswers: {}, bucketList: [] }
const themes = [{ id: 'rose', color: '#d98d90', name: 'Gül kurusu' }, { id: 'sage', color: '#91a899', name: 'Adaçayı' }, { id: 'blue', color: '#8da8c5', name: 'Buz mavisi' }]
const actionIcons = { feed: Utensils, pet: Heart, play: Sparkles }
const actions = careActions.map(action => ({ ...action, icon: actionIcons[action.id] }))
const fmt = (ms) => { const m = Math.ceil(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} sa ${m % 60} dk` : `${m} dk` }
const roomPath = (room) => `rooms/${room}`
const careLogList = (value) => Array.isArray(value) ? value : Object.values(value || {})
const messageList = (value) => (Array.isArray(value) ? value : Object.values(value || {})).filter(Boolean)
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

function CoupleSpace({ data, person, userId, now, petName, onSubmitAnswer, onAddBucketItem, onToggleBucket }) {
  const [answerDraft, setAnswerDraft] = useState('')
  const [bucketDraft, setBucketDraft] = useState('')
  const dayKey = sharedDayKey(now)
  const question = dailyQuestionFor(dayKey)
  const answers = data.dailyAnswers?.[dayKey] || {}
  const myAnswerEntry = answers[userId] || answers[person]
  const myAnswer = typeof myAnswerEntry === 'string' ? myAnswerEntry : myAnswerEntry?.answer
  const partnerAnswer = Object.entries(answers).find(([key, answer]) => key !== userId && key !== person && answer)
  const partnerAnswerText = typeof partnerAnswer?.[1] === 'string' ? partnerAnswer[1] : partnerAnswer?.[1]?.answer
  const partnerAnswerName = typeof partnerAnswer?.[1] === 'object' ? partnerAnswer[1]?.name : partnerAnswer?.[0]
  const unlocked = Boolean(myAnswer && partnerAnswer)
  const bucketList = careLogList(data.bucketList)
  const openItems = bucketList.filter(item => !item.done)
  const doneItems = bucketList.filter(item => item.done)

  useEffect(() => { setAnswerDraft(myAnswer || '') }, [dayKey, person, myAnswer])

  const submitAnswer = async (event) => {
    event.preventDefault()
    const answer = answerDraft.trim()
    if (!answer || myAnswer) return
    await onSubmitAnswer(dayKey, answer)
  }
  const addBucketItem = async (event) => {
    event.preventDefault()
    const text = bucketDraft.trim()
    if (!text) return
    const saved = await onAddBucketItem({ id: `${now}-${Math.random().toString(36).slice(2, 8)}`, text, addedBy: person || 'Sen', createdAt: now, done: false })
    if (saved) setBucketDraft('')
  }

  return <>
    <div className="welcome-line together-welcome"><div><div className="eyebrow">İKİ KALP, BİR HİKÂYE</div><h1>İkiniz için <span className="wave">✦</span></h1><p>Uzakken de birlikte biriktirdiğiniz güzel şeyler.</p></div><span className="together-heart"><Heart size={19} fill="currentColor"/></span></div>
    <div className="couple-space-grid">
      <section className="daily-question-card">
        <div className="feature-card-head"><span className="feature-icon question-icon"><CalendarDays size={18}/></span><div><span className="eyebrow">GÜNÜN SORUSU</span><span className="feature-date">{formatQuestionDate(dayKey)}</span></div></div>
        <h2>{question}</h2>
        <p className="feature-description"><LockKeyhole size={14}/> Cevaplarınız ikiniz de yazana kadar birbirinize gösterilmez.</p>
        {!myAnswer ? <form className="daily-answer-form" onSubmit={submitAnswer}><textarea value={answerDraft} onChange={event => setAnswerDraft(event.target.value)} maxLength={500} placeholder="Aklından geçenleri yaz…" aria-label="Günün sorusuna cevabın"/><div className="feature-form-foot"><span>{answerDraft.length}/500</span><button className="primary-button" disabled={!answerDraft.trim()}>Cevabımı kilitle <LockKeyhole size={14}/></button></div></form> : <div className="my-answer-card"><span className="answer-label"><CheckCircle2 size={14}/> Cevabın hazır</span><p>{myAnswer}</p>{!partnerAnswer && <span className="answer-waiting">Partnerin de yanıtlayınca cevaplar açılacak ♡</span>}</div>}
        {unlocked && <div className="revealed-answers"><div><span>{person}</span><p>{myAnswer}</p></div><div><span>{partnerAnswerName}</span><p>{partnerAnswerText}</p></div></div>}
      </section>
      <section className="bucket-card">
        <div className="feature-card-head"><span className="feature-icon bucket-icon"><Sparkles size={18}/></span><div><span className="eyebrow">BİR GÜN BİRLİKTE</span><span className="feature-date">Küçük hayaller listeniz</span></div><span className="bucket-count">{doneItems.length}/{bucketList.length}</span></div>
        <form className="bucket-form" onSubmit={addBucketItem}><input value={bucketDraft} onChange={event => setBucketDraft(event.target.value)} maxLength={100} placeholder="Birlikte ne yapmak istersiniz?" aria-label="Birlikte yapılacak yeni etkinlik"/><button aria-label="Listeye ekle" disabled={!bucketDraft.trim()}><Plus size={18}/></button></form>
        <div className="bucket-suggestions"><span>Fikir:</span><button type="button" onClick={() => setBucketDraft('Birlikte gün batımını izlemek')}>Gün batımı</button><button type="button" onClick={() => setBucketDraft('Uzaktan film gecesi yapmak')}>Film gecesi</button></div>
        <div className="bucket-items">{openItems.length ? openItems.map(item => <div className="bucket-item" key={item.id}><button type="button" className="bucket-check" aria-label={`${item.text} tamamlandı olarak işaretle`} onClick={() => onToggleBucket(item.id)}><span/></button><div><b>{item.text}</b><span>{item.addedBy} ekledi</span></div></div>) : <div className="bucket-empty"><span>✦</span><p>İlk ortak hayalinizi listenize ekleyin.</p></div>}{doneItems.length > 0 && <div className="bucket-done">{doneItems.slice(-3).map(item => <div className="bucket-item completed" key={item.id}><button type="button" className="bucket-check checked" aria-label={`${item.text} tamamlandı`} onClick={() => onToggleBucket(item.id)}><Check size={13}/></button><div><b>{item.text}</b><span>Birlikte yaptınız ♡</span></div></div>)}</div>}</div>
      </section>
    </div>
    <section className="story-card compact-story"><div className="story-illustration">💌</div><span className="eyebrow">SİZİN KÜÇÜK EVRENİNİZ</span><h2>Her gün biraz daha yakın.</h2><p>Birbirinize bıraktığınız notlar, kedinize gösterdiğiniz sevgi ve beklediğiniz o güzel gün… Hepsi sizin hikâyenizin bir parçası.</p><div className="story-stats"><div><b>{data.messages?.length || 0}</b><span>küçük not</span></div><div><b>{Math.round(data.pet?.joy ?? 0)}%</b><span>Kedinizin mutluluğu</span></div><div><b>{bucketList.length}</b><span>ortak hayal</span></div></div></section>
  </>
}

function CareAnalytics({ data, person, userId, now }) {
  const [days, setDays] = useState(7)
  const petName = data.pet?.name || 'Misket'
  const summary = useMemo(() => summarizeCare(data.careLog, now, days), [data.careLog, now, days])
  const actionMeta = [
    { id: 'feed', label: 'Besleme', icon: Utensils },
    { id: 'pet', label: 'Okşama', icon: Heart },
    { id: 'play', label: 'Oyun', icon: Sparkles },
  ]
  const members = Object.entries(data.profiles || {})
  const me = members.find(([uid]) => uid === userId)
  const partner = members.find(([uid]) => uid !== userId)
  const ownName = me?.[1]?.name || person || 'Sen'
  const partnerName = partner?.[1]?.name || 'Partnerin'
  const compare = [
    summary.byPerson.find(item => item.id === userId || item.name === ownName) || { name: ownName, total: 0, feed: 0, pet: 0, play: 0 },
    summary.byPerson.find(item => item.id === partner?.[0] || item.name === partnerName) || { name: partnerName, total: 0, feed: 0, pet: 0, play: 0 },
  ]
  const maxCount = Math.max(1, ...compare.map(item => item.total))
  const leader = summary.leaders.length > 1 ? 'Eşit ilgi gösterdiniz!' : summary.leaders[0] ? `${summary.leaders[0]} bu dönemde daha çok ilgilendi` : 'Henüz bakım kaydı yok'

  return <>
    <div className="welcome-line analytics-welcome"><div><div className="eyebrow">BİRLİKTE BÜYÜYEN HİKÂYENİZ</div><h1>Bakım analizimiz <span className="wave">✦</span></h1><p>Kedimize kim, ne zaman nasıl bakım verdi?</p></div><ChartNoAxesColumnIncreasing className="analytics-title-icon" size={26}/></div>
    <div className="analytics-period" role="group" aria-label="Analiz dönemi"><button className={days === 7 ? 'selected' : ''} onClick={() => setDays(7)}>Son 7 gün</button><button className={days === 30 ? 'selected' : ''} onClick={() => setDays(30)}>Son 30 gün</button></div>
    <section className="analytics-hero"><div className="analytics-hero-icon"><Heart size={20} fill="currentColor"/></div><div><span className="eyebrow">{days === 7 ? 'BU HAFTANIN' : 'BU AYIN'} KÜÇÜK ÖZETİ</span><h2>{leader}</h2><p>İkiniz toplam <b>{summary.total}</b> kez bakım yaptınız.</p></div><div className="analytics-total"><b>{summary.total}</b><span>bakım</span></div></section>
    <div className="analytics-people">{compare.map((member, index) => <section className={`analytics-person person-${index}`} key={member.name}><div className="analytics-person-heading"><span className="analytics-avatar">{member.name.slice(0, 1).toLocaleUpperCase('tr-TR')}</span><div><h2>{member.name}</h2><span>{member.total ? 'Bakım yaptı' : 'Henüz bakım kaydı yok'}</span></div><b className="analytics-score">{member.total}<small> kez</small></b></div><div className="analytics-share-track"><span style={{ width: `${member.total / maxCount * 100}%` }}/></div><div className="analytics-actions">{actionMeta.map(action => { const Icon = action.icon; return <div className="analytics-action" key={action.id}><span className={`analytics-action-icon ${action.id}`}><Icon size={15}/></span><span>{action.label}</span><b>{member[action.id]}</b></div> })}</div></section>)}</div>
    <section className="analytics-breakdown"><div className="analytics-section-heading"><span className="eyebrow">SİZİN BAKIM RUTİNİNİZ</span><span>{days === 7 ? '7 günlük' : '30 günlük'} karşılaştırma</span></div>{actionMeta.map(action => { const Icon = action.icon; const total = summary.byAction[action.id]; return <div className="analytics-total-row" key={action.id}><span className={`analytics-action-icon ${action.id}`}><Icon size={16}/></span><span>{action.label}</span><div className="analytics-total-track"><span style={{ width: `${summary.total ? total / summary.total * 100 : 0}%` }}/></div><b>{total}</b></div> })}</section>
    <p className="analytics-footnote"><Sparkles size={14}/> Bakım istatistikleri bu özellik açıldıktan sonra kaydedilen hareketlerden hesaplanır.</p>
  </>
}

function AuthGate({ mode, setMode, email, setEmail, password, setPassword, busy, error, notice, onSubmit, onGoogleSignIn, onForgotPassword }) {
  return <main className="welcome-page auth-page"><div className="welcome-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="welcome-cat">🐈</div><span className="float-heart">♥</span><span className="float-star">✦</span><span className="art-caption">aynı evde değil,<br/>aynı kalpte 🧡</span></div><section className="welcome-card auth-card"><div className="brand-mark"><PawPrint size={18}/></div><span className="eyebrow">UZAKLAR YAKIN OLSUN</span><h1>Bizim Kedimiz</h1><p>Ortak dünyanıza hesabınla giriş yap.</p><div className="auth-tabs" role="tablist" aria-label="Hesap işlemi"><button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'selected' : ''} onClick={() => setMode('login')}>Giriş yap</button><button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'selected' : ''} onClick={() => setMode('register')}>Hesap oluştur</button></div><form onSubmit={onSubmit} className="auth-form"><label htmlFor="account-email">E-posta adresin</label><input id="account-email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="ornek@eposta.com" required/><label htmlFor="account-password">Şifren</label><input id="account-password" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)} placeholder="En az 6 karakter" minLength={6} required/>{error && <div className="auth-error" role="alert">{error}</div>}{notice && <div className="auth-notice" role="status">{notice}</div>}<button className="primary-button full" disabled={busy}>{busy ? 'Bekle…' : mode === 'register' ? 'Ücretsiz hesap oluştur' : 'Giriş yap'}<LogIn size={16}/></button></form><div className="auth-divider"><span>veya</span></div><button type="button" className="google-button" disabled={busy} onClick={onGoogleSignIn}><span className="google-mark" aria-hidden="true">G</span>Google ile devam et</button>{mode === 'login' && <button type="button" className="text-button auth-reset" onClick={onForgotPassword}>Şifremi unuttum</button>}<div className="welcome-foot"><span className="online-dot"/> Ücretsiz hesap · Güvenli Google girişi</div></section></main>
}

const firebaseReady = [
  import.meta.env.VITE_FIREBASE_API_KEY,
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
  const [authUser, setAuthUser] = useState(null)
  const lastAuthUid = useRef(null)
  const authInitialized = useRef(false)
  const [authReady, setAuthReady] = useState(!firebaseReady)
  const [authMode, setAuthMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [authNotice, setAuthNotice] = useState('')
  const [onlineCount, setOnlineCount] = useState(0)
  const [moments, setMoments] = useState([])
  const [editingPetName, setEditingPetName] = useState(false)
  const [petNameDraft, setPetNameDraft] = useState('')
  const palette = themes.find(t => t.id === theme)?.color || themes[0].color
  const petName = data.pet?.name?.trim() || 'Misket'

  const claimRoomMembership = async (database, db, roomId, user, displayName) => {
    const ownerRef = database.ref(db, `${roomPath(roomId)}/members/ownerUid`)
    const partnerRef = database.ref(db, `${roomPath(roomId)}/members/partnerUid`)
    let owner = (await database.get(ownerRef)).val()
    if (!owner) {
      const claim = await database.runTransaction(ownerRef, current => current == null ? user.uid : undefined)
      owner = claim.snapshot.val() || (await database.get(ownerRef)).val()
    }
    if (owner !== user.uid) {
      let partner = (await database.get(partnerRef)).val()
      if (!partner) {
        const claim = await database.runTransaction(partnerRef, current => current == null ? user.uid : undefined)
        partner = claim.snapshot.val() || (await database.get(partnerRef)).val()
      }
      if (partner !== user.uid) throw new Error('ROOM_FULL')
    }
    await database.set(database.ref(db, `${roomPath(roomId)}/profiles/${user.uid}`), { name: (displayName || user.displayName || user.email || 'Bir ziyaretçi').trim().slice(0, 24) })
  }

  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i) }, [])
  useEffect(() => {
    if (!firebaseReady) return
    let unsubscribe
    import('./firebase').then(client => {
      unsubscribe = client.onAuthStateChanged(client.auth, async user => {
        if (user?.isAnonymous) {
          await client.signOut(client.auth)
          setAuthUser(null)
        } else {
          if (user && lastAuthUid.current && lastAuthUid.current !== user.uid) {
            localStorage.removeItem('bizim-room')
            localStorage.removeItem('bizim-person')
            setRoom('')
            setPerson('')
            setData(initial)
            history.replaceState({}, '', location.pathname)
          }
          setAuthUser(user)
          if (!user) {
            localStorage.removeItem('bizim-room')
            localStorage.removeItem('bizim-person')
            setRoom(authInitialized.current ? '' : normalizeRoomCode(params.get('room')))
            setPerson('')
            setData(initial)
            if (authInitialized.current || !params.get('room')) history.replaceState({}, '', location.pathname)
          }
        }
        lastAuthUid.current = user?.uid || null
        authInitialized.current = true
        setAuthReady(true)
      })
      client.getRedirectResult(client.auth).then(result => {
        if (result?.user) setAuthUser(result.user)
        if (sessionStorage.getItem('bizim-google-redirect')) {
          sessionStorage.removeItem('bizim-google-redirect')
          if (!result?.user && !client.auth.currentUser) setAuthError('Google hesabı seçildi ancak oturum tamamlanmadı. Tekrar deneyin veya açılır pencere engelini kontrol edin.')
        }
      }).catch(error => {
        sessionStorage.removeItem('bizim-google-redirect')
        const messages = {
          'auth/account-exists-with-different-credential': 'Bu e-posta başka bir giriş yöntemiyle kayıtlı. E-posta ve şifreyle giriş yapın.',
          'auth/unauthorized-domain': 'Bu alan adı Google girişi için Firebase’de yetkili değil.',
          'auth/operation-not-allowed': 'Google girişi henüz Firebase projesinde etkinleştirilmemiş.',
          'auth/network-request-failed': 'Bağlantı kurulamadı. İnternetinizi kontrol edip yeniden deneyin.',
        }
        setAuthError(messages[error.code] || 'Google ile giriş tamamlanamadı. Yeniden deneyin.')
      })
    }).catch(() => { setAuthReady(true); setAuthError('Hesap bağlantısı kurulamadı. Firebase ayarlarını kontrol edin.') })
    return () => unsubscribe?.()
  }, [])
  useEffect(() => {
    if (!room || !firebaseReady || !authUser) return
    let off
    let cancelled = false
    Promise.all([import('./firebase'), import('firebase/database')]).then(async ([client, database]) => {
      if (!client.auth || !client.db) return
      if (cancelled) return
      await claimRoomMembership(database, client.db, room, authUser, person)
      if (cancelled) return
      const userRef = database.ref(client.db, `rooms/${room}/presence/${authUser.uid}`)
      database.onDisconnect(userRef).remove()
      await database.set(userRef, { name: person || authUser.email || 'Bir ziyaretçi', online: true, at: database.serverTimestamp() })
      const roomOff = database.onValue(database.ref(client.db, roomPath(room)), snap => { const value = snap.val() || {}; setData({ ...initial, ...value, messages: messageList(value.messages), pet: { ...initial.pet, ...(value.pet || {}) }, careLog: careLogList(value.careLog) }) })
      const presenceOff = database.onValue(database.ref(client.db, `rooms/${room}/presence`), snap => setOnlineCount(Object.keys(snap.val() || {}).length))
      off = () => { roomOff(); presenceOff() }
      if (cancelled) off()
    }).catch(error => {
      setOnlineCount(0)
      if (String(error?.code || '').includes('PERMISSION_DENIED')) {
        localStorage.removeItem('bizim-room')
        localStorage.removeItem('bizim-person')
        setRoom('')
        setPerson('')
        history.replaceState({}, '', location.pathname)
        setToast('Bu oda için üyeliğin yok. Davet koduyla yeniden katılabilirsin.')
      } else setToast('Oda bağlantısı kurulamadı. İnternetini kontrol edip yenile.')
    })
    return () => { cancelled = true; off?.() }
  }, [room, person, authUser?.uid])
  useEffect(() => {
    if (!room || firebaseReady) return
    const sync = () => { try { const value = JSON.parse(localStorage.getItem(`bizim-data-${room}`)) || initial; setData({ ...initial, ...value, messages: messageList(value.messages), pet: { ...initial.pet, ...(value.pet || {}) }, careLog: careLogList(value.careLog) }) } catch {} }
    sync(); window.addEventListener('storage', sync); return () => window.removeEventListener('storage', sync)
  }, [room])
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t) } }, [toast])

  const commit = async (patch) => {
    const merged = { ...data, ...patch }
    setData(merged)
    if (firebaseReady && room) {
      try {
        const [{ db }, database] = await Promise.all([import('./firebase'), import('firebase/database')])
        const roomRef = database.ref(db, roomPath(room))
        const changes = Object.fromEntries(Object.entries(patch).map(([key, value]) => [`${key}`, value]))
        await database.update(roomRef, changes)
      } catch {
        setData(data)
        setToast('Oda eşitlenemedi. İnternet ve Firebase ayarlarını kontrol et.')
        return false
      }
    }
    else if (room) { localStorage.setItem(`bizim-data-${room}`, JSON.stringify(merged)); window.dispatchEvent(new Event('storage')) }
    return true
  }
  const saveDailyAnswer = async (dayKey, answer) => {
    try {
      if (firebaseReady && room) {
        const [{ db }, database] = await Promise.all([import('./firebase'), import('firebase/database')])
        const answerRef = database.ref(db, `${roomPath(room)}/dailyAnswers/${dayKey}`)
        const result = await database.runTransaction(database.ref(db, `${roomPath(room)}/dailyAnswers/${dayKey}/${authUser.uid}`), current => current || { name: person, answer })
        if (!result.committed) throw new Error('Answer transaction aborted')
        setData(previous => ({ ...previous, dailyAnswers: { ...(previous.dailyAnswers || {}), [dayKey]: { ...(previous.dailyAnswers?.[dayKey] || {}), [authUser.uid]: result.snapshot.val() } } }))
      } else if (room) {
        let persisted = {}
        try { persisted = JSON.parse(localStorage.getItem(`bizim-data-${room}`)) || {} } catch {}
        const dailyAnswers = { ...(persisted.dailyAnswers || {}), [dayKey]: { ...(persisted.dailyAnswers?.[dayKey] || {}), [person]: answer } }
        localStorage.setItem(`bizim-data-${room}`, JSON.stringify({ ...persisted, dailyAnswers }))
        setData(previous => ({ ...previous, dailyAnswers }))
        window.dispatchEvent(new Event('storage'))
      }
      setToast('Cevabın güvenle kaydedildi. Partnerin de yanıtlayınca açılacak ♡')
      return true
    } catch {
      setToast('Cevabın kaydedilemedi. Bağlantını kontrol edip yeniden dene.')
      return false
    }
  }
  const mutateBucketList = async (update) => {
    try {
      if (firebaseReady && room) {
        const [{ db }, database] = await Promise.all([import('./firebase'), import('firebase/database')])
        const listRef = database.ref(db, `${roomPath(room)}/bucketList`)
        const result = await database.runTransaction(listRef, current => update(careLogList(current)))
        if (!result.committed) throw new Error('Bucket list transaction aborted')
        setData(previous => ({ ...previous, bucketList: careLogList(result.snapshot.val()) }))
      } else if (room) {
        let persisted = {}
        try { persisted = JSON.parse(localStorage.getItem(`bizim-data-${room}`)) || {} } catch {}
        const bucketList = update(careLogList(persisted.bucketList))
        localStorage.setItem(`bizim-data-${room}`, JSON.stringify({ ...persisted, bucketList }))
        setData(previous => ({ ...previous, bucketList }))
        window.dispatchEvent(new Event('storage'))
      }
      return true
    } catch {
      setToast('Ortak listeniz eşitlenemedi. Bağlantınızı kontrol edin.')
      return false
    }
  }
  const appendCareEvent = async (event) => {
    if (firebaseReady && room) {
      const [{ db }, database] = await Promise.all([import('./firebase'), import('firebase/database')])
      const logRef = database.push(database.ref(db, `${roomPath(room)}/careLog`))
      await database.set(logRef, event)
      setData(previous => ({ ...previous, careLog: [...careLogList(previous.careLog), event] }))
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
        await database.set(database.ref(client.db, roomPath(id)), { ...initial, members: { ownerUid: client.auth.currentUser.uid }, profiles: { [client.auth.currentUser.uid]: { name: name.trim() } } })
      } else localStorage.setItem(`bizim-data-${id}`, JSON.stringify(initial))
      localStorage.setItem('bizim-room', id); localStorage.setItem('bizim-person', name.trim()); localStorage.setItem('bizim-theme', theme)
      setPerson(name.trim()); setRoom(id); history.replaceState({}, '', `?room=${id}`)
    } catch {
      setToast('Oda oluşturulamadı. Firebase bağlantısını ve ayarlarını kontrol et.')
    } finally {
      setBusy(false)
    }
  }
  const joinRoom = async (e) => {
    e.preventDefault(); if (!name.trim()) return
    setBusy(true)
    try {
      if (firebaseReady && authUser) {
        const [{ db }, database] = await Promise.all([import('./firebase'), import('firebase/database')])
        await claimRoomMembership(database, db, room, authUser, name.trim())
      }
      localStorage.setItem('bizim-person', name.trim()); localStorage.setItem('bizim-theme', theme); localStorage.setItem('bizim-room', room); setPerson(name.trim()); history.replaceState({}, '', `?room=${room}`)
    } catch {
      setToast('Odaya katılınamadı. Kod yanlış olabilir veya oda iki kişiyle doludur.')
    } finally { setBusy(false) }
  }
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
    let nextPet = careForPet(data.pet, a.id, now)
    if (!nextPet) return
    const activity = { text: `${person || 'Sen'} kediyi ${verb}!`, actorUid: authUser?.uid || null, at: now }
    if (firebaseReady && room) {
      try {
        const [{ db }, database] = await Promise.all([import('./firebase'), import('firebase/database')])
        const petRef = database.ref(db, `${roomPath(room)}/pet`)
        const result = await database.runTransaction(petRef, current => careForPet({ ...initial.pet, ...(current || {}) }, a.id, Date.now()))
        if (!result.committed) { setToast('Bu bakım az önce yapıldı; kedin biraz dinlensin.'); return }
        nextPet = result.snapshot.val()
        await database.update(database.ref(db, roomPath(room)), { activity: { ...activity, text: `${person || 'Sen'} kediyi ${verb}!` } })
        setData(previous => ({ ...previous, pet: nextPet, activity }))
      } catch { setToast('Bakım eşitlenemedi. İnternet bağlantını kontrol et.'); return }
    } else if (!await commit({ pet: nextPet, activity })) return
    try { await appendCareEvent({ id: `${now}-${Math.random().toString(36).slice(2, 8)}`, actorUid: authUser?.uid || null, actor: person || 'Sen', action: a.id, at: now }) }
    catch { setToast('Bakım yapıldı ancak analiz kaydı eşitlenemedi.'); return }
    setMoments([{ id: now, icon: a.id === 'feed' ? '⭐' : '💗', left: `${40 + Math.random() * 28}%` }, ...moments].slice(0, 4))
    setTimeout(() => setMoments(v => v.filter(x => x.id !== now)), 1500)
    setToast(activity.text)
  }
  const cuddle = async () => { if (!await commit({ activity: { text: `${person || 'Sen'} sana kocaman bir sarılma gönderdi!`, at: now } })) return; confetti({ particleCount: 80, spread: 90, origin: { y: .55 }, colors: ['#e88b9a', '#f5be9b', '#d9a0c7'] }); setToast('Sarılma gönderildi 💗') }
  const sendMessage = async (e) => {
    e.preventDefault(); const text = draft.trim(); if (!text) return
    const msg = { text: text.slice(0, 300), sender: person || 'Sen', senderUid: authUser?.uid || null, at: now }
    try {
      if (firebaseReady && room) {
        const [{ db }, database] = await Promise.all([import('./firebase'), import('firebase/database')])
        const messageRef = database.push(database.ref(db, `${roomPath(room)}/messages`))
        await database.set(messageRef, msg)
      } else if (await commit({ messages: [...messageList(data.messages), { ...msg, id: `${now}-${Math.random()}` }].slice(-80) })) { setDraft(''); return }
      setDraft('')
    } catch { setToast('Not gönderilemedi. Bağlantını kontrol edip yeniden dene.') }
  }
  const saveMood = async (value) => {
    const key = authUser?.uid || person || 'Sen'
    const entry = { name: person || 'Sen', value, at: now }
    if (firebaseReady && room) {
      try { const [{ db }, database] = await Promise.all([import('./firebase'), import('firebase/database')]); await database.set(database.ref(db, `${roomPath(room)}/mood/${authUser.uid}`), entry); setData(previous => ({ ...previous, mood: { ...(previous.mood || {}), [key]: entry } })) }
      catch { setToast('Ruh hâli kaydedilemedi.'); return }
    } else if (!await commit({ mood: { ...(data.mood || {}), [key]: entry } })) return
    setMood(value); setToast('Bugünkü ruh hâlin paylaşıldı')
  }
  const todayKey = sharedDayKey(now)
  const selectedMoodEntry = Object.values(data.mood || {}).find(item => item?.name === person && (!item?.at || sharedDayKey(item.at) === todayKey))
  const selectedMood = mood || selectedMoodEntry?.value || data.mood?.[person]
  const saveReunion = async (e) => { e.preventDefault(); if (await commit({ reunion })) setToast('Kavuşma tarihi kaydedildi') }
  const savePetName = async (event) => {
    event.preventDefault()
    const nextName = petNameDraft.trim().slice(0, 18)
    if (!nextName) return
    if (await commit({ pet: { ...data.pet, name: nextName } })) { setEditingPetName(false); setToast(`${nextName} artık bizim kedimizin adı 💛`) }
  }
  const submitAuth = async (event) => {
    event.preventDefault()
    setBusy(true); setAuthError(''); setAuthNotice('')
    try {
      const client = await import('./firebase')
      if (authMode === 'register') await client.createUserWithEmailAndPassword(client.auth, email.trim(), password)
      else await client.signInWithEmailAndPassword(client.auth, email.trim(), password)
    } catch (error) {
      const messages = {
        'auth/email-already-in-use': 'Bu e-posta adresiyle bir hesap zaten var. Giriş yapmayı deneyin.',
        'auth/invalid-email': 'Geçerli bir e-posta adresi yazın.',
        'auth/invalid-credential': 'E-posta veya şifre doğru değil.',
        'auth/user-not-found': 'Bu e-posta ile hesap bulunamadı.',
        'auth/wrong-password': 'Şifre doğru değil.',
        'auth/weak-password': 'Şifreniz en az 6 karakter olmalı.',
        'auth/too-many-requests': 'Çok fazla deneme yapıldı. Biraz sonra tekrar deneyin.',
        'auth/network-request-failed': 'Bağlantı kurulamadı. İnternetinizi kontrol edin.',
      }
      setAuthError(messages[error.code] || 'İşlem tamamlanamadı. Firebase e-posta/şifre girişinin açık olduğunu kontrol edin.')
    } finally { setBusy(false) }
  }
  const signInWithGoogle = async () => {
    setBusy(true); setAuthError(''); setAuthNotice('')
    try {
      const client = await import('./firebase')
      const provider = new client.GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
      if (!isMobile) {
        try {
          const result = await client.signInWithPopup(client.auth, provider)
          setAuthUser(result.user)
          setBusy(false)
          return
        } catch (error) {
          if (error.code !== 'auth/popup-blocked') throw error
        }
      }
      const worker = navigator.serviceWorker
      if (!worker) throw Object.assign(new Error('Auth helper needs a service worker'), { code: 'auth/helper-unavailable' })
      if (!worker.controller) {
        await worker.register('/sw.js')
        await new Promise(resolve => {
          const timeout = setTimeout(resolve, 5000)
          worker.addEventListener('controllerchange', () => { clearTimeout(timeout); resolve() }, { once: true })
        })
      }
      if (!worker.controller) throw Object.assign(new Error('Auth helper service worker is not controlling this page'), { code: 'auth/helper-unavailable' })
      sessionStorage.setItem('bizim-google-redirect', '1')
      await client.signInWithRedirect(client.auth, provider)
    } catch (error) {
      const messages = {
        'auth/account-exists-with-different-credential': 'Bu e-posta başka bir giriş yöntemiyle kayıtlı. E-posta ve şifreyle giriş yapın.',
        'auth/unauthorized-domain': 'Bu alan adı Google girişi için Firebase’de yetkili değil.',
        'auth/operation-not-allowed': 'Google girişi henüz Firebase projesinde etkinleştirilmemiş.',
        'auth/popup-blocked': 'Google penceresi engellendi. Tarayıcıda açılır pencerelere izin verip yeniden dene.',
        'auth/helper-unavailable': 'Bu tarayıcı Google giriş yönlendirmesini başlatamıyor. Sayfayı Chrome veya Safari’de açıp yeniden dene.',
        'auth/web-storage-unsupported': 'Tarayıcı güvenli giriş için gerekli depolamayı engelliyor. Normal tarayıcıda açıp yeniden dene.',
        'auth/network-request-failed': 'Bağlantı kurulamadı. İnternetinizi kontrol edip yeniden deneyin.',
      }
      setAuthError(messages[error.code] || 'Google ile giriş başlatılamadı. Yeniden deneyin.')
      setBusy(false)
    }
  }
  const resetPassword = async () => {
    if (!email.trim()) { setAuthError('Şifre sıfırlama bağlantısı için önce e-posta adresini yaz.'); return }
    setBusy(true); setAuthError(''); setAuthNotice('')
    try { const client = await import('./firebase'); await client.sendPasswordResetEmail(client.auth, email.trim()); setAuthNotice('Şifre sıfırlama bağlantısı e-posta adresine gönderildi.') }
    catch (error) { setAuthError(error.code === 'auth/user-not-found' ? 'Bu e-posta ile hesap bulunamadı.' : 'Sıfırlama e-postası gönderilemedi. Adresi kontrol edip yeniden deneyin.') }
    finally { setBusy(false) }
  }
  const logout = async () => {
    try { const client = await import('./firebase'); await client.signOut(client.auth); localStorage.removeItem('bizim-room'); localStorage.removeItem('bizim-person'); setRoom(''); setPerson(''); setData(initial); history.replaceState({}, '', location.pathname) }
    catch { setToast('Çıkış yapılamadı. Tekrar deneyin.') }
  }
  const addBucketItem = (item) => mutateBucketList(list => [item, ...list].slice(0, 100))
  const toggleBucketItem = (id) => mutateBucketList(list => list.map(item => item.id === id ? { ...item, done: !item.done, doneAt: item.done ? null : now } : item))
  const statuses = useMemo(() => {
    const values = [needValue('hunger'), needValue('joy'), needValue('energy')]
    return values
  }, [data.pet, now])
  const statusText = statuses[0] < 30 ? 'Biraz acıktı' : statuses[1] < 30 ? 'Sevgi bekliyor' : statuses[2] < 30 ? 'Oyun zamanı' : 'Çok mutlu hissediyor'
  const petMood = statuses[0] < 30 ? 'hungry' : statuses[1] < 30 ? 'lonely' : statuses[2] < 30 ? 'sleepy' : 'happy'
  const petCharacterTap = () => {
    const action = actions.find(item => item.id === 'pet')
    const wait = Math.max(0, (data.pet.actions?.pet || 0) - now)
    if (wait) { setToast(`${petName} biraz dinleniyor · ${fmt(wait)}`); return }
    act(action)
  }

  if (firebaseReady && !authReady) return <main className="auth-loading">Hesabın yükleniyor…</main>
  if (firebaseReady && !authUser) return <AuthGate mode={authMode} setMode={value => { setAuthMode(value); setAuthError(''); setAuthNotice('') }} email={email} setEmail={setEmail} password={password} setPassword={setPassword} busy={busy} error={authError} notice={authNotice} onSubmit={submitAuth} onGoogleSignIn={signInWithGoogle} onForgotPassword={resetPassword}/>

  if (!room || !person) return <main className="welcome-page"><div className="welcome-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="welcome-cat">🐈</div><span className="float-heart">♥</span><span className="float-star">✦</span><span className="art-caption">aynı evde değil,<br/>aynı kalpte 🧡</span></div><section className="welcome-card"><div className="brand-mark"><PawPrint size={18}/></div><span className="eyebrow">UZAKLAR YAKIN OLSUN</span><h1>Bizim Kedimiz</h1><p>Birlikte büyüttüğünüz minicik bir dünya.<br/>İsmini seç, odanı kur ve sevginizi paylaş.</p><form onSubmit={room ? joinRoom : createRoom}><label htmlFor="name">Sana nasıl seslenelim?</label><input id="name" value={name} onChange={e => setName(e.target.value)} placeholder="İsmini yaz" required maxLength={24}/><label>Renk teman</label><div className="theme-picker">{themes.map(t => <button type="button" key={t.id} aria-label={t.name} title={t.name} className={theme === t.id ? 'theme-dot selected' : 'theme-dot'} style={{ '--dot': t.color }} onClick={() => { setTheme(t.id); localStorage.setItem('bizim-theme', t.id) }}/>)}</div>{room ? <button className="primary-button full" disabled={busy}>{busy ? 'Bağlanıyor…' : `Odaya katıl · ${room}`}<Heart size={17}/></button> : <button className="primary-button full" disabled={busy}>{busy ? 'Odan hazırlanıyor…' : 'Ortak oda oluştur'}<Heart size={17}/></button>}</form>{room && <button className="text-button" onClick={() => { setRoom(''); history.replaceState({}, '', location.pathname) }}>Yeni oda oluştur</button>}{firebaseReady && <div className="account-note">Hesabınla giriş yaptın · {authUser.email}<button type="button" onClick={logout}><LogOut size={14}/> Çıkış yap</button></div>}{!firebaseReady && <div className="account-note">Hesap girişi Firebase ayarlandığında etkinleşir. Şimdilik ücretsiz demo olarak kullanabilirsin.</div>}<div className="welcome-foot"><span className="online-dot"/> Ücretsiz ve sadece size özel <span>·</span> {firebaseReady ? 'Canlı senkronizasyon hazır' : 'Demo modu'}</div></section></main>

  return <div className="app-shell" style={{ '--accent': palette }}><header className="topbar"><a className="brand" href="#ev"><span className="brand-icon"><PawPrint size={18}/></span><span>bizim<span className="brand-highlight">kedimiz</span></span></a><div className="room-pill"><span className={firebaseReady && onlineCount > 1 ? 'online-dot' : 'offline-dot'}/> <span>{firebaseReady ? (onlineCount > 1 ? 'İkiniz de buradasınız' : 'Partnerin bekleniyor') : 'Demo oda'}</span><span className="pill-sep">·</span><span className="room-code">{room}</span><button aria-label="Davet bağlantısını kopyala" onClick={copyLink}><Copy size={14}/></button></div><button className="profile-chip" onClick={firebaseReady ? logout : undefined} title={firebaseReady ? `Çıkış yap · ${authUser.email}` : person}><span className="avatar" style={{ background: palette }}>{person.slice(0,1).toUpperCase()}</span><span>{person}</span>{firebaseReady ? <LogOut size={14}/> : <ChevronDown size={14}/>}</button></header>
    <div className="layout"><aside className="sidebar"><div className="side-label">BİZİM ALANIMIZ</div><button onClick={() => setTab('ev')} className={tab === 'ev' ? 'nav-item active' : 'nav-item'}><Cat size={18}/>Kedimiz</button><button onClick={() => setTab('notlar')} className={tab === 'notlar' ? 'nav-item active' : 'nav-item'}><MessageCircle size={18}/>Notlarımız<span className="nav-count">{data.messages?.length || 0}</span></button><button onClick={() => setTab('analiz')} className={tab === 'analiz' ? 'nav-item active' : 'nav-item'}><ChartNoAxesColumnIncreasing size={18}/>Analiz</button><button onClick={() => setTab('biz')} className={tab === 'biz' ? 'nav-item active' : 'nav-item'}><Heart size={18}/>Bizim hikâyemiz</button><div className="sidebar-bottom"><div className="mini-note"><div className="note-spark">✦</div><p>“Mesafeler sadece ne kadar çok özlediğimizi gösterir.”</p><span>— sizin küçük evreniniz</span></div><div className="mode-note"><span className="mode-icon"><Settings2 size={15}/></span><span>{firebaseReady ? 'Firebase ile bağlı' : 'Yerel demo modu'}</span><span className="mode-status"/></div></div></aside>
    <main className="main-content">{tab === 'ev' ? <><div className="welcome-line"><div><div className="eyebrow">{new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }).toLocaleUpperCase('tr-TR')}</div><h1>Merhaba, {person} <span className="wave">✦</span></h1><p>Birlikte küçük bir mutluluk kontrolü yapalım mı?</p></div><button className="hug-button" onClick={cuddle}><Heart size={17} fill="currentColor"/> Sarıl gönder</button></div><div className="content-grid"><section className="pet-card"><div className="pet-card-top"><div><span className="pet-kicker"><span className="sparkle-dot">✦</span> ORTAK MİNİĞİNİZ</span><div className="pet-name-row">{editingPetName ? <form className="pet-name-form" onSubmit={savePetName}><input autoFocus aria-label="Kedimizin yeni adı" maxLength={18} value={petNameDraft} onChange={event => setPetNameDraft(event.target.value)}/><button aria-label="Adı kaydet" disabled={!petNameDraft.trim()}><Check size={14}/></button><button type="button" className="cancel-edit" onClick={() => setEditingPetName(false)}>Vazgeç</button></form> : <><h2>{petName}</h2><button type="button" className="rename-pet" aria-label="Kedimizin adını değiştir" onClick={() => { setPetNameDraft(petName); setEditingPetName(true) }}><Pencil size={13}/></button></>}</div><p className="pet-status"><span className="status-dot"/>{statusText}</p></div></div><div className="cat-scene game-room"><div className="scene-window"><span/><span/><span/><span/></div><div className="scene-sun"/><div className="plant plant-left">♧</div><div className="plant plant-right">♧</div><div className="cat-shadow"/><PetCharacter mood={petMood} label={statusText} onInteract={petCharacterTap}/><div className="pet-speech">{petMood === "happy" ? `Miyav! Sen buradasın, ${petName} çok mutlu.` : petMood === "hungry" ? "Karnım gurulduyor…" : petMood === "sleepy" ? "Biraz oyun, sonra uyku!" : "Seni özledim, biraz okşar mısın?"}</div><div className="scene-rug"/><div className="scene-toy">✿</div>{moments.map(m => <span className="love-float" key={m.id} style={{ left: m.left }}>{m.icon}</span>)}<div className="scene-floor"/></div><div className="pet-bottom"><span><Sparkles size={15}/> Bugün de birlikte büyüyor</span><span>♡ <b>{needValue('joy')}</b></span></div></section><section className="care-card"><div className="section-heading"><div><span className="eyebrow">MİNİK BAKIM RUTİNİ</span><h2>Ona iyi bakalım</h2></div><span className="care-day"><Sun size={14}/> Bugün</span></div><div className="needs-list">{actions.map(a => { const Icon = a.icon; const value = needValue(a.prop); const wait = Math.max(0, (data.pet.actions?.[a.id] || 0) - now); return <div className="need-row" key={a.id}><div className={`need-icon ${a.id}`}><Icon size={18}/></div><div className="need-info"><div className="need-title"><b>{a.id === 'feed' ? 'Yemek' : a.id === 'pet' ? 'Mutluluk' : 'Enerji'}</b><span>{value}%</span></div><div className="progress-track"><div className={`progress-fill ${a.id}`} style={{ width: `${value}%` }}/></div><span className="need-detail">{a.detail}</span></div><button className="care-action" disabled={wait > 0} onClick={() => act(a)}>{wait ? fmt(wait) : a.label}</button></div> })}</div><div className="care-tip"><span>✦</span><p>İkiniz de bakım yaptıkça {petName} daha mutlu oluyor.</p></div></section><section className="reunion-card"><div className="reunion-icon"><CalendarDays size={20}/></div><div className="reunion-copy"><span className="eyebrow">BİR SONRAKİ KAVUŞMA</span>{data.reunion ? <><h3>{new Date(data.reunion).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</h3><p>{Math.max(0, Math.ceil((new Date(data.reunion).getTime() - now) / 86400000))} gün kaldı. Her gün biraz daha yakın.</p></> : <><h3>O güzel günü belirleyin</h3><p>Birlikte olacak tarihe geri sayım başlatın.</p></>}</div><form className="date-form" onSubmit={saveReunion}><input aria-label="Kavuşma tarihi" type="date" value={reunion || data.reunion || ''} onChange={e => setReunion(e.target.value)}/><button aria-label="Tarihi kaydet"><Check size={16}/></button></form></section><section className="mood-card"><div className="mood-heading"><span className="eyebrow">KÜÇÜK BİR YOKLAMA</span><h3>Bugün nasıl hissediyorsun?</h3><p>Birbirinizin gününe minicik bir pencere açın.</p></div><div className="moods">{[['Mutlu','☀️'],['Yorgun','😮‍💨'],['Özlem dolu','💌'],['Huzurlu','☁️'],['Heyecanlı','🤩'],['Endişeli','😟'],['Şakacı','😜'],['Keyifsiz','🌧️']].map(([x,em]) => <button className={selectedMood === x ? 'mood-option chosen' : 'mood-option'} key={x} onClick={() => saveMood(x)}><span>{em}</span>{x}</button>)}</div>{Object.entries(data.mood || {}).filter(([k, v]) => k !== (authUser?.uid || person) && (v?.name || k) !== person && (!v?.at || sharedDayKey(v.at) === sharedDayKey(now))).map(([k, v]) => <div className="partner-mood" key={k}><span className="online-dot"/>{v?.name || k} bugün <b>{(v?.value || v).toLocaleLowerCase()}</b> hissediyor</div>)}</section><section className="activity-card"><span className="activity-icon"><Activity size={17}/></span><div><span className="eyebrow">SON HAREKET</span><p>{data.activity?.text || `İlk anınızı birlikte yaratın. ${petName} sizi bekliyor!`}</p></div>{data.activity && <span className="activity-time">az önce</span>}</section></div></> : tab === 'notlar' ? <><div className="welcome-line"><div><div className="eyebrow">SİZE ÖZEL KÜÇÜK KÖŞE</div><h1>Notlarımız <span className="wave">♡</span></h1><p>Aranızdaki mesafeye rağmen hep yakın.</p></div><div className="notes-badge"><MessageCircle size={16}/>{data.messages?.length || 0} not</div></div><section className="chat-card"><div className="chat-head"><div className="chat-avatar"><Heart size={18}/></div><div><b>Bizim küçük sohbetimiz</b><span>Sadece ikiniz görebilirsiniz</span></div><span className="online-dot"/></div><div className="messages">{data.messages?.length ? data.messages.map((m, index) => <div key={m.id || index} className={m.senderUid === authUser?.uid || (!m.senderUid && m.sender === person) ? 'message-row mine' : 'message-row'}><span className="message-avatar" style={{ background: m.senderUid === authUser?.uid || m.sender === person ? palette : '#d8b5a3' }}>{(m.sender || '?').slice(0,1)}</span><div className="bubble-wrap"><span className="sender-name">{m.sender}</span><div className="bubble">{m.text}</div><span className="message-time">{new Date(m.at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</span></div></div>) : <div className="empty-chat"><div>💌</div><h3>İlk küçük notu bırak</h3><p>Belki gününü güzelleştirecek bir cümle, belki sadece “aklımdasın”.</p></div>}</div><form className="message-form" onSubmit={sendMessage}><input value={draft} onChange={e => setDraft(e.target.value)} maxLength={300} placeholder="Ona küçük bir not bırak…"/><button disabled={!draft.trim()}><Send size={17}/> Gönder</button></form></section></> : tab === 'analiz' ? <CareAnalytics data={data} person={person} userId={authUser?.uid} now={now}/> : <CoupleSpace data={data} person={person} userId={authUser?.uid} now={now} petName={petName} onSubmitAnswer={saveDailyAnswer} onAddBucketItem={addBucketItem} onToggleBucket={toggleBucketItem}/>}
      <footer className="app-footer"><span>biraz sevgi, biraz pati izi <Heart size={12} fill="currentColor"/></span><span>© 2026 bizim kedimiz</span></footer>
    </main></div>{toast && <div className="toast"><span className="toast-heart">♥</span>{toast}</div>}</div>
}
