import WidgetHelp from './WidgetHelp.jsx'
import {widgetSummary} from './widgetSummary.js'
import {listenWidgetOpen} from './widgetLinks.js'
import PartnerStreak from './PartnerStreak.jsx'
import TodayCard from './TodayCard.jsx'
import {CompactNeeds} from './SharedHomePanels.jsx'
import {todayItems,writeTodayOpen} from './todayCard.js'
import LiveInvitations from './LiveInvitations.jsx'
import Shop from './Shop.jsx'
import {SHOP_INDEX,purchasePatch,treatPatch,giftStockPatch,applyShopPatch,treatJoyBonus} from './shopModel.js'
import {buyShopItem,useShopTreat,sendShopGift} from './shopStore.js'
import {runElmasAction} from './elmasActions.js'
import {benefitFor} from './elmasModel.js'
import PassBadge from './PassBadge.jsx'
import useCats from './useCats.js'
import usePantry from './usePantry.jsx'
import useCharacters from './useCharacters.jsx'
import PantryStrip,{PantryCount} from './PantryStrip.jsx'
import {pantryJoyBonus} from './pantryModel.js'
import {applyRoomPatch} from './pantryActions.js'
import CatTryOn from './CatTryOn.jsx'
import {petDisplayName,selectedCat,FREE_CAT} from './catModel.js'
import * as firebaseClient from './firebase.js'
import deferredPanel from './deferredPanel.jsx'
const ChatPanel=deferredPanel(()=>import('./ChatPanel.jsx'))
const MyCats=deferredPanel(()=>import('./MyCats.jsx'))
import useChatPresence from './useChatPresence.js'
import ErrorBoundary from './ErrorBoundary.jsx'
import HomeSurprises from './HomeSurprises.jsx'
import {useStartupData} from './StartupLoader.jsx'
import ThemePicker from './ThemePicker.jsx'
import {themes,readTheme,applyTheme} from './themes.js'
import {sendSharedGift,acknowledgeSharedGift} from './sharedGiftStore.js'
const SharedLifePanel=deferredPanel(()=>import('./SharedLifePanel.jsx'))
import {personalityFor,prepareGift,giftSlot} from './sharedLife.js'
import {useAppBack,useSectionBack} from './appBack.js'
import useScreenTransition from './useScreenTransition.js'
import {Subnav,BackHeader,MoreMenu} from './MobileNavigation.jsx'
import ExperiencePanel from './ExperiencePanel.jsx'
import {rewardsFor} from './homeExperience.js'
import {playSound} from './experiencePreferences.js'
import {scoreQueueKey,readScoreQueue,queueScore,acknowledgeScore} from './offlineScores.js'
import HouseScene from './HouseScene.jsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { answerSlot } from './security.js'
const Album=deferredPanel(()=>import('./Album.jsx'))
const AccountPanel=deferredPanel(()=>import('./AccountPanel.jsx'))
import { enablePush, disablePush } from './notifications.js'
import {waterNeedsChanging,litterNeedsCleaning} from './houseCare.js'
import {mergeRoomPatch} from './carePresentation.js'
import {rememberUserRoom,resolveRoomRestore} from './roomRestore.js'
import { growthStage } from './petLife.js'
const Playroom=deferredPanel(()=>import('./Playroom.jsx'))
import { elapsedLabel } from './progression.js'
import confetti from 'canvas-confetti'
import {Storefront, Pulse as Activity, CalendarDots as CalendarDays, Cat, GameController as Gamepad2, Yarn, DotsThreeCircle as Menu, House as Home, ListChecks, MoonStars as Moon, Check, CheckCircle as CheckCircle2, ChartBar as ChartNoAxesColumnIncreasing, CaretDown as ChevronDown, Copy, Heart, LockKey as LockKeyhole, SignIn as LogIn, SignOut as LogOut, ChatCircleDots as MessageCircle, PawPrint, PencilSimple as Pencil, Plus, PaperPlaneTilt as Send, Sparkle as Sparkles, BowlFood as Utensils, Sun, Lightning, SlidersHorizontal as Settings2} from '@phosphor-icons/react'
import { calculateNeed, careActions, careReadyAt,careForPet, careTransactionUpdate, generateRoomCode, normalizeRoomCode } from './domain.js'
import { summarizeCare } from './analytics.js'
import { useBackgroundMusic } from './useBackgroundMusic.js'
import { dailyQuestionFor, formatQuestionDate, sharedDayKey } from './relationship.js'

const initial = { pet: { hunger: 84, joy: 91, energy: 76, actions: {}, updatedAt: Date.now() }, messages: [], mood: {}, reunion: '', activity: null, careLog: [], dailyAnswers: {}, bucketList: [] }

