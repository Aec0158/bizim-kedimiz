// DEV-ONLY widget preview (served by `vite` at /widget-preview.html; not part of the production build).
// Renders the SAME render model / compact frame the Android widget uses, mirroring the Glance layout
// (sizes in dp → CSS px). Sliders drive the shared resolver from mobile/src/widgets/engine.
import React, {useMemo, useState} from 'react'
import {resolveWidgetState, streakDay} from '../../mobile/src/widgets/engine/resolver.ts'
import {compactFrame} from '../../mobile/src/widgets/engine/assets.ts'
import {POSE_SPRITES} from '../../mobile/src/widgets/engine/config.ts'
import {SCENARIOS, scenarioValues} from './widgetScenarios.js'

const H = 3600000
const CATS = ['misket', 'cat_ankara', 'cat_galaxy', 'cat_golden_paw', 'cat_night_star', 'cat_sakura', 'cat_van', 'cat_ottoman_sultan', 'cat_ottoman_hatun', 'cat_ottoman_janissary', 'cat_ottoman_mevlevi', 'cat_ottoman_prince', 'cat_ottoman_architect', 'cat_ottoman_captain', 'cat_ottoman_guild_master', 'cat_ottoman_lala', 'cat_ottoman_palace_guard', 'cat_ottoman_palace_lady', 'cat_ottoman_raider', 'cat_ottoman_traveler']
const SIZES = {'4x2': [320, 168], 'küçük 4x2': [262, 146], 'geniş 5x2': [380, 176]}
const drawable = name => `/mobile/assets/widget/drawable/${name}.png`

function buildInput(v) {
  const day = new Date(); day.setHours(0, 0, 0, 0)
  const at = day.getTime() + v.hour * H
  const observedAt = at - (v.stale || 0) * H
  return {
    at,
    input: {
      ready: true, catId: v.cat, name: v.cat === 'misket' ? 'Misket' : 'Kedimiz', observedAt,
      fullness: 100 - v.hunger, joy: v.joy, energy: 100 - v.sleep,
      streak: {current: v.streak, best: Math.max(v.best, v.streak), ready: true, todayDone: v.done, day: streakDay(observedAt), previous: v.best},
      lastVisitAt: at - v.away * H,
      restUntil: v.asleep ? at + 40 * 60000 : v.woke ? at - 10 * 60000 : undefined,
      lastFedAt: v.fed ? at - 4 * 60000 : undefined,
      lastCareAt: v.partnerCare ? at - 2 * H : undefined,
      returnedAt: v.returned ? at - v.away * H : undefined, returnGapHours: v.returned ? 120 : undefined,
    },
  }
}

const abs = {position: 'absolute'}
const fill = {...abs, inset: 0, width: '100%', height: '100%', objectFit: 'cover'}