const actionIcons = { feed: Utensils, pet: Heart, play: Sparkles, sleep: Sun }
const actions = careActions.map(action => ({ ...action, icon: actionIcons[action.id] }))
const fmt = (ms) => { const m = Math.ceil(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} sa ${m % 60} dk` : `${m} dk` }
const roomPath = (room) => `rooms/${room}`
const careLogList = (value) => (Array.isArray(value) ? value : Object.values(value || {})).filter(e=>e&&typeof e==='object')
const messageList = (value) => Object.entries(value || {}).map(([id, message]) => message ? ({ ...message, id: message.id || id }) : null).filter(Boolean).sort((a, b) => a.at - b.at)
export function PetCharacter({ mood, label, onInteract, accessory }) {
  return <button type="button" className={`cat-mascot realistic-cat cat-mascot-${mood}`} aria-label={`${label}. Okşamak için dokun`} onClick={onInteract}>
    <svg viewBox="0 0 240 280" role="img" aria-hidden="true">
      <defs>
        <radialGradient id="cat-fur" cx="35%" cy="25%" r="85%"><stop stopColor="var(--fur-light)"/><stop offset=".65" stopColor="var(--fur)"/><stop offset="1" stopColor="var(--fur-dark)"/></radialGradient>
        <radialGradient id="cat-cream"><stop stopColor="#fff9ed"/><stop offset="1" stopColor="#e7d8bc"/></radialGradient>
        <radialGradient id="cat-iris"><stop stopColor="#bed18a"/><stop offset=".7" stopColor="#8caa58"/><stop offset="1" stopColor="#526144"/></radialGradient>
      </defs>
      <path className="real-tail" d="M159 239C214 258 230 224 215 194C208 179 203 164 209 152" fill="none" stroke="var(--fur-dark)" strokeWidth="20" strokeLinecap="round"/>
      <ellipse cx="120" cy="199" rx="60" ry="65" fill="url(#cat-fur)"/>
      <ellipse cx="120" cy="207" rx="35" ry="48" fill="url(#cat-cream)"/>
      <path d="M76 172Q66 207 76 248Q83 260 97 250L101 188M164 172Q174 207 164 248Q157 260 143 250L139 188" fill="url(#cat-fur)"/>
      <ellipse cx="85" cy="252" rx="19" ry="11" fill="url(#cat-cream)"/><ellipse cx="155" cy="252" rx="19" ry="11" fill="url(#cat-cream)"/>
      <g className="real-cat-head">
        <path d="M59 91Q44 55 53 24Q76 28 94 60L147 60Q167 27 187 24Q197 57 182 93" fill="url(#cat-fur)" stroke="var(--fur-dark)" strokeWidth="2"/>
        <path d="M60 39L66 80L86 65Z M180 39L174 80L154 65Z" fill="#c38d87"/><path d="M63 48L69 71L78 63M177 48L171 71L162 63" fill="#e3b7ac"/>
        <path d="M62 78Q83 54 120 57Q157 54 178 78L188 101L183 115L191 120L179 129L183 137Q162 163 120 165Q78 163 57 137L61 129L49 120L57 115L52 101Z" fill="url(#cat-fur)"/>
        <g fill="none" stroke="var(--fur-dark)" strokeWidth="4" strokeLinecap="round" opacity=".65"><path d="M102 64L111 85L120 72L129 85L138 64M58 101L76 108M57 117L74 120M182 101L164 108M183 117L166 120"/></g>
        {mood === 'sleepy' ? <g fill="none" stroke="#574a3c" strokeWidth="3" strokeLinecap="round"><path d="M77 108Q89 118 101 107M139 107Q151 118 163 108"/></g> : <g className="real-eyes">
          {[89,151].map(x=><g key={x}><path d={`M${x-15} 106Q${x} 92 ${x+15} 106Q${x} 122 ${x-15} 106`} fill="url(#cat-iris)" stroke="#66503c" strokeWidth="2"/><ellipse cx={x} cy="106" rx="3.2" ry="10" fill="#202c24"/><circle cx={x-4} cy="102" r="3" fill="#fff"/><circle cx={x+4} cy="110" r="1.3" fill="#fff"/></g>)}
        </g>}
        <ellipse cx="105" cy="133" rx="20" ry="15" fill="url(#cat-cream)"/><ellipse cx="135" cy="133" rx="20" ry="15" fill="url(#cat-cream)"/>
        <path d="M111 123Q120 119 129 123L120 131Z" fill="#b47d77" stroke="#94645d" strokeWidth="1"/><path d="M120 131V137M120 137Q112 143 107 138M120 137Q128 143 133 138" fill="none" stroke="#745b4e" strokeWidth="1.5" strokeLinecap="round"/>
        <g stroke="#fff9ed" strokeWidth="1.2" fill="none" opacity=".9"><path d="M100 133Q67 123 35 126M100 138L32 141M101 142L44 154M140 133Q173 123 205 126M140 138L208 141M139 142L196 154"/></g>
        <g fill="var(--fur-dark)" opacity=".5">{[102,138].map(x=><g key={x}><circle cx={x} cy="130" r="1"/><circle cx={x-3} cy="135" r="1"/><circle cx={x+3} cy="138" r="1"/></g>)}</g>
        {accessory==='bow'&&<g transform="translate(73 58) rotate(-15)"><path d="M0 0Q-24-21-22-1Q-24 17 0 4Q24 19 22-1Q24-20 0 0" fill="#b46a78" stroke="#945563" strokeWidth="1.5"/><ellipse cx="0" cy="2" rx="5" ry="7" fill="#d59aa2"/></g>}{accessory==='crown'&&<path d="M98 50L94 28L110 36L120 18L130 36L146 28L142 50Z" fill="#dfb963" stroke="#b38f4f" strokeWidth="2"/>}
      </g>
      <path d="M91 162Q120 176 149 162" fill="none" stroke="var(--accent)" strokeWidth="5"/><circle cx="120" cy="173" r="6" fill="#dcb567" stroke="#ae8745"/><path d="M117 175H123" stroke="#94743a"/>
      <g stroke="var(--fur-dark)" strokeWidth="1" opacity=".5"><path d="M78 250V256M85 250V257M153 250V257M160 250V256"/></g>
    </svg>
  </button>
}

function CoupleSpace({ data, person, userId, now, petName, onSubmitAnswer, onAddBucketItem, onToggleBucket,dailyContent }) {
  const [section,setSection]=useState('question')
  useSectionBack(section,setSection,'question')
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
    <Subnav label="Biz bölümleri" items={[['question','Günün sorusu'],['plans','Planlarımız'],['daily','Günlük']]} value={section} onChange={setSection}/><div className="couple-space-grid">
      <section className="daily-question-card" hidden={section!=='question'}>
        <div className="feature-card-head"><span className="feature-icon question-icon"><CalendarDays size={18}/></span><div><span className="eyebrow">GÜNÜN SORUSU</span><span className="feature-date">{formatQuestionDate(dayKey)}</span></div></div>
        <h2>{question}</h2>
        <p className="feature-description"><LockKeyhole size={14}/> Cevaplarınız ikiniz de yazana kadar birbirinize gösterilmez.</p>
        {!myAnswer ? <form className="daily-answer-form" onSubmit={submitAnswer}><textarea value={answerDraft} onChange={event => setAnswerDraft(event.target.value)} maxLength={500} placeholder="Aklından geçenleri yaz…" aria-label="Günün sorusuna cevabın"/><div className="feature-form-foot"><span>{answerDraft.length}/500</span><button className="primary-button" disabled={!answerDraft.trim()}>Cevabımı kilitle <LockKeyhole size={14}/></button></div></form> : <div className="my-answer-card"><span className="answer-label"><CheckCircle2 size={14}/> Cevabın hazır</span><p>{myAnswer}</p>{!partnerAnswer && <span className="answer-waiting">Partnerin de yanıtlayınca cevaplar açılacak ♡</span>}</div>}
        {unlocked && <div className="revealed-answers"><div><span>{person}</span><p>{myAnswer}</p></div><div><span>{partnerAnswerName}</span><p>{partnerAnswerText}</p></div></div>}
      </section>
      <section className="bucket-card" hidden={section!=='plans'}>
        <div className="feature-card-head"><span className="feature-icon bucket-icon"><Sparkles size={18}/></span><div><span className="eyebrow">BİR GÜN BİRLİKTE</span><span className="feature-date">Küçük hayaller listeniz</span></div><span className="bucket-count">{doneItems.length}/{bucketList.length}</span></div>
        <form className="bucket-form" onSubmit={addBucketItem}><input value={bucketDraft} onChange={event => setBucketDraft(event.target.value)} maxLength={100} placeholder="Birlikte ne yapmak istersiniz?" aria-label="Birlikte yapılacak yeni etkinlik"/><button aria-label="Listeye ekle" disabled={!bucketDraft.trim()}><Plus size={18}/></button></form>
        <div className="bucket-suggestions"><span>Fikir:</span><button type="button" onClick={() => setBucketDraft('Birlikte gün batımını izlemek')}>Gün batımı</button><button type="button" onClick={() => setBucketDraft('Uzaktan film gecesi yapmak')}>Film gecesi</button></div>
        <div className="bucket-items">{openItems.length ? openItems.map(item => <div className="bucket-item" key={item.id}><button type="button" className="bucket-check" aria-label={`${item.text} tamamlandı olarak işaretle`} onClick={() => onToggleBucket(item.id)}><span/></button><div><b>{item.text}</b><span>{item.addedBy} ekledi</span></div></div>) : <div className="bucket-empty"><span>✦</span><p>İlk ortak hayalinizi listenize ekleyin.</p></div>}{doneItems.length > 0 && <div className="bucket-done">{doneItems.slice(-3).map(item => <div className="bucket-item completed" key={item.id}><button type="button" className="bucket-check checked" aria-label={`${item.text} tamamlandı`} onClick={() => onToggleBucket(item.id)}><Check size={13}/></button><div><b>{item.text}</b><span>Birlikte yaptınız ♡</span></div></div>)}</div>}</div>
      </section>
    </div>
    {section==='daily'&&dailyContent}

  </>
}

function CareAnalytics({ data, person, userId, now }) {
  const [section,setSection]=useState('overview')
  useSectionBack(section,setSection,'overview')
  const [days, setDays] = useState(7)
  const petName = petDisplayName(data.pet, data.catNames)
  const summary = useMemo(() => summarizeCare(data.careLog, now, days), [data.careLog, now, days])
  const actionMeta = [
    { id: 'feed', label: 'Besleme', icon: Utensils },
    { id: 'pet', label: 'Okşama', icon: Heart },
    { id: 'play', label: 'Oyun', icon: Sparkles },
    { id: 'sleep', label: 'Dinlenme', icon: Sun },
  ]
  const members = Object.entries(data.profiles || {})
  const me = members.find(([uid]) => uid === userId)
  const partner = members.find(([uid]) => uid !== userId)
  const ownName = me?.[1]?.name || person || 'Sen'
  const partnerName = partner?.[1]?.name || 'Partnerin'
  const compare = [
    summary.byPerson.find(item => item.id === userId || item.name === ownName) || { name: ownName, total: 0, feed: 0, pet: 0, play: 0, sleep: 0 },
    summary.byPerson.find(item => item.id === partner?.[0] || item.name === partnerName) || { name: partnerName, total: 0, feed: 0, pet: 0, play: 0, sleep: 0 },
  ]
  const maxCount = Math.max(1, ...compare.map(item => item.total))
  const leader = summary.leaders.length > 1 ? 'Eşit ilgi gösterdiniz!' : summary.leaders[0] ? `${summary.leaders[0]} bu dönemde daha çok ilgilendi` : 'Henüz bakım kaydı yok'

  return <>
    <div className="welcome-line analytics-welcome"><div><div className="eyebrow">BİRLİKTE BÜYÜYEN HİKÂYENİZ</div><h1>Bakım analizimiz <span className="wave">✦</span></h1><p>Kedimize kim, ne zaman nasıl bakım verdi?</p></div><ChartNoAxesColumnIncreasing className="analytics-title-icon" size={26}/></div>
    <div className="analytics-period" role="group" aria-label="Analiz dönemi"><button className={days === 7 ? 'selected' : ''} onClick={() => setDays(7)}>Son 7 gün</button><button className={days === 30 ? 'selected' : ''} onClick={() => setDays(30)}>Son 30 gün</button></div>
<Subnav label="Bakım geçmişi bölümleri" items={[['overview','Özet'],['people','Kişiler'],['actions','Bakımlar']]} value={section} onChange={setSection}/>
    <section className="analytics-hero" hidden={section!=='overview'}><div className="analytics-hero-icon"><Heart size={20} fill="currentColor"/></div><div><span className="eyebrow">{days === 7 ? 'BU HAFTANIN' : 'BU AYIN'} KÜÇÜK ÖZETİ</span><h2>{leader}</h2><p>İkiniz toplam <b>{summary.total}</b> kez bakım yaptınız.</p></div><div className="analytics-total"><b>{summary.total}</b><span>bakım</span></div></section>
    <div className="analytics-people" hidden={section!=='people'}>{compare.map((member, index) => <section className={`analytics-person person-${index}`} key={member.name}><div className="analytics-person-heading"><span className="analytics-avatar">{member.name.slice(0, 1).toLocaleUpperCase('tr-TR')}</span><div><h2>{member.name}</h2><span>{member.total ? 'Bakım yaptı' : 'Henüz bakım kaydı yok'}</span></div><b className="analytics-score">{member.total}<small> kez</small></b></div><div className="analytics-share-track"><span style={{ width: `${member.total / maxCount * 100}%` }}/></div><div className="analytics-actions">{actionMeta.map(action => { const Icon = action.icon; return <div className="analytics-action" key={action.id}><span className={`analytics-action-icon ${action.id}`}><Icon size={15}/></span><span>{action.label}</span><b>{member[action.id]}</b></div> })}</div></section>)}</div>
    <section className="analytics-breakdown" hidden={section!=='actions'}><div className="analytics-section-heading"><span className="eyebrow">SİZİN BAKIM RUTİNİNİZ</span><span>{days === 7 ? '7 günlük' : '30 günlük'} karşılaştırma</span></div>{actionMeta.map(action => { const Icon = action.icon; const total = summary.byAction[action.id]; return <div className="analytics-total-row" key={action.id}><span className={`analytics-action-icon ${action.id}`}><Icon size={16}/></span><span>{action.label}</span><div className="analytics-total-track"><span style={{ width: `${summary.total ? total / summary.total * 100 : 0}%` }}/></div><b>{total}</b></div> })}</section>
    <p className="analytics-footnote"><Sparkles size={14}/> Birlikte yaptığınız her bakım burada birikir.</p>
  </>
}

function AuthGate({ invite, mode, setMode, email, setEmail, password, setPassword, busy, error, notice, onSubmit, onGoogleSignIn, onForgotPassword }) {
  return <main className="welcome-page auth-page"><div className="welcome-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="welcome-cat"><img src="/brand/misket.png" alt="Oyundaki Misket" width="260" height="260"/></div><span className="float-heart">♥</span><span className="float-star">✦</span><span className="art-caption">İki insan, bir pati.<br/>Birlikte kurulan bir ev.</span></div><section className="welcome-card auth-card"><div className="brand-mark"><PawPrint size={18}/></div><span className="eyebrow">UZAKLAR YAKIN OLSUN</span><h1>Bizim Kedimiz</h1><p>{invite?'Oda davetini açtın. Katılmak için giriş yap veya hesap oluştur.':'Ortak dünyanıza hesabınla giriş yap.'}</p><div className="auth-tabs" role="tablist" aria-label="Hesap işlemi"><button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'selected' : ''} onClick={() => setMode('login')}>Giriş yap</button><button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'selected' : ''} onClick={() => setMode('register')}>Hesap oluştur</button></div><form onSubmit={onSubmit} className="auth-form"><label htmlFor="account-email">E-posta adresin</label><input id="account-email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="ornek@eposta.com" required/><label htmlFor="account-password">Şifren</label><input id="account-password" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)} placeholder="En az 6 karakter" minLength={6} required/>{error && <div className="auth-error" role="alert">{error}</div>}{notice && <div className="auth-notice" role="status">{notice}</div>}<button className="primary-button full" disabled={busy}>{busy ? 'Bekle…' : mode === 'register' ? 'Ücretsiz hesap oluştur' : 'Giriş yap'}<LogIn size={16}/></button></form><div className="auth-divider"><span>veya</span></div><button type="button" className="google-button" disabled={busy} onClick={onGoogleSignIn}><span className="google-mark" aria-hidden="true">G</span>Google ile devam et</button>{mode === 'login' && <button type="button" className="text-button auth-reset" onClick={onForgotPassword}>Şifremi unuttum</button>}<div className="welcome-foot"><span className="online-dot"/> Ücretsiz hesap · Güvenli Google girişi</div></section></main>
}

function readCachedHome(room,uid){
 if(!room||!uid)return null
 try{
  const cached=JSON.parse(localStorage.getItem(`bizim-home-cache-${room}-${uid}`))
  if(cached?.pet&&[cached.members?.ownerUid,cached.members?.partnerUid].includes(uid))return cached
 }catch{}
 return null
}

function AccountLoading({label}){
 const [slow,setSlow]=useState(false)
 useEffect(()=>{
  const timer=setTimeout(()=>setSlow(true),8000)
  return()=>clearTimeout(timer)
 },[])
 return <main className="auth-loading">
  <p role="status">{label}</p>
  {slow&&<button className="text-button" onClick={()=>location.reload()}>Bağlantıyı yeniden dene</button>}
 </main>
}

const firebaseReady = [
  import.meta.env.VITE_FIREBASE_API_KEY,
  import.meta.env.VITE_FIREBASE_DATABASE_URL,
  import.meta.env.VITE_FIREBASE_PROJECT_ID,
  import.meta.env.VITE_FIREBASE_APP_ID,
].every(Boolean)

export default function App() {
  const requestedRoom = normalizeRoomCode(new URLSearchParams(location.search).get('room'))
  const [startupRoomReady,setStartupRoomReady]=useState(false)
  const [room, setRoom] = useState(() => requestedRoom || normalizeRoomCode(localStorage.getItem('bizim-room')))
  const [person, setPerson] = useState(() => requestedRoom && requestedRoom !== normalizeRoomCode(localStorage.getItem('bizim-room')) ? '' : localStorage.getItem('bizim-person') || '')
  const [name, setName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [theme, setTheme] = useState(readTheme)
  const [data, setData] = useState(initial)
  const latestData = useRef(data); latestData.current = data
  const [tab, setTab] = useState('ev')
  const [liveRequest,setLiveRequest]=useState(null)
  const [liveActive,setLiveActive]=useState(false)
  useEffect(()=>{setLiveRequest(null)},[room])
  const [profileOpen,setProfileOpen]=useState(false)
  const profileMenu=useRef(null)
  useEffect(()=>{if(!profileOpen)return;const close=e=>{if(e.type==='keydown'&&e.key==='Escape'){setProfileOpen(false);profileMenu.current?.querySelector('button')?.focus()}else if(e.type==='pointerdown'&&!profileMenu.current?.contains(e.target))setProfileOpen(false)};document.addEventListener('pointerdown',close);document.addEventListener('keydown',close);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',close)}},[profileOpen])
  const sharedMode=import.meta.env.VITE_SHARED_HOME_ENABLED==='true'?(firebaseReady?'remote':'local'):
    !firebaseReady&&new URLSearchParams(location.search).get('ev2')==='1'?'local':null
  const [petRoom, setPetRoom] = useState(sharedMode?'sleep':'home')
  const [homeSection,setHomeSection]=useState('room'),[moreSection,setMoreSection]=useState('menu'),[travelRequest,setTravelRequest]=useState(null)
  useAppBack({tab,homeSection,moreSection,petRoom},value=>{setTab(value.tab);setHomeSection(value.homeSection);setMoreSection(value.moreSection);setPetRoom(value.petRoom);setTravelRequest(null);window.scrollTo({top:0})})
  const pageMotion=useScreenTransition(`${tab}:${homeSection}:${moreSection}`)
  const [messageLimit, setMessageLimit] = useState(500)
  const [joinRequests, setJoinRequests] = useState({})
  const [pendingScores,setPendingScores]=useState(0),[syncMessage,setSyncMessage]=useState(''),syncingScores=useRef(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [mood, setMood] = useState('')
  const [reunion, setReunion] = useState('')
  const chatVisited=useRef(false)
  const [now, setNow] = useState(Date.now())
  const [toast, setToast] = useState('')
  const [busy, setBusy] = useState(false)
  const [joinWaiting, setJoinWaiting] = useState(false)
  const [authUser, setAuthUser] = useState(null)
  const [roomRestorePending, setRoomRestorePending] = useState(false)
  const [widgetSyncedRoom, setWidgetSyncedRoom] = useState('')
  const lastAuthUid = useRef(null)
  const authInitialized = useRef(false)
  const restoreGeneration = useRef(0)
  const [authReady, setAuthReady] = useState(!firebaseReady)
  const [authMode, setAuthMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [authNotice, setAuthNotice] = useState('')
  const [onlineCount, setOnlineCount] = useState(0)
  const chatState=useChatPresence(room,authUser?.uid,data.members,data.messages)
  const [moments, setMoments] = useState([])
  const [editingPetName, setEditingPetName] = useState(false)
  const [petNameDraft, setPetNameDraft] = useState('')
  const personality=useMemo(()=>personalityFor(data.careLog,now),[data.careLog,Math.floor(now/1000)])
  const earnedRewards=useMemo(()=>rewardsFor(data,now),[data.careLog,data.gameScores,data.members,data.houseCare,Math.floor(now/60000)])
  useEffect(()=>{applyTheme(theme)},[theme])
  useBackgroundMusic({active:!!room&&!!person,tab,gameActive:liveActive,theme,now})
  const palette = themes.find(t => t.id === theme)?.accent || themes[0].accent
  const petName = petDisplayName(data.pet, data.catNames)

  const isRoomMember = async (database, db, roomId, uid) => {
    // Only called after a profile write succeeded, so a real member can read members; anything else counts as not a member.
    try { const members = (await Promise.race([database.get(database.ref(db, `${roomPath(roomId)}/members`)), new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 8000))])).val(); return members?.ownerUid === uid || members?.partnerUid === uid }
    catch { return false }
  }
  const claimRoomMembership = async (database, db, roomId, user, displayName) => {
    const ownerRef = database.ref(db, `${roomPath(roomId)}/members/ownerUid`)
    const partnerRef = database.ref(db, `${roomPath(roomId)}/members/partnerUid`)
    const profileRef = database.ref(db, `${roomPath(roomId)}/profiles/${user.uid}`)
    const profile = { name: (displayName || user.displayName || user.email || 'Bir ziyaretçi').trim().slice(0, 24) }
    // Membership is decided by members/{ownerUid,partnerUid}; a successful profile write alone (e.g. rules not loaded) is not enough.
    let wrote = false
    try { await database.set(profileRef, profile); wrote = true } catch {}
    if (wrote && await isRoomMember(database, db, roomId, user.uid)) return
    await database.set(database.ref(db, `${roomPath(roomId)}/joinRequests/pending`), { uid: user.uid, name: profile.name, at: database.serverTimestamp() })
    throw new Error('APPROVAL_PENDING')
  }

  const restoreRoomFromAccount = async (user) => {
    const generation = ++restoreGeneration.current
    const requestedRoom = normalizeRoomCode(new URLSearchParams(location.search).get('room'))
    const storedRoom = normalizeRoomCode(localStorage.getItem('bizim-room') || '')
    const allowRegistryFallback = !requestedRoom || requestedRoom === storedRoom
    const cached = allowRegistryFallback && localStorage.getItem('bizim-person') && readCachedHome(storedRoom,user.uid)
    setRoomRestorePending(!cached)
    try {
      const [client, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')])
      const restored = await resolveRoomRestore(database, client.db, user, requestedRoom || storedRoom, allowRegistryFallback)
      if (generation !== restoreGeneration.current || client.auth.currentUser?.uid !== user.uid) return false
      if (restored) {
        localStorage.setItem('bizim-room', restored.room)
        localStorage.setItem('bizim-person', restored.person)
        setPerson(restored.person)
        setRoom(restored.room)
        history.replaceState({}, '', `?room=${restored.room}`)
        rememberUserRoom(database, client.db, restored.room, user.uid).catch(() => {})
        return true
      }
      if (storedRoom && allowRegistryFallback) {
        localStorage.removeItem('bizim-room')
        localStorage.removeItem('bizim-person')
        setRoom('')
        setPerson('')
        setData(initial)
        history.replaceState({}, '', location.pathname)
      }
      return false
    } catch {
      return false
    } finally {
      if (generation === restoreGeneration.current) setRoomRestorePending(false)
    }
  }

  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i) }, [])
  const [widgetTodayRequest, setWidgetTodayRequest] = useState(0)
  useEffect(() => listenWidgetOpen(screen => {
    setTab('ev')
    setHomeSection(screen.section)
    setPetRoom(screen.room)
    setTravelRequest(null)
    if (screen.today) {
      writeTodayOpen(true)
      setWidgetTodayRequest(request => request + 1)
    }
  }), [])
  useEffect(() => {
    if (!firebaseReady) return
    let unsubscribe
    let alive = true
    Promise.resolve(firebaseClient).then(client => {
      if (!alive) return
      unsubscribe = client.onAuthStateChanged(client.auth, async user => {
        if (!alive) return
        if (user?.isAnonymous) {
          await client.signOut(client.auth)
          if (!alive) return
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
          if (user) restoreRoomFromAccount(user)
          if (!user) {
            setJoinWaiting(false)
            restoreGeneration.current++
            setRoomRestorePending(false)
            localStorage.removeItem('bizim-room')
            localStorage.removeItem('bizim-person')
            setRoom(authInitialized.current ? '' : requestedRoom)
            setPerson('')
            setData(initial)
            if (authInitialized.current || !requestedRoom) history.replaceState({}, '', location.pathname)
          }
        }
        lastAuthUid.current = user?.uid || null
        authInitialized.current = true
        setAuthReady(true)
      })
      client.getRedirectResult(client.auth).then(result => {
        if (!alive) return
        if (result?.user) setAuthUser(result.user)
        if (sessionStorage.getItem('bizim-google-redirect')) {
          sessionStorage.removeItem('bizim-google-redirect')
          if (!result?.user && !client.auth.currentUser) setAuthError('Google hesabı seçildi ancak oturum tamamlanmadı. Tekrar deneyin veya açılır pencere engelini kontrol edin.')
        }
      }).catch(error => {
        if (!alive) return
        sessionStorage.removeItem('bizim-google-redirect')
        const messages = {
          'auth/account-exists-with-different-credential': 'Bu e-posta başka bir giriş yöntemiyle kayıtlı. E-posta ve şifreyle giriş yapın.',
          'auth/unauthorized-domain': 'Bu alan adı Google girişi için Firebase’de yetkili değil.',
          'auth/operation-not-allowed': 'Google girişi henüz Firebase projesinde etkinleştirilmemiş.',
          'auth/network-request-failed': 'Bağlantı kurulamadı. İnternetinizi kontrol edip yeniden deneyin.',
        }
        setAuthError(messages[error.code] || 'Google ile giriş tamamlanamadı. Yeniden deneyin.')
      })
    }).catch(() => { if(alive){setAuthReady(true);setAuthError('Hesap bağlantısı kurulamadı. Firebase ayarlarını kontrol edin.')} })
    return () => {alive=false;unsubscribe?.()}
  }, [])
  useEffect(() => {
    if (!room || !person || !firebaseReady || !authUser) return
    setWidgetSyncedRoom('')
    const cachedKey=`bizim-home-cache-${room}-${authUser.uid}`
    const cached=readCachedHome(room,authUser.uid)
    if(cached){setData({...initial,...Object.fromEntries(Object.entries(cached).filter(([,value])=>value!=null))});setStartupRoomReady(true)}
    let off
    let cancelled = false
    Promise.all([Promise.resolve(firebaseClient), import('firebase/database')]).then(async ([client, database]) => {
      if (!client.auth || !client.db) return
      if (cancelled) return
      const fields = ['pet', 'members', 'profiles', 'mood', 'reunion', 'activity', 'careLog', 'bucketList', 'memories', 'gameScores', 'houseCare', 'interior', 'roomLayouts', 'gifts', 'shop']
      const startupFields=new Set(),widgetFields=new Set()
      const subscriptions = fields.map(key => database.onValue(database.ref(client.db, `${roomPath(room)}/${key}`), snap => {
        const value = snap.val()
        if(window.ReactNativeWebView && ['pet','members','careLog'].includes(key) && (key === 'careLog' || value)) {
          widgetFields.add(key)
          if(widgetFields.size === 3) setWidgetSyncedRoom(cachedKey)
        }
        if(['pet','interior','roomLayouts','houseCare'].includes(key)){startupFields.add(key);if(startupFields.size===4)setStartupRoomReady(true)}
        if(['pet','members','profiles','careLog','gameScores','houseCare','interior','roomLayouts','shop'].includes(key)){try{const cached=JSON.parse(localStorage.getItem(cachedKey))||{};if(value===null)delete cached[key];else cached[key]=value;localStorage.setItem(cachedKey,JSON.stringify(cached))}catch{}}
        setData(previous => ({ ...previous, [key]: key === 'pet' ? { ...initial.pet, ...value } : key === 'careLog' ? careLogList(value) : value ?? initial[key] }))
      }, () => { localStorage.removeItem(cachedKey);setData(initial); setPerson(''); setToast('Oda erişimin sona erdi.'); }))
      subscriptions.push(database.onValue(database.query(database.ref(client.db, `${roomPath(room)}/messages`), database.orderByChild('at'), database.limitToLast(messageLimit)), snap => setData(previous => ({ ...previous, messages: messageList(snap.val()) }))))
      // Elmas has its own listener: a denied read (rules not yet deployed) must not end room access.
      subscriptions.push(database.onValue(database.ref(client.db, `${roomPath(room)}/elmas`), snap => setData(previous => ({ ...previous, elmas: snap.val() || null })), () => setData(previous => ({ ...previous, elmas: null }))))
      // Custom cat names, also on their own listener so a denied read never ends room access.
      // Kiler: own listener too; a denied read (rules not deployed yet) leaves care working without stock.
      subscriptions.push(database.onValue(database.ref(client.db, `${roomPath(room)}/pantry`), snap => setData(previous => ({ ...previous, pantry: snap.val() })), () => setData(previous => ({ ...previous, pantry: undefined }))))
      subscriptions.push(database.onValue(database.ref(client.db, `${roomPath(room)}/catNames`), snap => setData(previous => ({ ...previous, catNames: snap.val() || null })), () => setData(previous => ({ ...previous, catNames: null }))))
      subscriptions.push(database.onValue(database.ref(client.db, `rooms/${room}/presence`), snap => setOnlineCount(Object.values(snap.val() || {}).filter(v=>v.online).length)))
      off = () => subscriptions.forEach(unsubscribe => unsubscribe())
      if (cancelled) off()
    }).catch(() => {
      if (cancelled) return
      setOnlineCount(0)
      setToast('Oda bağlantısı kurulamadı. İnternetini kontrol edip yenile.')
    })
    return () => { cancelled = true; off?.() }
  }, [room, person, authUser?.uid, messageLimit])
  useEffect(() => {
    if (!room || firebaseReady) return
    const sync = () => { try { const value = JSON.parse(localStorage.getItem(`bizim-data-${room}`)) || initial; setData({ ...initial, ...value, messages: messageList(value.messages), pet: { ...initial.pet, ...(value.pet || {}) }, careLog: careLogList(value.careLog) }) } catch {} }
    sync(); window.addEventListener('storage', sync); return () => window.removeEventListener('storage', sync)
  }, [room])
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t) } }, [toast])

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update); window.addEventListener('offline', update)
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update) }
  }, [])
  const manageMessage = async (message, remove = false) => {
    if (remove && !window.confirm('Bu not silinsin mi?')) return
    const text = remove ? null : window.prompt('Notunu düzenle', message.text)?.trim().slice(0, 300)
    if (!remove && !text) return
    try {
      if (firebaseReady) {
        const [{ db }, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')])
        const target = database.ref(db, `${roomPath(room)}/messages/${message.id}`)
        if (remove) await database.remove(target)
        else await database.update(target, { text })
      } else await commit({ messages: data.messages.flatMap(m => m === message ? remove ? [] : [{ ...m, text }] : [m]) })
    } catch { setToast('Not değiştirilemedi. Yeniden dene.') }
  }
  const sendGift=async input=>{
    if(!online)throw new Error('Hediye göndermek için bağlantı gerekiyor.')
    const uid=authUser?.uid||person,recipient=Object.values(data.members||{}).find(v=>v!==uid)
    const next=prepareGift({...input,uid,recipient,now:Date.now()}),slot=giftSlot(next.at),lane=data.members?.ownerUid===uid?'owner':'partner'
    if(firebaseReady){if(SHOP_INDEX[input.kind]?.gift)await sendShopGift(room,{...input,uid,recipient,lane});else await sendSharedGift(room,{...input,uid,recipient,now:next.at},lane)}
    else{const saved=JSON.parse(localStorage.getItem(`bizim-data-${room}`))||data;const value=prepareGift({...input,uid,recipient,now:next.at},saved.gifts?.[lane]?.[slot]);if(!await commit({...(SHOP_INDEX[input.kind]?.gift?{shop:applyShopPatch(saved.shop,giftStockPatch(saved.shop,input.kind))}:{}),gifts:{...saved.gifts,[lane]:{...saved.gifts?.[lane],[slot]:value}}}))throw new Error('Hediye kaydedilemedi.')}
  }
  const openGift=async gift=>{
    if(!online)throw new Error('Sürprizi açmak için bağlantı gerekiyor.')
    const uid=authUser?.uid||person,slot=String(gift.day%14)
    if(gift.recipient!==uid)throw new Error('Bu sürpriz sana gönderilmemiş.')
    if(firebaseReady)await acknowledgeSharedGift(room,uid,gift)
    else{const saved=JSON.parse(localStorage.getItem(`bizim-data-${room}`))||data,old=saved.gifts?.[gift.lane]?.[slot];if(!old||old.day!==gift.day||old.recipient!==uid)throw new Error('Hediye bulunamadı.');if(!await commit({gifts:{...saved.gifts,[gift.lane]:{...saved.gifts[gift.lane],[slot]:{...old,openedAt:old.openedAt||Date.now()}}}}))throw new Error('Açılma bilgisi kaydedilemedi.')}
  }
  const saveRoomLayout = async (area,layout,baseRevision) => {
    if(firebaseReady&&!navigator.onLine)throw new Error('Çevrimdışısın. Taslağın cihazında saklandı; bağlanınca Kaydet’e dokun.')
    if(firebaseReady){
      const [{db},database]=await Promise.all([Promise.resolve(firebaseClient),import('firebase/database')])
      const result=await database.runTransaction(database.ref(db,`rooms/${room}/roomLayouts/${area}`),old=>{
        if((old?.revision||0)!==baseRevision)return undefined
        return {...layout,revision:baseRevision+1,uid:authUser.uid,at:database.serverTimestamp()}
      },{applyLocally:false})
      if(!result.committed)throw new Error('Partnerin bu odanın düzenini değiştirdi. İptal edip güncel düzeni aç, sonra yeniden dene.')
    }else{
      const saved=JSON.parse(localStorage.getItem(`bizim-data-${room}`))||data
      if((saved.roomLayouts?.[area]?.revision||0)!==baseRevision)throw new Error('Oda düzeni başka bir pencerede değişti. Güncel düzeni yeniden aç.')
      if(!await commit({roomLayouts:{...saved.roomLayouts,[area]:{...layout,revision:baseRevision+1,uid:person,at:Date.now()}}}))throw new Error('Oda kaydedilemedi.')
    }
  }
  const customizeInterior = async (field,value) => {
    const defaults={palette:data.pet.roomStyle==='garden'?'sage':data.pet.roomStyle==='night'?'ink':'linen',floor:'oak',sofa:'olive',layout:'cozy'}
    if(firebaseReady){
      const [{db},database]=await Promise.all([Promise.resolve(firebaseClient),import('firebase/database')])
      await database.runTransaction(database.ref(db,`rooms/${room}/interior`),old=>({...defaults,...old,[field]:value,uid:authUser.uid,at:database.serverTimestamp()}))
    } else if(!await commit({interior:{...defaults,...data.interior,[field]:value,uid:person,at:Date.now()}}))throw new Error('Kaydedilemedi')
  }
  const maintainHouse = async kind => {
    if(firebaseReady&&!navigator.onLine)throw new Error('Bakım için internet bağlantısı gerekiyor.')
    if (!['water','litter'].includes(kind)) return
    // One water / litter portion leaves the Kiler in the same update (rules require both).
    if (!await pantry.check(kind)) throw new Error(kind==='water'?'Su bitti. Kilerden su alalım.':'Kum bitti. Kilerden kum alalım.')
    if (firebaseReady) {
      const [{ db }, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')])
      const freshPantry = pantry.ready ? (await database.get(database.ref(db, `rooms/${room}/pantry`))).val() : null
      await database.update(database.ref(db, `rooms/${room}`), {[`houseCare/${kind}`]:{at:database.serverTimestamp(),uid:authUser.uid},...pantry.careUse(freshPantry,kind,database.serverTimestamp())})
    } else if (!await commit({houseCare:{...data.houseCare,[kind]:{at:Date.now(),uid:person}},...(pantry.ready?{pantry:applyRoomPatch({pantry:latestData.current.pantry},pantry.careUse(latestData.current.pantry,kind,Date.now())).pantry}:{})})) throw new Error('Bakım kaydedilemedi')
    playSound(kind)
  }
  const scoreIdentity=authUser?.uid||person
  const pendingKey=scoreQueueKey(room,scoreIdentity)
  const writeGameScore=async(game,difficulty,score)=>{
    const [{db},database]=await Promise.all([Promise.resolve(firebaseClient),import('firebase/database')])
    return database.runTransaction(database.ref(db,`rooms/${room}/gameScores/${game}/${difficulty}/${authUser.uid}`),old=>old&&old.score>=score?undefined:{score,at:database.serverTimestamp()},{applyLocally:false})
  }
  const syncScores=async()=>{
    if(!firebaseReady||!online||!authUser||!room||!Object.values(data.members||{}).includes(authUser.uid)||syncingScores.current)return
    syncingScores.current=true;setSyncMessage('Skorlar eşitleniyor…')
    try{for(const entry of readScoreQueue(localStorage,pendingKey)){await writeGameScore(entry.game,entry.difficulty,entry.score);acknowledgeScore(localStorage,pendingKey,entry)}setSyncMessage('Skorlar eşitlendi.')}catch{setSyncMessage('Skorlar cihazında saklı. Bağlantıyı kontrol edip tekrar dene.')}finally{setPendingScores(readScoreQueue(localStorage,pendingKey).length);syncingScores.current=false}
  }
  useEffect(()=>{setPendingScores(readScoreQueue(localStorage,pendingKey).length);if(online)syncScores()},[online,pendingKey,data.members?.ownerUid,data.members?.partnerUid])
  const saveGameScore = async (game,difficulty,score) => {
    const uid=scoreIdentity,entry={game,difficulty,score}
    if(firebaseReady){
      queueScore(localStorage,pendingKey,entry);setPendingScores(readScoreQueue(localStorage,pendingKey).length)
      if(!navigator.onLine)return {queued:true}
      try{await writeGameScore(game,difficulty,score);acknowledgeScore(localStorage,pendingKey,entry);setPendingScores(readScoreQueue(localStorage,pendingKey).length);return {queued:false}}catch{return {queued:true}}
    }
    const scores=structuredClone(data.gameScores||{});scores[game]||={};scores[game][difficulty]||={}
    if((scores[game][difficulty][uid]?.score??-1)<score)scores[game][difficulty][uid]={score,at:Date.now()}
    if(!await commit({gameScores:scores}))throw new Error('Skor kaydedilemedi')
    return {queued:false}
  }
  const saveMemory = async item => {
    const uid = authUser?.uid || person
    if (firebaseReady) {
      const [{ db }, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')])
      const current = (await database.get(database.ref(db, `${roomPath(room)}/memories`))).val() || {}
      const slot = Array.from({length:20},(_,i)=>String(i)).find(key=>!current[key])
      if (!slot) throw new Error('Albüm dolu. Yeni anı için eski bir fotoğrafını silebilirsin.')
      await database.set(database.ref(db, `${roomPath(room)}/memories/${slot}`), {...item,uid,at:database.serverTimestamp()})
    } else {
      const current = data.memories || {}, slot = Array.from({length:20},(_,i)=>String(i)).find(key=>!current[key])
      if(!slot)throw new Error('Albüm dolu.')
      if(!await commit({memories:{...current,[slot]:{...item,uid,at:Date.now()}}}))throw new Error('Anı kaydedilemedi.')
    }
  }
  const deleteMemory = async id => {
    if(firebaseReady){const [{db},database]=await Promise.all([Promise.resolve(firebaseClient),import('firebase/database')]);await database.remove(database.ref(db,`${roomPath(room)}/memories/${id}`))}
    else {const next={...data.memories};delete next[id];await commit({memories:next})}
  }
  const accountAction = async action => {
    if(!firebaseReady){localStorage.removeItem('bizim-room');localStorage.removeItem('bizim-person');setRoom('');setPerson('');history.replaceState({},'',location.pathname);return}
    if(import.meta.env.VITE_BACKEND_ENABLED !== 'true')throw new Error('Hesap yönetimi hizmeti henüz yayınlanmadı. Şimdilik çıkış yapabilirsin.')
    const [{getFunctions,httpsCallable,connectFunctionsEmulator},{getApp}]=await Promise.all([import('firebase/functions'),import('firebase/app')])
    const backend=getFunctions(getApp(),'europe-west1')
    if(import.meta.env.VITE_USE_FIREBASE_EMULATORS==='true')connectFunctionsEmulator(backend,'127.0.0.1',Number(import.meta.env.VITE_FUNCTIONS_EMULATOR_PORT||5001))
    try {await httpsCallable(backend,action)({room,confirm:action==='deleteMyAccount'?'DELETE_ACCOUNT':'DELETE_ROOM'})}
    catch(error){throw new Error(error.code==='functions/failed-precondition'?'Güvenlik için çıkış yapıp yeniden giriş yap ve işlemi tekrar dene.':'İşlem tamamlanamadı. Bağlantını kontrol edip tekrar dene.')}
    if(action==='deleteMyAccount'){const client=await Promise.resolve(firebaseClient);await client.signOut(client.auth)}
    localStorage.removeItem('bizim-room');localStorage.removeItem('bizim-person');setRoom('');setPerson('');setData(initial);history.replaceState({},'',location.pathname)
  }
  const dayKey = sharedDayKey(now)
  const ownAnswer = data.dailyAnswers?.[dayKey]?.[authUser?.uid]
  useEffect(() => {
    if (!firebaseReady || !room || !authUser || !person) return
    let cancelled = false; const offs = []
    Promise.all([Promise.resolve(firebaseClient), import('firebase/database')]).then(([{ db }, database]) => {
      if (cancelled) return
      const uids = [authUser.uid, ...(ownAnswer ? Object.values(data.members || {}).filter(uid => uid !== authUser.uid) : [])]
      uids.forEach(uid => offs.push(database.onValue(database.ref(db, `${roomPath(room)}/dailyAnswers/${answerSlot(now)}/${uid}`), snap => {
        setData(previous => ({ ...previous, dailyAnswers: { ...previous.dailyAnswers, [dayKey]: { ...previous.dailyAnswers?.[dayKey], [uid]: snap.val()?.at && sharedDayKey(snap.val().at) === dayKey ? snap.val() : null } } }))
      }, () => setToast('Cevaplara erişilemiyor. Oda üyeliğini kontrol et.'))))
      if (data.members?.ownerUid === authUser.uid) offs.push(database.onValue(database.ref(db, `${roomPath(room)}/joinRequests`), snap => setJoinRequests(snap.val() || {})))
    })
    return () => { cancelled = true; offs.forEach(off => off()) }
  }, [room, person, authUser?.uid, dayKey, Boolean(ownAnswer), data.members?.ownerUid, data.members?.partnerUid])
  const approvePartner = async uid => {
    try {
      const [{ db }, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')])
      await database.set(database.ref(db, `${roomPath(room)}/members/partnerUid`), uid)
      await database.remove(database.ref(db, `${roomPath(room)}/joinRequests`))
      setToast('Katılım onaylandı. Partnerin birkaç saniye içinde evde olacak.')
    } catch { setToast('İstek süresi dolmuş veya oda dolu olabilir.') }
  }
  const dismissRequest = async () => {
    try {
      const [{ db }, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')])
      await database.remove(database.ref(db, `${roomPath(room)}/joinRequests`))
    } catch { setToast('İstek kaldırılamadı.') }
  }
  const revokePartner = async () => {
    if (!window.confirm('Partnerin oda erişimi kaldırılsın mı?')) return
    try {
      const [{ db }, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')])
      await database.update(database.ref(db, roomPath(room)), { 'members/partnerUid': null, joinRequests: null })
      setToast('Partner erişimi kaldırıldı.')
    } catch { setToast('Erişim kaldırılamadı.') }
  }
  const commit = async (patch) => {
    const merged = mergeRoomPatch(latestData.current, patch)
    latestData.current = merged
    setData(merged)
    if (firebaseReady && room) {
      try {
        const [{ db }, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')])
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
        const [{ db }, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')])
        await database.update(database.ref(db, roomPath(room)), {
          [`dailyAnswers/${answerSlot(Date.now())}/${authUser.uid}`]: { name: person, answer, at: database.serverTimestamp() },
          [`answerTimes/${authUser.uid}`]: database.serverTimestamp(),
        })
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
        const [{ db }, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')])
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
      const [{ db }, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')])
      const logRef = database.ref(db, `${roomPath(room)}/careLog/${event.id}`)
      await database.set(logRef, event)
      // The room listener supplies the log; do not append the same event twice.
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
        const [client, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')])
        await database.update(database.ref(client.db), { [`userRooms/${client.auth.currentUser.uid}`]: id, [roomPath(id)]: { ...initial, pet: { ...initial.pet, updatedAt: Date.now() }, members: { ownerUid: client.auth.currentUser.uid }, profiles: { [client.auth.currentUser.uid]: { name: name.trim() } } } })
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
        const [{ db }, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')])
        await claimRoomMembership(database, db, room, authUser, name.trim())
        rememberUserRoom(database, db, room, authUser.uid).catch(() => {})
      }
      finishJoin(name.trim())
    } catch (error) {
      if (error.message === 'APPROVAL_PENDING') setJoinWaiting(true)
      setToast(error.message === 'APPROVAL_PENDING' ? 'İsteğin gönderildi. Partnerin onaylayınca eve kendiliğinden gireceksin.' : 'Odaya katılınamadı. Kod yanlış olabilir veya oda iki kişiyle doludur.')
    } finally { setBusy(false) }
  }
  const finishJoin = displayName => { setJoinWaiting(false); localStorage.setItem('bizim-person', displayName); localStorage.setItem('bizim-theme', theme); localStorage.setItem('bizim-room', room); setPerson(displayName); history.replaceState({}, '', `?room=${room}`) }
  // After a join request the owner approves on their phone; keep retrying quietly so the partner does not have to tap again.
  useEffect(() => {
    if (!joinWaiting || !room || person || !firebaseReady || !authUser || !name.trim()) return
    let stopped = false
    const tick = async () => {
      try {
        const [{ db }, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')])
        await database.set(database.ref(db, `${roomPath(room)}/profiles/${authUser.uid}`), { name: name.trim().slice(0, 24) })
        if (stopped || !await isRoomMember(database, db, room, authUser.uid) || stopped) return
        rememberUserRoom(database, db, room, authUser.uid).catch(() => {})
        finishJoin(name.trim()); setToast('Partnerin onayladı. Hoş geldin! 💛')
      } catch {}
    }
    let timer
    const poll = async () => { await tick(); if (!stopped) timer = setTimeout(poll, 2500) }
    timer = setTimeout(poll, 2500)
    return () => { stopped = true; clearTimeout(timer) }
  }, [joinWaiting, room, person, authUser?.uid, name])
  const copyLink = async () => {
    const invite = new URL('/', location.origin)
    invite.searchParams.set('room', room)
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(invite.href)
      else throw new Error('Clipboard API unavailable')
      setToast('Davet bağlantısı kopyalandı!')
    } catch {
      const field = document.createElement('textarea')
      field.value = invite.href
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
  const shopAction=async(itemId,use=false)=>{try{if(!online)throw new Error('Mağaza işlemleri için bağlantı gerekiyor.');const uid=authUser?.uid||person;if(firebaseReady){if(use)await useShopTreat(room,{itemId,uid});else await buyShopItem(room,data,{itemId,uid})}else{const saved=JSON.parse(localStorage.getItem(`bizim-data-${room}`))||data,at=Date.now(),patch=use?treatPatch(saved.shop,{itemId,uid,at}):purchasePatch(saved,saved.shop,{itemId,uid,now:at,at});if(!await commit({shop:applyShopPatch(saved.shop,patch)}))throw new Error('Kaydedilemedi.')}setToast(use?'İkram verildi 🐟':'Satın alma kaydedildi 🐾')}catch(e){setToast(e.message||'İşlem tamamlanamadı.');throw e}}
  const elmasAction=async(kind,arg)=>{try{if(!online)throw new Error('Elmas işlemleri için bağlantı gerekiyor.');await runElmasAction(kind,arg,{firebaseReady,room,uid:authUser?.uid||person,data,commit});setToast({pack:'Elmaslar kesene eklendi 💎',exchange:'Pati Parası bakiyene eklendi 🐾',pass:'Pass etkinleşti ✨',claim:'Günlük ödül alındı 🎁'}[kind])}catch(e){setToast(e.message||'İşlem tamamlanamadı.');throw e}}
  const shopGift=async kind=>{try{await sendGift({kind,note:''});setToast('Sürpriz gönderildi 💌')}catch(e){setToast(e.message||'Hediye gönderilemedi.');throw e}}
  const cats=useCats({data,firebaseReady,room,uid:authUser?.uid||person,online,commit,setToast,goHome:()=>{setTab('ev');setHomeSection('room');window.scrollTo({top:0})},goCats:()=>{setTab('kediler');window.scrollTo({top:0})}})
  const pantry=usePantry({data,firebaseReady,room,uid:authUser?.uid||person,online,commit,setToast,petName,member:!firebaseReady||Object.values(data.members||{}).includes(authUser?.uid)})
  const character=useCharacters({firebaseReady,room,uid:firebaseReady?(authUser?.uid||''):person,person,members:data.members,member:!firebaseReady||Object.values(data.members||{}).includes(authUser?.uid),shared:!!sharedMode,setToast,goHome:()=>{setTab('ev');setHomeSection('room');window.scrollTo({top:0})}})
  const presentedPet=useMemo(()=>({...data.pet,name:petName}),[data.pet,petName])
  const needValue = (prop) => {
    return Math.min(100,calculateNeed(data.pet, prop, now)+(prop==='joy'?treatJoyBonus(data.shop,now)+pantryJoyBonus(data.pantry,now):0))
  }
  const act = async (a) => {
    const until = careReadyAt(data.pet,a.id)
    if (!online&&firebaseReady){setToast('Bakım için internet bağlantısı gerekiyor. Oyunları çevrimdışı oynayabilirsin.');return false}
    if (until > now) return false
    if (a.id === 'feed' && !await pantry.check('food')) return false
    const verb = { feed: 'besledi', pet: 'okşadı', play: 'oynattı', sleep: 'dinlendirdi' }[a.id]
    let nextPet = careForPet(data.pet, a.id, now)
    if (!nextPet) return
    const activity = { text: `${person || 'Sen'} kediyi ${verb}!`, actorUid: authUser?.uid || null, at: now }
    if (firebaseReady && room) {
      try {
        const [{ db }, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')])
        const petRef = database.ref(db, `${roomPath(room)}/pet`)
        // The rules compare the previous version and validate pet + log together.
        // Retry a conflicting update from the partner using a fresh snapshot.
        let saved = false
        for (let attempt = 0; attempt < 3 && !saved; attempt++) {
          const [current, freshPantry] = await Promise.all([database.get(petRef).then(s => s.val()), a.id === 'feed' && pantry.ready ? database.get(database.ref(db, `${roomPath(room)}/pantry`)).then(s => s.val()) : null])
          let pantryUse = {}
          try { pantryUse = a.id === 'feed' ? pantry.careUse(freshPantry, 'food', database.serverTimestamp()) : {} } catch (error) { if (error?.pantryEmpty) { pantry.empty('food'); return false } throw error }
          nextPet = careForPet(current, a.id, Date.now())
          if (!nextPet) { setToast('Bu bakım az önce yapıldı; kedin biraz dinlensin.'); return false }
          nextPet.lastActor = authUser.uid
          const event = { id: String(nextPet.careCount), actorUid: authUser.uid, actor: person, action: a.id, at: nextPet.updatedAt }
          try {
            await database.update(database.ref(db, roomPath(room)), { pet: nextPet, [`careLog/${event.id}`]: event, activity: { ...activity, at: nextPet.updatedAt }, ...pantryUse })
            saved = true
          } catch (error) { if (attempt === 2) throw error }
        }
        setData(previous => ({ ...previous, pet: nextPet, activity }))
      } catch { setToast('Bakım eşitlenemedi. İnternet bağlantını kontrol et.'); return }
    } else { let pantryPatch = {}; try { pantryPatch = a.id === 'feed' ? { pantry: applyRoomPatch({ pantry: latestData.current.pantry }, pantry.careUse(latestData.current.pantry, 'food', now)).pantry } : {} } catch (error) { if (error?.pantryEmpty) { pantry.empty('food'); return false } throw error } if (!await commit({ pet: nextPet, activity, ...pantryPatch })) return }
    try { if (!firebaseReady) await appendCareEvent({ id: String(nextPet.careCount), actorUid: authUser?.uid || null, actor: person || 'Sen', action: a.id, at: nextPet.updatedAt }) }
    catch { setToast('Bakım yapıldı ancak analiz kaydı eşitlenemedi.'); return }
    setMoments([{ id: now, icon: a.id === 'feed' ? '⭐' : '💗', left: `${40 + Math.random() * 28}%` }, ...moments].slice(0, 4))
    setTimeout(() => setMoments(v => v.filter(x => x.id !== now)), 1500)
    playSound(a.id)
    setToast(`Kediyi ${{ feed: 'besledin', pet: 'okşadın', play: 'oynattın', sleep: 'dinlendirdin' }[a.id]} 💛`)
    return true
  }
  const saveMood = async (value) => {
    const key = authUser?.uid || person || 'Sen'
    const entry = { name: person || 'Sen', value, at: now }
    if (firebaseReady && room) {
      try { const [{ db }, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')]); await database.set(database.ref(db, `${roomPath(room)}/mood/${authUser.uid}`), entry); setData(previous => ({ ...previous, mood: { ...(previous.mood || {}), [key]: entry } })) }
      catch { setToast('Ruh hâli kaydedilemedi.'); return }
    } else if (!await commit({ mood: { ...(data.mood || {}), [key]: entry } })) return
    setMood(value); setToast('Bugünkü ruh hâlin paylaşıldı')
  }
  const [widgetRestUntil, setWidgetRestUntil] = useState(0)
  const widgetPayload = useRef('')
  const widgetMinute = Math.floor(now / 60000)
  const {pet: widgetPet, members: widgetMembers, careLog: widgetCareLog, catNames: widgetCatNames} = data
  const reminderInHome = Boolean(room && person && (!firebaseReady ||
    (authUser && [widgetMembers?.ownerUid, widgetMembers?.partnerUid].includes(authUser.uid))))
  useEffect(() => {
    if (authReady && !roomRestorePending) {
      window.ReactNativeWebView?.postMessage(`bizim-visit-reminder:${reminderInHome ? 'enter' : 'leave'}`)
    }
  }, [authReady, roomRestorePending, reminderInHome, room])
  useEffect(() => {
    const bridge = window.ReactNativeWebView
    if (!bridge?.postMessage || !authReady || roomRestorePending) return
    const signedIn = Boolean(room && person && (!firebaseReady || authUser))
    let payload = {type: 'bizim-widget', version: 1, clear: true}
    if (signedIn) {
      if (firebaseReady && (!online || widgetSyncedRoom !== `bizim-home-cache-${room}-${authUser.uid}` || !Object.values(widgetMembers || {}).includes(authUser.uid))) return
      payload = {type: 'bizim-widget', version: 1, summary: widgetSummary({
        pet: widgetPet, members: widgetMembers, careLog: widgetCareLog, catNames: widgetCatNames,
      }, Date.now(), widgetRestUntil)}
    }
    const serialized = JSON.stringify(payload)
    if (serialized === widgetPayload.current) return
    widgetPayload.current = serialized
    bridge.postMessage(serialized)
  }, [widgetMinute, widgetRestUntil, widgetPet, widgetMembers, widgetCareLog, widgetCatNames, room, person, authReady, authUser, roomRestorePending, widgetSyncedRoom, online])
  const todayKey = sharedDayKey(now)
  const selectedMoodEntry = Object.values(data.mood || {}).find(item => item?.name === person && (!item?.at || sharedDayKey(item.at) === todayKey))
  const selectedMood = selectedMoodEntry?.value || data.mood?.[person]
  const saveReunion = async (e) => { e.preventDefault(); if (await commit({ reunion })) setToast('Kavuşma tarihi kaydedildi') }
  const updatePetField = async (key, value) => {
    try {
      if (firebaseReady) {
        const [{ db }, database] = await Promise.all([Promise.resolve(firebaseClient), import('firebase/database')])
        await database.set(database.ref(db, `${roomPath(room)}/pet/${key}`), value)
      } else {
        const saved = JSON.parse(localStorage.getItem(`bizim-data-${room}`)) || data
        localStorage.setItem(`bizim-data-${room}`, JSON.stringify({ ...saved, pet: { ...saved.pet, [key]: value } }))
      }
      setData(previous => ({ ...previous, pet: { ...previous.pet, [key]: value } }))
      return true
    } catch { setToast('Değişiklik kaydedilemedi. Yeniden dene.'); return false }
  }
  const savePetName = async (event) => {
    event.preventDefault()
    if (selectedCat(data.pet) !== FREE_CAT) { try { await cats.rename(selectedCat(data.pet), petNameDraft); setEditingPetName(false) } catch {} return }
    const nextName = petNameDraft.trim().slice(0, 18)
    if (!nextName) return
    if (await updatePetField('name', nextName)) { setEditingPetName(false); setToast(`${nextName} artık bizim kedimizin adı 💛`) }
  }
  const submitAuth = async (event) => {
    event.preventDefault()
    setBusy(true); setAuthError(''); setAuthNotice('')
    try {
      const client = await Promise.resolve(firebaseClient)
      if (authMode === 'register') await client.createUserWithEmailAndPassword(client.auth, email.trim(), password)
      else await client.signInWithEmailAndPassword(client.auth, email.trim(), password)
    } catch (error) {
      const messages = {
        'auth/email-already-in-use': 'İşlem tamamlanamadı. Bilgilerini kontrol et veya şifre sıfırlamayı dene.',
        'auth/invalid-email': 'Geçerli bir e-posta adresi yazın.',
        'auth/invalid-credential': 'E-posta veya şifre doğru değil. Şifreni unuttuysan sıfırlayabilirsin.',
        'auth/user-not-found': 'E-posta veya şifre doğru değil. Şifreni unuttuysan sıfırlayabilirsin.',
        'auth/wrong-password': 'E-posta veya şifre doğru değil. Şifreni unuttuysan sıfırlayabilirsin.',
        'auth/weak-password': 'Şifreniz en az 6 karakter olmalı.',
        'auth/too-many-requests': 'Çok fazla deneme yapıldı. Biraz sonra tekrar deneyin.',
        'auth/network-request-failed': 'Bağlantı kurulamadı. İnternetinizi kontrol edin.',
      }
      setAuthError(messages[error.code] || 'Şu an giriş yapılamadı. Biraz sonra tekrar dene.')
    } finally { setBusy(false) }
  }
  const signInWithGoogle = async () => {
    setBusy(true); setAuthError(''); setAuthNotice('')
    try {
      const client = await Promise.resolve(firebaseClient)
      const provider = new client.GoogleAuthProvider()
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
        await worker.register('/sw.js', {updateViaCache:'none'})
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
    try { const client = await Promise.resolve(firebaseClient); await client.sendPasswordResetEmail(client.auth, email.trim()); setAuthNotice('Hesap uygunsa şifre sıfırlama bağlantısı gönderilecek.') }
    catch { setAuthNotice('Hesap uygunsa şifre sıfırlama bağlantısı gönderilecek.') }
    finally { setBusy(false) }
  }
  const logout = async () => {
    try { const client = await Promise.resolve(firebaseClient); await client.signOut(client.auth); localStorage.removeItem('bizim-room'); localStorage.removeItem('bizim-person'); setRoom(''); setPerson(''); setData(initial); history.replaceState({}, '', location.pathname) }
    catch { setToast('Çıkış yapılamadı. Tekrar deneyin.') }
  }
  const addBucketItem = (item) => mutateBucketList(list => [item, ...list].slice(0, 100))
  const toggleBucketItem = (id) => mutateBucketList(list => list.map(item => item.id === id ? { ...item, done: !item.done, doneAt: item.done ? null : now } : item))
  const statuses = useMemo(() => {
    const values = [needValue('hunger'), needValue('joy'), needValue('energy')]
    return values
  }, [data.pet, now])
  const statusText = statuses[0] < 30 ? 'Biraz acıktı' : statuses[1] < 30 ? 'Sevgi bekliyor' : statuses[2] < 30 ? 'Dinlenme zamanı' : 'Çok mutlu hissediyor'
  const petMood = statuses[0] < 30 ? 'hungry' : statuses[1] < 30 ? 'lonely' : statuses[2] < 30 ? 'sleepy' : 'happy'
  const petCharacterTap = () => {
    const action = actions.find(item => item.id === 'pet')
    const wait = Math.max(0, careReadyAt(data.pet,'pet') - Date.now())
    if (wait) { setToast(`${petName} biraz dinleniyor · ${fmt(wait)}`); return false }
    return act(action)
  }

  const personalHome=!!character.own&&!sharedMode
  const performPersonalCare=async kind=>{
    if(kind==='feed')return act(actions.find(action=>action.id==='feed'))
    if(kind==='pet')return petCharacterTap()
    const due=kind==='water'?waterNeedsChanging(data.houseCare?.water,Date.now()):litterNeedsCleaning(data.houseCare?.litter,Date.now())
    if(!due){setToast(kind==='water'?'Su zaten taze.':'Kum kabı zaten temiz.');return false}
    await maintainHouse(kind)
    setToast(kind==='water'?'Su kabı tazelendi.':'Kum kabı temizlendi.')
    return true
  }
  const requestCare=async id=>{if(id==='play'){setTab('oyunlar');return false}setHomeSection('room');if(personalHome&&['feed','pet'].includes(id)){setTravelRequest({id:Date.now(),target:id==='feed'?'feed':petRoom,action:id});return false}if(personalHome&&id==='sleep')return act(actions.find(a=>a.id===id));if(id==='feed'||id==='sleep'){const target=id==='feed'?'feed':'sleep';if(petRoom!==target){setToast((sharedMode||personalHome)?(id==='feed'?'Mama kabına gidiyorsun.':'Yatak odasına gidiyorsun.'):(id==='feed'?`${petName} mutfağa, mama kabına gidiyor.`:`${petName} yatak odasına gidiyor.`));setTravelRequest({id:Date.now(),target,action:id});return false}}return act(actions.find(a=>a.id===id))}
  const todayList=todayItems({data,now,uid:authUser?.uid||person,person,petName,needs:{hunger:needValue('hunger'),joy:needValue('joy'),energy:needValue('energy')},unread:chatState.unread})
  const runToday=async item=>{if(item.kind==='care')return requestCare(item.care);if(item.kind==='house'){if(personalHome){setHomeSection('room');setTravelRequest({id:Date.now(),target:item.care==='water'?'feed':'bath',action:item.care});return}try{await maintainHouse(item.care);setToast(item.care==='water'?'Su kabı tazelendi.':'Kum kabı temizlendi.')}catch(e){setToast(e.message||'Bakım kaydedilemedi.')}return}if(item.kind==='notes'||item.kind==='question'){setTab(item.kind==='notes'?'notlar':'biz');window.scrollTo({top:0});return}if(item.kind==='reward')return elmasAction('claim').catch(()=>{})}
  useStartupData({pending:firebaseReady&&!authReady,onboarding:roomRestorePending||!room||!person||(firebaseReady&&!authUser),ready:!firebaseReady||startupRoomReady})
  if (firebaseReady && !authReady) return <AccountLoading key="auth" label="Hesabın yükleniyor…"/>
  if (firebaseReady && roomRestorePending) return <AccountLoading key="room" label="Odan aranıyor…"/>
  if (firebaseReady && !authUser) return <AuthGate invite={Boolean(room)} mode={authMode} setMode={value => { setAuthMode(value); setAuthError(''); setAuthNotice('') }} email={email} setEmail={setEmail} password={password} setPassword={setPassword} busy={busy} error={authError} notice={authNotice} onSubmit={submitAuth} onGoogleSignIn={signInWithGoogle} onForgotPassword={resetPassword}/>

  if (!room || !person) return <><main className="welcome-page"><div className="welcome-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="welcome-cat"><img src="/brand/misket.png" alt="Oyundaki Misket" width="260" height="260"/></div><span className="float-heart">♥</span><span className="float-star">✦</span><span className="art-caption">İki insan, bir pati.<br/>Birlikte kurulan bir ev.</span></div><section className="welcome-card"><div className="brand-mark"><PawPrint size={18}/></div><span className="eyebrow">UZAKLAR YAKIN OLSUN</span><h1>Bizim Kedimiz</h1><p>Birlikte büyüttüğünüz minicik bir dünya.<br/>İsmini seç, odanı kur ve sevginizi paylaş.</p><form onSubmit={room ? joinRoom : createRoom}><label htmlFor="name">Sana nasıl seslenelim?</label><input id="name" value={name} onChange={e => setName(e.target.value)} placeholder="İsmini yaz" required maxLength={24}/><label>Renk teman</label><ThemePicker value={theme} onChange={id=>{applyTheme(id);setTheme(id)}}/>{character.onboarding}{room ? <button className="primary-button full" disabled={busy}>{busy ? 'Bağlanıyor…' : joinWaiting ? 'Partnerinin onayı bekleniyor…' : `Odaya katıl · ${room}`}<Heart size={17}/></button> : <button className="primary-button full" disabled={busy}>{busy ? 'Odan hazırlanıyor…' : 'Ortak oda oluştur'}<Heart size={17}/></button>}</form>{joinWaiting && <p className="auth-notice" role="status">İsteğin gönderildi. Oda sahibi onayladığında ev otomatik açılacak.</p>}{!room && <form onSubmit={e => { e.preventDefault(); const code = normalizeRoomCode(inviteCode.trim()); if (!code) { setToast("Geçerli bir oda kodu yaz."); return }; setRoom(code) }}><label htmlFor="invite-code">Davet kodun var mı?</label><input id="invite-code" value={inviteCode} onChange={e => setInviteCode(e.target.value.toUpperCase())} maxLength={10} placeholder="Oda kodu"/><button className="text-button">Kodla katıl</button></form>}{room && <button className="text-button" onClick={() => { setJoinWaiting(false); setRoom(''); history.replaceState({}, '', location.pathname) }}>Yeni oda oluştur</button>}{firebaseReady && <div className="account-note">Hesabınla giriş yaptın · {authUser.email}<button type="button" onClick={logout}><LogOut size={14}/> Çıkış yap</button></div>}{!firebaseReady && <div className="account-note">Hesap girişi Firebase ayarlandığında etkinleşir. Şimdilik ücretsiz demo olarak kullanabilirsin.</div>}<div className="welcome-foot"><span className="online-dot"/> Ücretsiz ve sadece size özel <span>·</span> {firebaseReady ? 'Canlı senkronizasyon hazır' : 'Demo modu'}</div></section></main>{character.ui}{toast && <div className="toast" role="status"><span className="toast-heart">♥</span>{toast}</div>}</>

  if(tab==='notlar')chatVisited.current=true
  const dailyContent=<div className="daily-space"><section className="reunion-card"><div className="reunion-icon"><CalendarDays size={20}/></div><div className="reunion-copy"><span className="eyebrow">BİR SONRAKİ KAVUŞMA</span>{data.reunion ? <><h3>{new Date(data.reunion).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</h3><p>{Math.max(0, Math.ceil((new Date(data.reunion).getTime() - now) / 86400000))} gün kaldı. Her gün biraz daha yakın.</p></> : <><h3>O güzel günü belirleyin</h3><p>Birlikte olacak tarihe geri sayım başlatın.</p></>}</div><form className="date-form" onSubmit={saveReunion}><input aria-label="Kavuşma tarihi" type="date" value={reunion || data.reunion || ''} onChange={e => setReunion(e.target.value)}/><button aria-label="Tarihi kaydet"><Check size={16}/></button></form></section><section className="mood-card"><div className="mood-heading"><span className="eyebrow">KÜÇÜK BİR YOKLAMA</span><h3>Bugün nasıl hissediyorsun?</h3><p>Birbirinizin gününe minicik bir pencere açın.</p></div><div className="moods">{[['Mutlu','☀️'],['Yorgun','😮‍💨'],['Özlem dolu','💌'],['Huzurlu','☁️'],['Heyecanlı','🤩'],['Endişeli','😟'],['Şakacı','😜'],['Keyifsiz','🌧️']].map(([x,em]) => <button className={selectedMood === x ? 'mood-option chosen' : 'mood-option'} key={x} onClick={() => saveMood(x)}><span>{em}</span>{x}</button>)}</div>{Object.entries(data.mood || {}).filter(([k, v]) => k !== (authUser?.uid || person) && (v?.name || k) !== person && (!v?.at || sharedDayKey(v.at) === sharedDayKey(now))).map(([k, v]) => <div className="partner-mood" key={k}><span className="online-dot"/>{v?.name || k} bugün <b>{(v?.value || v).toLocaleLowerCase()}</b> hissediyor</div>)}</section><section className="activity-card"><span className="activity-icon"><Activity size={17}/></span><div><span className="eyebrow">SON HAREKET</span><p>{data.activity?.text || `İlk anınızı birlikte yaratın. ${petName} sizi bekliyor!`}</p></div>{data.activity && <span className="activity-time">{elapsedLabel(data.activity.at, now)}</span>}</section></div>

  return <div className={`app-shell ${tab==='ev'&&homeSection==='room'?'cozy-game-mode':''} ${sharedMode?'shared-home-mode':''}`} ><header className="topbar"><a className="brand" href="#ev" onClick={()=>setTab("ev")}><span className="brand-icon"><PawPrint size={18}/></span><span><>bizim<span className="brand-highlight">kedimiz</span></></span></a>{!(sharedMode&&tab==='ev')&&chatState.partner&&(()=>{const who=data.profiles?.[chatState.partner]?.name||'Partnerin',seen=chatState.label.startsWith('Son görülme '),full=`${who} · ${seen?`${chatState.label.slice(12)} görüldü`:chatState.label}`;return <span className={`partner-presence ${chatState.online?'online':''}`} title={full}><i/><span className="presence-short" aria-hidden="true"><b>{who}</b>{seen?chatState.label.slice(12).replace(/ önce$/,'').replace(/^az$/,'az önce'):chatState.online?'şimdi':''}</span><span className="presence-full">{full}</span></span>})()}<div className="room-pill"><span className={firebaseReady && onlineCount > 1 ? 'online-dot' : 'offline-dot'}/> <span>{firebaseReady ? (onlineCount > 1 ? 'İkiniz de buradasınız' : 'Partnerin bekleniyor') : 'Demo oda'}</span><span className="pill-sep">·</span><span className="room-code">{room}</span><button aria-label="Davet bağlantısını kopyala" onClick={copyLink}><Copy size={14}/></button></div><div className="profile-menu" ref={profileMenu}><button className="profile-chip" aria-expanded={profileOpen} aria-controls="profile-popover" onClick={()=>setProfileOpen(v=>!v)} aria-label="Profil menüsünü aç" title={person}><span className="avatar" style={{ background: palette }}>{character.portrait?.(30)||person.slice(0,1).toUpperCase()}</span><span>{person}</span>{firebaseReady ? <LogOut size={14}/> : <ChevronDown size={14}/>}</button>{profileOpen&&<div id="profile-popover" className="profile-popover"><b>{person}</b><PassBadge elmas={data.elmas} members={data.members} uid={authUser?.uid||person} now={now}/><button className="profile-character" onClick={()=>{setProfileOpen(false);character.open()}}>Karakterim</button>{[['account','Hesabım'],['appearance','Tema/Görünüm'],['room','Oda yönetimi']].map(([id,label])=><button key={id} onClick={()=>{setTab('ayarlar');setMoreSection(id);setProfileOpen(false)}}>{label}</button>)}</div>}</div></header>
    <div className="layout"><aside className="sidebar"><div className="side-label">BİZİM ALANIMIZ</div><button onClick={()=>setTab("magaza")} className={tab==='magaza'?'nav-item active':'nav-item'}><Storefront size={18}/>Mağaza</button><button onClick={()=>setTab("oyunlar")} className={tab === "oyunlar" ? "nav-item active" : "nav-item"}>🎮 Oyunlar ve oda</button><button onClick={() => setTab('ev')} className={tab === 'ev' ? 'nav-item active' : 'nav-item'}><Cat size={18}/>Kedimiz</button><button onClick={() => setTab('notlar')} className={tab === 'notlar' ? 'nav-item active' : 'nav-item'}><MessageCircle size={18}/>Notlarımız<span className="nav-count">{data.messages?.length || 0}</span></button><button onClick={() => setTab('analiz')} className={tab === 'analiz' ? 'nav-item active' : 'nav-item'}><ChartNoAxesColumnIncreasing size={18}/>Analiz</button><button onClick={() => setTab('biz')} className={tab === 'biz' ? 'nav-item active' : 'nav-item'}><Heart size={18}/>Bizim hikâyemiz</button><button onClick={() => setTab("anilar")} className={tab === "anilar" ? "nav-item active" : "nav-item"}><Heart size={18}/>Anı albümü</button><button onClick={() => setTab("ayarlar")} className={tab === "ayarlar" ? "nav-item active" : "nav-item"}><Settings2 size={18}/>Ayarlar</button><div className="sidebar-bottom"><div className="mini-note"><div className="note-spark">✦</div><p>“Mesafeler sadece ne kadar çok özlediğimizi gösterir.”</p><span>— sizin küçük evreniniz</span></div>{!firebaseReady && <button onClick={() => { if (window.confirm('Bu tarayıcıdaki tüm demo notları ve oda verileri silinsin mi?')) { Object.keys(localStorage).filter(key => key.startsWith('bizim-data-') || key === 'bizim-room' || key === 'bizim-person').forEach(key => localStorage.removeItem(key)); location.assign(location.pathname) } }}>Demo verilerimi sil</button>}<div className="mode-note"><span className="mode-icon"><Settings2 size={15}/></span><span>{firebaseReady ? 'Firebase ile bağlı' : 'Yerel demo modu'}</span><span className="mode-status"/></div></div></aside>
    <LiveInvitations hidden={liveActive} key={`${room}:${authUser?.uid||person}`} room={room} uid={authUser?.uid||person} profiles={data.profiles} onJoin={id=>{setLiveRequest({id});setTab('oyunlar')}}/><main ref={pageMotion} className={`main-content page-${tab}`}><ErrorBoundary><div hidden={tab!=='notlar'}>{(firebaseReady||chatVisited.current)&&<ChatPanel partnerName={data.profiles?.[Object.values(data.members||{}).find(id=>id!==(authUser?.uid||person))]?.name} onBack={()=>setTab('ev')} active={tab==='notlar'} onManage={manageMessage} room={room} uid={authUser?.uid||person} person={person} live={firebaseReady} messages={data.messages||[]} {...chatState} onDemoSend={async text=>{await commit({messages:[...data.messages,{text,sender:person,senderUid:person,at:Date.now(),id:crypto.randomUUID()}]})}}/>}</div></ErrorBoundary><ErrorBoundary resetKey={`${tab}:${moreSection}`}>{firebaseReady && data.members?.ownerUid === authUser?.uid && !data.members?.partnerUid && Object.values(joinRequests).some(request => request.at > now - 600000) && <section className="join-request-card" role="alertdialog" aria-label="Katılım isteği">{Object.entries(joinRequests).filter(([, request]) => request.at > now - 600000).map(([uid, request]) => <div key={uid}><span className="join-request-avatar" aria-hidden="true">{(request.name||'?').slice(0,1).toLocaleUpperCase('tr-TR')}</span><p><b>{request.name}</b> ortak evinize katılmak istiyor.<small>Partnerin olduğundan eminsen onayla.</small></p><div className="join-request-actions"><button className="primary-button" onClick={() => approvePartner(request.uid)}>Onayla</button><button className="ghost-button" onClick={dismissRequest}>Reddet</button></div></div>)}</section>}{!online && <p role="status" className="quest">Çevrimdışısın. Oyun skorları ve oda taslakları cihazında saklanır; ortak bakım için bağlantı gerekir.</p>}{pendingScores>0&&<section className="offline-score-status" role="status"><span>{pendingScores} oyun rekoru cihazında bekliyor.</span><button disabled={!online} onClick={syncScores}>Şimdi eşitle</button><small>{syncMessage}</small></section>}<div style={{display:tab==='ev'?'contents':'none'}}>{tab==='ev'&&homeSection==='room'&&<CatTryOn/>}{tab==='ev'&&homeSection==='room'&&<HomeSurprises data={data} uid={authUser?.uid||person} key={room} onOpen={openGift}/>}<div className="welcome-line"><div><div className="eyebrow">{new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }).toLocaleUpperCase('tr-TR')}</div><h1>{petName}<span className="app-subtitle">{statusText}</span></h1><p>Birlikte küçük bir mutluluk kontrolü yapalım mı?</p></div></div><Subnav label="Kedim bölümleri" items={[['room','Evimiz',Home],['care','Bakım',Heart],['quests','Görevler',ListChecks]]} value={homeSection} onChange={id=>{setHomeSection(id);window.scrollTo({top:0})}}/>{homeSection==='room'&&(sharedMode?<CompactNeeds value={needValue} onCare={()=>setHomeSection('care')}/>:<button className="care-overview" onClick={()=>setHomeSection('care')} aria-label="Bakım durumunu aç">{[['hunger','Yemek',Utensils],['joy','Mutluluk',Heart],['energy','Enerji',Lightning]].map(([id,title,Icon])=><span key={id} className={`need-${id}`}><Icon size={14} weight="duotone" aria-hidden="true"/><small>{title}</small><b>%{needValue(id)}<em>{needValue(id)<30?'Az':needValue(id)<60?'İyi':'Harika'}</em></b><i><u style={{width:`${needValue(id)}%`}}/></i></span>)}<ChevronDown size={15}/></button>)}<div className={`content-grid pet-home room-view-${petRoom} home-section-${homeSection}`}><section className="pet-card"><div className="pet-card-top"><div><span className="pet-kicker"><span className="sparkle-dot">✦</span> ORTAK MİNİĞİNİZ</span><div className="pet-name-row">{editingPetName ? <form className="pet-name-form" onSubmit={savePetName}><input autoFocus aria-label="Kedimizin yeni adı" maxLength={selectedCat(data.pet)===FREE_CAT?18:24} value={petNameDraft} onChange={event => setPetNameDraft(event.target.value)}/><button aria-label="Adı kaydet" disabled={!petNameDraft.trim()}><Check size={14}/></button><button type="button" className="cancel-edit" onClick={() => setEditingPetName(false)}>Vazgeç</button></form> : <><h2>{petName}</h2><PassBadge elmas={data.elmas} members={data.members} uid={authUser?.uid||person} now={now}/><button type="button" className="rename-pet" aria-label="Kedimizin adını değiştir" onClick={() => { setPetNameDraft(petName); setEditingPetName(true) }}><Pencil size={13}/></button></>}</div><p className="pet-status"><span className="status-dot"/>{statusText}</p></div></div><HouseScene worldConfig={{character,online:firebaseReady,mode:sharedMode||(personalHome?'personal':null),home:room,uid:authUser?.uid||person,onPersonalCare:performPersonalCare,person,profiles:data.profiles,localRoom:data,
   onLocalCare:next=>commit(Object.fromEntries(['pet','houseCare','careLog','activity','pantry','lifeCareReceipts'].filter(key=>next[key]!==undefined).map(key=>[key,next[key]]))),
   saveMemory,sendGift:firebaseReady?sendGift:undefined}} onWidgetRest={window.ReactNativeWebView ? setWidgetRestUntil : undefined} active={tab==='ev'} shop={data.shop} premium={benefitFor(data.elmas,data.members,authUser?.uid||person,now)?.tier==='premium'} onShop={()=>setTab('magaza')} personality={personality} room={petRoom} onRoomChange={setPetRoom} travelRequest={travelRequest} onTravelComplete={handled=>{const pending=travelRequest;setTravelRequest(null);if(!handled&&pending?.action)act(actions.find(a=>a.id===pending.action))}} pet={presentedPet} now={now} interior={data.interior} roomLayouts={data.roomLayouts} onSaveLayout={saveRoomLayout} storageScope={`${room}-${scoreIdentity}`} stars={earnedRewards.stars} onPet={petCharacterTap} houseCare={data.houseCare} pantry={data.pantry} pantryReady={pantry.ready} onPantry={pantry.open} onPantryTreat={v=>pantry.treat(v).catch(()=>{})} onPantrySelect={(slot,v)=>pantry.select(slot,v).catch(()=>{})} pantryBusy={pantry.busy} onMaintain={maintainHouse} onFeed={()=>requestCare('feed')} onSleep={()=>requestCare('sleep')} onGames={()=>setTab("oyunlar")} onAchievements={()=>{setHomeSection('quests');window.scrollTo({top:0})}} today={tab==='ev'&&homeSection==='room'?<TodayCard key={widgetTodayRequest} items={todayList} petName={petName} onAction={runToday} onCare={requestCare} care={['pet','feed','play','sleep'].map(id=>{const wait=id==='play'?0:Math.max(0,careReadyAt(data.pet,id)-now);return {id,wait,waitLabel:wait?fmt(wait):'',note:id==='feed'&&!wait?<PantryCount pantry={data.pantry} slot="food" ready={pantry.ready}/>:null}})}><PartnerStreak data={data} now={now} uid={authUser?.uid||person}/></TodayCard>:null}/><div className="pet-bottom"><span><Sparkles size={15}/> Bugün de birlikte büyüyor</span><span>♡ <b>{needValue('joy')}</b></span></div></section><ExperiencePanel data={data} now={now} onGames={()=>setTab('oyunlar')} onHome={()=>{setTab('ev');setHomeSection('room');document.querySelector('.house')?.scrollIntoView({behavior:'smooth'})}}/><section className="care-card"><div className="section-heading"><div><span className="eyebrow">MİNİK BAKIM RUTİNİ</span><h2>Ona iyi bakalım</h2></div><span className="care-day"><Sun size={14}/> Bugün</span></div><div className="needs-list">{actions.map(a => { const Icon = a.icon; const value = needValue(a.prop); const wait = Math.max(0, careReadyAt(data.pet,a.id) - now); return <div className="need-row" key={a.id}><div className={`need-icon ${a.id}`}><Icon size={18}/></div><div className="need-info"><div className="need-title"><b>{a.id === 'feed' ? 'Yemek' : a.id === 'play' ? 'Oyun' : a.prop === 'joy' ? 'Mutluluk' : 'Enerji'}</b><span>{a.id === 'play' ? 'Mutluluk ' : ''}%{value}</span></div><div className="progress-track"><div className={`progress-fill ${a.id}`} style={{ width: `${value}%` }}/></div><span className="need-detail">{a.detail}</span></div><button className={`care-action care-${a.id}`} disabled={wait>0&&a.id!=='play'} onClick={()=>{writeTodayOpen(true);setHomeSection('room');window.scrollTo({top:0})}}>{wait>0&&a.id!=='play'?`${fmt(wait)} sonra`:'Bugün’ü aç'}</button></div> })}</div><p className="care-house-status">Su kabı: {waterNeedsChanging(data.houseCare?.water,now)?'Tazelenmeli':'Bugün tazelendi'} · Kum kabı: {litterNeedsCleaning(data.houseCare?.litter,now)?'Temizlenmeli':'Temiz'}</p><PantryStrip pantry={data.pantry} ready={pantry.ready} busy={pantry.busy} online={online||!firebaseReady} due={{water:waterNeedsChanging(data.houseCare?.water,now),litter:litterNeedsCleaning(data.houseCare?.litter,now)}} onOpen={pantry.open} onTreat={v=>pantry.treat(v).catch(()=>{})} onSelect={(slot,v)=>pantry.select(slot,v).catch(()=>{})} onMaintain={kind=>maintainHouse(kind).then(()=>setToast(kind==='water'?'Su kabı tazelendi 💧':'Kum kabı temizlendi ✨')).catch(e=>{if(!/bitti/.test(e?.message||''))setToast(e?.message||'Bakım kaydedilemedi.')})}/><div className="care-tip"><span>✦</span><p>İkiniz de bakım yaptıkça {petName} daha mutlu oluyor.</p></div></section></div></div>{tab === 'magaza' ? <Shop onCustomize={updatePetField} onHome={()=>{setTab('ev');setHomeSection('room');setPetRoom('home')}} data={data} now={now} online={online} uid={authUser?.uid||person} onElmas={elmasAction} onBuy={id=>shopAction(id)} onTreat={id=>shopAction(id,true)} onGift={shopGift} cats={cats} pantry={pantry}/> : tab === 'ev' ? null : tab === 'kediler' ? <><BackHeader title="Kedilerim" onBack={()=>{setTab('ayarlar');setMoreSection('menu')}}/><MyCats pet={data.pet} elmas={data.elmas} catNames={data.catNames} online={online||!firebaseReady} onSelect={cats.select} onRename={cats.rename} onTry={id=>cats.show(id)} onSignature={(id,index)=>cats.show(id,true,index)} onShop={()=>setTab('magaza')}/></> : tab === 'misket' ? <><BackHeader title="Misket ile yaşam" onBack={()=>setTab('ayarlar')}/><SharedLifePanel data={data} uid={authUser?.uid||person} now={now} online={online} onSendGift={sendGift} onOpenGift={openGift}/></> : tab === 'oyunlar' ? <Playroom onLiveActive={setLiveActive} liveRequest={liveRequest} onLiveConsumed={()=>setLiveRequest(null)} room={room} onShop={()=>setTab('magaza')} data={data} now={now} onPlay={() => act(actions.find(a => a.id === "play"))} onCustomize={updatePetField} onScore={saveGameScore} uid={authUser?.uid || person} onHome={()=>{setTab('ev');setHomeSection('room');setPetRoom('home')}} onGoals={()=>{setTab('ev');setHomeSection('quests');window.scrollTo({top:0})}}/> : tab === 'notlar' ? null : tab === 'anilar' ? <><BackHeader title="Anı albümü" onBack={()=>{setTab('ayarlar');setMoreSection('menu')}}/><Album memories={data.memories} uid={authUser?.uid || person} onSave={saveMemory} onDelete={deleteMemory}/></> : tab === 'ayarlar' ? moreSection==='menu'?<MoreMenu person={person} room={room} partner={data.members?.partnerUid?(data.profiles?.[data.members.partnerUid]?.name||'Partnerin'):''} onCopy={copyLink} badge={<PassBadge elmas={data.elmas} members={data.members} uid={authUser?.uid||person} now={now}/>} character={character.portrait?.(44)} onNavigate={id=>{if(id==='character'){character.open();return;}if(id==='cats'){setTab('kediler');return;}if(id==='life'){setTab('misket');return;}if(id==='album')setTab('anilar');else if(id==='history')setTab('analiz');else setMoreSection(id);window.scrollTo({top:0})}}/>:<><BackHeader title={{notifications:'Bildirimler',room:'Oda yönetimi',account:'Hesabım',appearance:'Tercihler · Tema/Görünüm'}[moreSection]} onBack={()=>setMoreSection('menu')}/>{moreSection==='appearance'?<><ThemePicker value={theme} onChange={id=>{applyTheme(id);setTheme(id)}}/><WidgetHelp/></>:<AccountPanel key={moreSection} section={moreSection} owner={data.members?.ownerUid === authUser?.uid} partnerName={data.members?.partnerUid?(data.profiles?.[data.members.partnerUid]?.name||'Partnerin'):''} onRevoke={data.members?.ownerUid === authUser?.uid && data.members?.partnerUid ? revokePartner : undefined} email={authUser?.email||''} live={firebaseReady} onLogout={firebaseReady?logout:undefined} onLeave={()=>accountAction('leaveRoom')} onDelete={()=>accountAction('deleteMyAccount')} onNotifications={()=>enablePush(room,authUser.uid)} onDisableNotifications={()=>disablePush(authUser.uid)}/> }</> : tab === 'analiz' ? <><BackHeader title="Bakım geçmişi" onBack={()=>{setTab('ayarlar');setMoreSection('menu')}}/><CareAnalytics data={data} person={person} userId={authUser?.uid} now={now}/></> : <CoupleSpace data={data} person={person} userId={authUser?.uid} now={now} petName={petName} onSubmitAnswer={saveDailyAnswer} onAddBucketItem={addBucketItem} onToggleBucket={toggleBucketItem} dailyContent={dailyContent}/>}
      <footer className="app-footer"><span>biraz sevgi, biraz pati izi <Heart size={12} fill="currentColor"/></span><span>© 2026 bizim kedimiz</span></footer>
    </ErrorBoundary></main></div><nav className="mobile-dock" aria-label="Ana menü">{[['ev',PawPrint,'Kedim'],['oyunlar',Gamepad2,'Oyunlar'],['notlar',MessageCircle,'Notlar'],['biz',Heart,'Biz'],['magaza',Storefront,'Mağaza'],['ayarlar',Menu,'Diğer']].map(([id,Icon,label])=><button key={id} aria-current={(tab===id||id==='ayarlar'&&['anilar','analiz','misket','kediler'].includes(tab))?'page':undefined} onClick={()=>{setTab(id);if(id==='ayarlar')setMoreSection('menu');if(id==='ev')setHomeSection('room');window.scrollTo({top:0})}}><span><Icon size={22} strokeWidth={1.8}/>{id==='notlar'&&chatState.unread>0&&<b className="chat-unread">{chatState.unread>99?'99+':chatState.unread}</b>}</span>{label}</button>)}</nav>{pantry.ui}{character.ui}{toast && <div className="toast app-toast" role="status" aria-live="polite"><span className="toast-heart">♥</span>{toast}</div>}</div>
}