/** Mirror of mobile/src/widgets/CatWidget.android.tsx (keep both in sync). */
export function WidgetFrame({f, sprites, size: [W, Hh], now, observedAt, name}) {
  const pr = f.pr || {}
  const left = f.dl ? Math.max(0, Math.ceil((f.dl - now) / H)) : 99
  const sub = left <= 1 ? '1 sa’ten az' : left <= 6 ? `${left} sa kaldı` : f.sb
  const countSize = f.sc.length <= 2 ? 24 : f.sc.length === 3 ? 20 : f.sc.length <= 5 ? 16 : 14
  const hoursOld = observedAt ? Math.floor((now - observedAt) / H) : 0
  const cat = sprites[f.cat] || sprites.base
  const corner = (slot, align, w, h) => pr[slot] ? <img alt="" src={drawable(pr[slot])} style={{...abs, ...align, width: w, height: h, objectFit: 'contain'}}/> : null
  return <div className="wv2" data-testid="widget" style={{position: 'relative', width: W, height: Hh, background: f.bg, borderRadius: 26, overflow: 'hidden', fontFamily: 'Roboto, "Noto Sans", system-ui, sans-serif', boxShadow: '0 10px 30px rgba(30,10,60,.25)'}}>
    <img alt="" src={drawable('wv2_sheen')} style={fill}/>
    {f.ov && <img alt="" src={drawable(f.ov)} style={fill}/>}
    {f.ds ? <img alt="" src={drawable('wv2_desat')} style={fill}/> : null}
    <div style={{...abs, left: 64, right: 112, top: 4, bottom: 4, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
      {pr.sky && <img alt="" src={drawable(pr.sky)} style={fill}/>}
      <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
        <div style={{position: 'relative', width: 124, height: 106, flex: 'none'}}>
          {corner('top2', {left: 0, top: 0}, 38, 32)}
          {corner('top', {right: 0, top: 0}, 44, 36)}
          {corner('br', {right: 0, bottom: 0}, 52, 36)}
          {cat && <img alt={name} src={cat} style={{...abs, left: 10, bottom: 0, width: 104, height: 104, objectFit: 'contain'}}/>}
          {corner('bl', {left: 0, bottom: 0}, 46, 32)}
          {corner('over', {left: 10, bottom: 0}, 104, 34)}
        </div>
        <div style={{color: f.ink, fontSize: 11, fontWeight: 700, textAlign: 'center', lineHeight: '13px', maxWidth: W - 176, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden'}}>{f.m}</div>
      </div>
    </div>
    <div style={{...abs, left: 8, top: 6, bottom: 6, display: 'flex', alignItems: 'center'}}>
      <div style={{width: 58, display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
        <div style={{position: 'relative', width: 58, height: 62, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
          {f.rg && <img alt="" src={drawable(f.rg)} style={{...abs, width: 60, height: 60, left: -1, top: 1}}/>}
          <img alt="" src={drawable(f.fl)} style={{width: 50, height: 56, objectFit: 'contain', opacity: f.fa, position: 'relative'}}/>
          {f.ck ? <img alt="" src={drawable('wv2_check')} style={{...abs, right: 0, bottom: 0, width: 18, height: 18}}/> : null}
        </div>
        <div style={{color: f.ink, fontSize: countSize, fontWeight: 800, lineHeight: 1.15, whiteSpace: 'nowrap'}}>{f.sc}</div>
        <div style={{color: f.ink, fontSize: 9, fontWeight: 600, whiteSpace: 'nowrap'}}>{sub}</div>
      </div>
    </div>
    <div style={{...abs, right: 8, top: 8, bottom: 8, display: 'flex', alignItems: 'center'}}>
      <div style={{width: 108, boxSizing: 'border-box', background: f.pn, borderRadius: 16, padding: '6px 7px'}}>
        {f.s.map(row => <div key={row[1]} style={{width: 94, height: 37, boxSizing: 'border-box', background: row[6] === 1 ? '#FFE6DF' : row[6] === 2 ? '#FFF5EA' : f.pn, borderRadius: 9, padding: '3px 3px 2px 3px'}}>
          <div style={{display: 'flex', alignItems: 'center', height: 19, width: 88}}>
            <img alt="" src={drawable(row[6] === 1 ? 'wv2_ic_alert' : row[0])} style={{width: 14, height: 14}}/>
            <span style={{width: 48, paddingLeft: 3, boxSizing: 'border-box', color: row[6] === 1 ? '#7A1F0E' : row[6] === 2 ? '#5B3B57' : f.ink, fontSize: 9, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden'}}>{row[1]}</span>
            <span style={{color: row[6] === 1 ? '#C0290F' : row[6] === 2 ? '#8A3F6E' : f.ink, fontSize: 11, fontWeight: 800}}>{row[2]}</span>
          </div>
          <div style={{width: 88, height: 7, background: row[5], borderRadius: 4, overflow: 'hidden'}}>
            <div style={{width: Math.max(4, Math.round(88 * row[3])), height: 7, background: row[4], borderRadius: 4}}/>
          </div>
        </div>)}
      </div>
    </div>
    {(f.sl || hoursOld >= 6) ? <div style={{...abs, left: 10, bottom: 5, color: f.ink, fontSize: 8, fontWeight: 600}}>{`↻ ${hoursOld} sa önce`}</div> : null}
  </div>
}

function Slider({label, value, onChange, min = 0, max = 100, step = 1}) {
  return <label style={{display: 'grid', gridTemplateColumns: '150px 1fr 56px', gap: 8, alignItems: 'center', fontSize: 13}}>
    {label}<input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))}/><b>{value}</b></label>
}

export default function WidgetPreview() {
  const params = new URLSearchParams(location.search)
  const [scenario, setScenario] = useState(params.get('scenario') || 'M02')
  const [v, setV] = useState(() => scenarioValues(params.get('scenario') || 'M02'))
  const [size, setSize] = useState(params.get('size') || '4x2')
  const set = key => value => setV(old => ({...old, [key]: value}))
  const {at, input} = useMemo(() => buildInput(v), [v])
  const model = useMemo(() => resolveWidgetState(input, at), [input, at])
  const sprites = useMemo(() => Object.fromEntries([['base', `/widget-cats/${v.cat}.png`], ...POSE_SPRITES.map(id => [id, `/widget-cats/poses/${v.cat}/${id}.webp`])]), [v.cat])
  const frame = compactFrame(model, () => true)
  return <div style={{minHeight: '100vh', background: '#F4EFFA', padding: 24, fontFamily: 'system-ui, sans-serif', color: '#2B2140'}}>
    <h1 style={{fontSize: 20, margin: '0 0 12px'}}>Widget V2 önizleme <small style={{fontWeight: 400, fontSize: 12}}>(yalnızca geliştirme)</small></h1>
    <div style={{display: 'flex', gap: 28, flexWrap: 'wrap', alignItems: 'flex-start'}}>
      <div>
        <div id="widget-stage" style={{padding: 18, background: 'linear-gradient(160deg,#cfd8e8,#e8dff2)', borderRadius: 22, display: 'inline-block'}}>
          <WidgetFrame f={frame} sprites={sprites} size={SIZES[size]} now={at} observedAt={input.observedAt} name={input.name}/>
        </div>
        <pre data-testid="model" style={{fontSize: 11, maxWidth: 420, whiteSpace: 'pre-wrap'}}>{JSON.stringify({scenario: model.scenario, pose: model.pose, props: model.props.map(p => p.id), bg: model.background.key, streak: model.streak.state, message: model.message}, null, 1)}</pre>
      </div>
      <div style={{display: 'grid', gap: 8, minWidth: 380}}>
        <label>Senaryo <select value={scenario} onChange={e => { setScenario(e.target.value); setV(scenarioValues(e.target.value)) }}>{Object.keys(SCENARIOS).map(id => <option key={id}>{id}</option>)}</select></label>
        <label>Boyut <select value={size} onChange={e => setSize(e.target.value)}>{Object.keys(SIZES).map(id => <option key={id}>{id}</option>)}</select></label>
        <label>Kedi <select value={v.cat} onChange={e => set('cat')(e.target.value)}>{CATS.map(id => <option key={id}>{id}</option>)}</select></label>
        <Slider label="Açlık (ihtiyaç)" value={v.hunger} onChange={set('hunger')}/>
        <Slider label="Mutluluk" value={v.joy} onChange={set('joy')}/>
        <Slider label="Uyku (ihtiyaç)" value={v.sleep} onChange={set('sleep')}/>
        <Slider label="Seri" value={v.streak} onChange={set('streak')} max={1500}/>
        <Slider label="En uzun seri" value={v.best} onChange={set('best')} max={1500}/>
        <Slider label="Son ziyaretten beri (sa)" value={v.away} onChange={set('away')} max={400} step={0.5}/>
        <Slider label="Saat" value={v.hour} onChange={set('hour')} max={23.9} step={0.1}/>
        <Slider label="Veri yaşı (sa)" value={v.stale || 0} onChange={set('stale')} max={48}/>
        {['done', 'asleep', 'woke', 'fed', 'returned', 'partnerCare'].map(key => <label key={key}><input type="checkbox" checked={!!v[key]} onChange={e => set(key)(e.target.checked)}/> {{done: 'Bugünkü seri tamam', asleep: 'Oyunda uyuyor', woke: 'Yeni uyandı', fed: 'Yeni beslendi', returned: 'Uzun aradan dönüş', partnerCare: 'Partner yakın zamanda baktı'}[key]}</label>)}
      </div>
    </div>
  </div>
}
