// Pure, device-free widget state engine (V2). No React, no native modules, no I/O.
// WidgetDataProvider (normalizeInput) → WidgetStateResolver (resolveWidgetState), composed of
// CatMoodResolver, StreakVisualResolver and BackgroundThemeResolver. WidgetUpdateManager
// (buildTimeline) precomputes frames so the home-screen widget can pick the right one at render time
// without running the app. WidgetAssetManager lives in assets.ts.
import {DAY, GAME_DECAY_PER_HOUR, HOUR, STREAK_DAY_OFFSET, WIDGET_CONFIG as C, type Band} from './config.ts';

export type StreakInput = {
  current: number; best: number; ready: boolean; todayDone: boolean;
  /** Streak day index (src/partnerStreak.js streakDay) at observedAt. */
  day: number;
  /** Length of the most recent run when the streak is broken (details only). */
  previous?: number;
  myDone?: boolean; partnerDone?: boolean;
};
export type WidgetInput = {
  ready: boolean; catId: string; name: string;
  /** When the game values below were read. */
  observedAt: number;
  /** Game semantics: fullness (100 = full), joy, energy (100 = rested). */
  fullness?: number; joy?: number; energy?: number;
  streak?: StreakInput;
  /** End of the "Dinlendir" rest (game `pet.actions.sleep`); the cat is resting until then. */
  restUntil?: number;
  lastFedAt?: number; lastRestAt?: number;
  /** Last care action by ANY partner (shared cat). */
  lastCareAt?: number;
  /** This player's last foreground session on this device. Widget refreshes never count. */
  lastVisitAt?: number;
  /** Start of the current/last session after a long absence, and that absence's length. */
  returnedAt?: number; returnGapHours?: number;
};
export type Codes = {joy?: string; hunger?: string; sleep?: string};
export type StatModel = {id: 'hunger' | 'joy' | 'sleep'; label: string; icon: string; value: number | null; text: string; color: string; track: string; critical: boolean; emphasized: boolean};
export type PropModel = {id: string; slot: string; drawable: string};
export type RenderModel = {
  at: number;
  scenario: {streak: string; absence: string; joy?: string; hunger?: string; sleep?: string; special?: string; welcome?: boolean; combo?: string};
  background: {key: string; base: string; ink: string; panel: string; dark: boolean; overlay: string | null; desaturate: boolean};
  streak: {state: string; count: number; text: string; tier: number; flame: string; alpha: number; ring: string | null; check: boolean; crown: boolean; deadlineAt: number | null; previous: number; uncertain: boolean};
  pose: {id: string; reason: string; priority: number};
  props: PropModel[];
  stats: StatModel[];
  message: string;
  stale: boolean;
  codes: Codes;
};

const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const streakDay = (at: number) => Math.floor((at + STREAK_DAY_OFFSET) / DAY);

/** WidgetDataProvider: bounds and sanitises raw data; missing values stay missing (never invented). */
export function normalizeInput(raw: Partial<WidgetInput> & {catId?: string; name?: string}): WidgetInput {
  const s = raw.streak;
  return {
    ready: !!raw.ready, catId: raw.catId || 'misket', name: (raw.name || 'Misket').slice(0, 24),
    observedAt: num(raw.observedAt) ? raw.observedAt : 0,
    fullness: num(raw.fullness) ? clamp(raw.fullness) : undefined,
    joy: num(raw.joy) ? clamp(raw.joy) : undefined,
    energy: num(raw.energy) ? clamp(raw.energy) : undefined,
    streak: s && num(s.current) ? {
      current: Math.max(0, Math.min(100000, Math.floor(s.current))), best: Math.max(0, Math.floor(num(s.best) ? s.best : s.current)),
      ready: !!s.ready, todayDone: !!s.todayDone, day: num(s.day) ? s.day : streakDay(raw.observedAt || 0),
      previous: num(s.previous) ? Math.max(0, Math.floor(s.previous)) : 0, myDone: s.myDone, partnerDone: s.partnerDone,
    } : undefined,
    restUntil: num(raw.restUntil) ? raw.restUntil : undefined, lastFedAt: num(raw.lastFedAt) ? raw.lastFedAt : undefined,
    lastRestAt: num(raw.lastRestAt) ? raw.lastRestAt : undefined, lastCareAt: num(raw.lastCareAt) ? raw.lastCareAt : undefined,
    lastVisitAt: num(raw.lastVisitAt) ? raw.lastVisitAt : undefined, returnedAt: num(raw.returnedAt) ? raw.returnedAt : undefined,
    returnGapHours: num(raw.returnGapHours) ? raw.returnGapHours : undefined,
  };
}

/** Value band with hysteresis: stay in the previous band while within `margin` of its edges. */
export function bandFor(value: number, bands: Band[], previous?: string, margin = C.hysteresis): Band {
  const natural = bands.find(b => value >= b.min && value <= b.max) || bands[bands.length - 1];
  const prev = previous ? bands.find(b => b.id === previous) : undefined;
  if (prev && prev.id !== natural.id && value >= prev.min - margin && value <= prev.max + margin) return prev;
  return natural;
}

/** Widget semantics at time `at`: Açlık/Uyku = need (100 - game value), Mutluluk = joy. */
export function needsAt(input: WidgetInput, at: number) {
  const hours = Math.min(C.extrapolateMaxHours, Math.max(0, at - input.observedAt) / HOUR);
  const decay = (value: number | undefined, rate: number) => value === undefined ? undefined : clamp(value - hours * rate);
  const fullness = decay(input.fullness, GAME_DECAY_PER_HOUR.hunger);
  const energy = decay(input.energy, GAME_DECAY_PER_HOUR.energy);
  const joy = decay(input.joy, GAME_DECAY_PER_HOUR.joy);
  return {hunger: fullness === undefined ? undefined : 100 - fullness, joy, sleep: energy === undefined ? undefined : 100 - energy};
}

/** StreakVisualResolver: flame tier, state S01–S08 and warnings. Never changes the streak rule. */
export function resolveStreak(input: WidgetInput, at: number) {
  const s = input.streak;
  const flameFor = (count: number) => [...C.flameTiers].reverse().find(t => count >= t.from) || C.flameTiers[0];
  if (!s) return {state: 'S01', count: 0, tier: 0, flame: C.flameTiers[0].flame, alpha: .7, ring: null, check: false, crown: false, deadlineAt: null, previous: 0, uncertain: true, hoursLeft: 24};
  const day = streakDay(at);
  const sameDay = day === s.day;
  // A later day with no new data: keep the known count (missing data never resets a streak).
  const todayDone = sameDay ? s.todayDone : false;
  const uncertain = !sameDay && !s.todayDone;
  const count = s.current;
  const deadlineAt = (day + 1) * DAY - STREAK_DAY_OFFSET;
  const hoursLeft = (deadlineAt - at) / HOUR;
  const tier = flameFor(count);
  let state: string;
  if (!s.ready || (count === 0 && s.best === 0)) state = 'S01';
  else if (count === 0) state = 'S07';
  else if (todayDone) state = (C.milestones as readonly number[]).includes(count) && count === s.best && sameDay ? 'S08' : 'S03';
  else if (uncertain) state = 'S02';
  else if (hoursLeft <= C.streakDangerHours.urgent) state = 'S06';
  else if (hoursLeft <= C.streakDangerHours.danger) state = 'S05';
  else if (hoursLeft <= C.streakDangerHours.warn) state = 'S04';
  else state = 'S02';
  const broken = state === 'S07', fresh = state === 'S01';
  return {
    state, count: broken ? 0 : count, tier: broken ? 0 : tier.tier,
    flame: broken ? 'wv2_flame_out' : fresh ? C.flameTiers[0].flame : tier.flame,
    alpha: fresh ? .7 : todayDone ? 1 : broken ? 1 : .72,
    ring: C.streakScenarios[state]?.ring || null, check: todayDone,
    crown: !broken && count >= 200, deadlineAt: todayDone || broken || fresh ? null : deadlineAt,
    previous: broken ? (s.previous || s.best) : 0, uncertain, hoursLeft,
  };
}

/** Turkish thousands separator; very long streaks are abbreviated (B = bin) so the text never overflows. */
export function formatStreak(n: number) {
  if (n < 1000) return String(n);
  if (n < 10000) return `${Math.floor(n / 1000)}.${String(n % 1000).padStart(3, '0')}`;
  return `${Math.floor(n / 1000)}B`;
}

function absenceTier(input: WidgetInput, at: number) {
  const tiers = C.absenceTiers;
  if (input.lastVisitAt === undefined) return {tier: tiers[0], hours: 0};
  const hours = Math.max(0, at - input.lastVisitAt) / HOUR;
  let index = tiers.reduce((found, t, i) => hours >= t.fromHours ? i : found, 0);
  // Two-player rule: if the partner looks after the cat, it misses you but never looks neglected.
  if (input.lastCareAt !== undefined && at - input.lastCareAt < C.partnerCareWindowHours * HOUR) {
    index = Math.min(index, tiers.findIndex(t => t.id === C.partnerCareCapTier));
  }
  return {tier: tiers[index], hours};
}

const welcomeActive = (input: WidgetInput, at: number) => input.returnedAt !== undefined && (input.returnGapHours || 0) >= C.welcomeAfterAbsenceHours
  && at >= input.returnedAt && at - input.returnedAt < C.welcomeMaxHours * HOUR
  && at - Math.max(input.returnedAt, input.lastVisitAt || 0) < C.welcomeHours * HOUR;

/** CatMoodResolver: main pose by the §12 priority list, plus prop/effect requests and the candidate messages. */
export function resolveMood(input: WidgetInput, at: number, previous: Codes = {}) {
  const n = needsAt(input, at);
  const known = n.hunger !== undefined && n.joy !== undefined && n.sleep !== undefined && input.ready;
  const hunger = known ? bandFor(n.hunger!, C.hungerBands, previous.hunger) : undefined;
  const sleep = known ? bandFor(n.sleep!, C.sleepBands, previous.sleep) : undefined;
  const joy = known ? bandFor(n.joy!, C.joyBands, previous.joy) : undefined;
  const h = n.hunger ?? 0, s = n.sleep ?? 0, j = n.joy ?? 60;
  const absence = absenceTier(input, at);
  const welcome = welcomeActive(input, at);
  const asleep = input.restUntil !== undefined && at < input.restUntil;
  const justWoke = !asleep && input.restUntil !== undefined && at - input.restUntil < C.justWokeMinutes * 60000;
  const justFed = input.lastFedAt !== undefined && at >= input.lastFedAt && at - input.lastFedAt < C.justFedMinutes * 60000;
  const props: string[] = [];
  const messages: Record<string, string> = {};
  let pose = 'normal', reason = 'normal', priority = 6, bg: string | undefined, combo: string | undefined, special: string | undefined;

  const hungerCritical = known && h >= C.criticalNeed, sleepCritical = known && s >= C.criticalNeed;
  // 1. Actually asleep or a special in-game moment.
  if (asleep) { special = 'U07'; pose = C.sleepScenarios.U07.pose; reason = 'asleep'; priority = 1; bg = C.sleepScenarios.U07.bg; props.push(...C.sleepScenarios.U07.props!); if (known && j >= C.highJoy) props.push('hearts'); }
  else if (justFed && known) { special = 'F07'; pose = C.hungerScenarios.F07.pose; reason = 'just-fed'; priority = 1; props.push(...C.hungerScenarios.F07.props!); }
  else if (justWoke) { special = 'U08'; pose = C.sleepScenarios.U08.pose; reason = 'just-woke'; priority = 1; bg = C.sleepScenarios.U08.bg; props.push(...C.sleepScenarios.U08.props!); }
  if (special) messages.special = (special === 'U07' ? C.sleepScenarios.U07.message : special === 'U08' ? C.sleepScenarios.U08.message : C.hungerScenarios.F07.message).replace('{name}', input.name);

  // 2. Critical hunger/sleep: highest value wins, tie → hunger. The others are emphasised in the stats only.
  if (priority > 2 && (hungerCritical || sleepCritical)) {
    priority = 2;
    if (hungerCritical && h >= s) {
      const sc = C.hungerScenarios[hunger!.id];
      reason = 'critical-hunger'; bg = sc.bg; props.push(...(sc.props || []));
      if (s >= C.emphasizedNeed) { pose = 'hungrySleepy'; combo = 'K03'; }
      else if (j < C.lowJoy) { pose = 'hungrySad'; combo = 'K02'; }
      else { pose = sc.pose; if (j >= C.highJoy) combo = 'K01'; }
      messages.critical = sc.message;
    } else {
      const sc = C.sleepScenarios[sleep!.id];
      reason = 'critical-sleep'; bg = sc.bg; props.push(...(sc.props || []));
      pose = j >= C.highJoy ? 'happySleepy' : sc.pose; if (j >= C.highJoy) combo = 'K04';
      messages.critical = sc.message;
    }
    if (h >= C.emphasizedNeed && s >= C.emphasizedNeed && j < C.lowJoy) combo = 'K07';
  } else if (known && (hungerCritical || sleepCritical)) {
    // Asleep/special still shows the critical bowl/pillow; the warning text is never hidden for long.
    messages.critical = hungerCritical && h >= s ? C.hungerScenarios[hunger!.id].message : C.sleepScenarios[sleep!.id].message;
    if (hungerCritical) props.push('bowl_empty');
  }

  // 3. Long absence of THIS player (per device) and the return welcome.
  if (welcome) {
    messages.welcome = C.welcome.message;
    if (priority > 3) { pose = C.welcome.pose; reason = 'welcome'; priority = 3; bg = 'vividPurple'; }
    props.push(...C.welcome.props);
  } else if (absence.tier.pose) {
    messages.absence = absence.tier.message;
    if (priority > 3) { pose = absence.tier.pose; reason = 'absence'; priority = 3; bg = absence.tier.bg; props.push(...(absence.tier.props || [])); }
  }

  if (known) {
    const js = C.joyScenarios[joy!.id], hs = C.hungerScenarios[hunger!.id], ss = C.sleepScenarios[sleep!.id];
    // 4. Very low happiness.
    if (j < C.lowJoy) {
      messages.lowJoy = js.message;
      if (priority > 4) {
        priority = 4; reason = 'low-joy'; bg = js.bg;
        if (h >= C.emphasizedNeed) { pose = 'hungrySad'; combo = 'K02'; }
        else if (joy!.id === 'M05' && h < 40) { pose = 'wantsAttention'; combo = 'K05'; }
        else pose = js.pose;
        props.push(...(js.props || []));
      }
    }
    // 5. Normal hunger / sleep need.
    // Only real needs (F03+/U03+) speak here; "Karnım doydu!" (F01) is a calm, low-priority line.
    const needMessages = [[h, h >= 40 ? hs.message : ''], [s, s >= 40 ? ss.message : '']].filter(([, m]) => m).sort((a, b) => Number(b[0]) - Number(a[0]));
    if (hunger!.id === 'F01') messages.full = hs.message;
    if (needMessages.length) messages.need = String(needMessages[0][1]);
    if (priority > 5) {
      if (h >= C.emphasizedNeed && s >= C.emphasizedNeed) { pose = 'hungrySleepy'; combo = 'K03'; priority = 5; reason = 'need'; }
      else if (s >= C.emphasizedNeed && j >= C.highJoy) { pose = 'happySleepy'; combo = 'K04'; priority = 5; reason = 'need'; props.push('pillow'); }
      else if (h >= C.emphasizedNeed) { pose = j >= C.highJoy ? 'pointingBowl' : hs.pose; if (j >= C.highJoy) combo = 'K01'; priority = 5; reason = 'need'; }
      else if (s >= C.emphasizedNeed) { pose = ss.pose; priority = 5; reason = 'need'; bg = ss.bg; }
      else if (s >= 40) { pose = ss.pose; priority = 5; reason = 'need'; }
    }
    if (h >= 40) props.push(...(hs.props || []));
    if (s >= C.emphasizedNeed && !asleep) props.push(...(ss.props || []));
    // 6. Happiness and normal behaviour.
    if (joy!.id === 'M01' || joy!.id === 'M04') messages.joyStrong = js.message; else messages.joy = js.message;
    if (priority > 5) {
      reason = 'joy';
      if (h < 20 && s < 20 && j >= C.highJoy) { pose = 'energetic'; combo = 'K06'; bg = 'mint'; props.push('stars'); }
      else if (joy!.id === 'M03' && h < 20) pose = 'full';
      else pose = js.pose;
      if (joy!.id === 'M01') props.push(...(js.props || []));
      if (joy!.id === 'M04') bg = js.bg;
      if (joy!.id === 'M01') bg = js.bg;
    }
  }
  if (absence.tier.id === 'A0') messages.recentVisit = absence.tier.message;
  else if (!absence.tier.pose) messages.visit = absence.tier.message;
  return {
    pose, reason, priority, bg, combo, special, props, messages, welcome, asleep,
    absence, needs: n, known,
    codes: {hunger: hunger?.id, sleep: sleep?.id, joy: joy?.id} as Codes,
  };
}

/** BackgroundThemeResolver: emotional/state base colour + secondary time-of-day overlay. */
export function resolveBackground(stateBg: string | undefined, absenceBg: string, at: number, opts: {critical: boolean; asleep: boolean; desaturate: boolean}) {
  const hour = new Date(at).getHours();
  const tod = [...C.timeOfDay].reverse().find(t => hour >= t.fromHour) || C.timeOfDay[0];
  const key = stateBg || absenceBg;
  const palette = C.backgrounds[key] || C.backgrounds.purple;
  // Critical-need and sleep visuals beat the time theme: no time overlay then.
  const overlay = opts.critical || opts.asleep ? null : tod.overlay;
  return {key, ...palette, overlay, desaturate: opts.desaturate, timeOfDay: tod.id};
}

function pickProps(ids: string[]): PropModel[] {
  const used = new Set<string>(), out: PropModel[] = [];
  for (const id of ids) {
    const p = C.props[id];
    if (!p || used.has(p.slot) || out.some(o => o.id === id)) continue;
    used.add(p.slot); out.push({id, slot: p.slot, drawable: p.drawable});
    if (out.length >= 4) break;
  }
  return out;
}

/** WidgetStateResolver: composes the five layers into one declarative render model. */
export function resolveWidgetState(raw: WidgetInput, at: number, previous: Codes = {}): RenderModel {
  const input = normalizeInput(raw);
  const mood = resolveMood(input, at, previous);
  const streak = resolveStreak(input, at);
  const props = [...mood.props];
  const streakScenario = C.streakScenarios[streak.state];
  let stateBg = mood.bg;
  if (streak.state === 'S08') { props.unshift('confetti'); if (mood.priority >= 5) stateBg = streakScenario.bg; }
  if (streak.tier === 9 && streak.check && mood.known && (mood.needs.joy ?? 0) >= C.highJoy && mood.priority >= 5) { stateBg = 'anniversary'; props.unshift('crown'); }
  if (!stateBg && mood.priority >= 5 && streakScenario.bg) stateBg = streakScenario.bg;
  const critical = mood.reason === 'critical-hunger' || mood.reason === 'critical-sleep';
  const background = resolveBackground(stateBg, mood.absence.tier.bg, at, {critical, asleep: mood.asleep, desaturate: !!mood.absence.tier.desaturate && mood.priority === 3});

  // Exactly one message, by the configured priority.
  const m: Record<string, string> = {...mood.messages};
  if (streak.state === 'S05' || streak.state === 'S06') m.streakUrgent = streakScenario.message;
  if (streak.state === 'S04') m.streakWarn = streakScenario.message;
  if (streak.state === 'S08') m.milestone = streakScenario.message.replace('{count}', formatStreak(streak.count));
  if (streak.state === 'S07') m.streakBroken = streakScenario.message;
  if (streak.state === 'S01') m.streakNew = streakScenario.message;
  if (streak.state === 'S02') m.streakPending = streakScenario.message;
  if (streak.state === 'S03') m.streakDone = streakScenario.message;
  if (m.welcome && m.critical && !m.special) m.critical = `${m.welcome} ${m.critical}`; // K14: welcome allowed, warning kept.
  const order: string[] = [...C.messagePriority];
  order.splice(order.indexOf('absence') + 1, 0, 'streakWarn');
  let message = input.ready ? '' : 'Oyunu açınca güncellenirim.';
  if (input.ready) for (const key of order) if (m[key]) { message = m[key]; break; }

  const n = mood.needs;
  const stat = (id: 'hunger' | 'joy' | 'sleep', value: number | undefined): StatModel => {
    const base = C.stats[id];
    const critical = value !== undefined && mood.known && (id === 'joy' ? value < 10 : value >= C.criticalNeed);
    const emphasized = value !== undefined && mood.known && (id === 'joy' ? value < C.lowJoy : value >= C.emphasizedNeed);
    return {id, label: base.label, icon: base.icon, value: mood.known && value !== undefined ? value : null, text: mood.known && value !== undefined ? `%${value}` : '—',
      color: critical ? C.stats.critical.color : base.color, track: critical ? C.stats.critical.track : base.track, critical, emphasized};
  };
  return {
    at,
    scenario: {streak: streak.state, absence: mood.absence.tier.scenario || mood.absence.tier.id, joy: mood.codes.joy, hunger: mood.codes.hunger, sleep: mood.codes.sleep, special: mood.special, welcome: mood.welcome || undefined, combo: mood.combo},
    background: {key: background.key, base: background.base, ink: background.ink, panel: background.panel, dark: background.dark, overlay: background.overlay, desaturate: background.desaturate},
    streak: {state: streak.state, count: streak.count, text: formatStreak(streak.count), tier: streak.tier, flame: streak.flame, alpha: streak.alpha, ring: streak.ring, check: streak.check, crown: streak.crown, deadlineAt: streak.deadlineAt, previous: streak.previous, uncertain: streak.uncertain},
    pose: {id: input.ready ? mood.pose : 'normal', reason: input.ready ? mood.reason : 'no-data', priority: mood.priority},
    props: input.ready ? pickProps(props) : [],
    stats: [stat('hunger', n.hunger), stat('joy', n.joy), stat('sleep', n.sleep)],
    message,
    stale: input.observedAt > 0 && at - input.observedAt > C.staleAfterHours * HOUR,
    codes: mood.codes,
  };
}

/** Instants where the picture can change without new data (day change, deadlines, absence tiers…). */
export function boundaryTimes(input: WidgetInput, from: number, until: number) {
  const out: number[] = [];
  const day = streakDay(from);
  for (let d = day; d <= streakDay(until) + 1; d++) {
    const end = (d + 1) * DAY - STREAK_DAY_OFFSET;
    out.push(end, end - C.streakDangerHours.warn * HOUR, end - C.streakDangerHours.danger * HOUR, end - C.streakDangerHours.urgent * HOUR);
  }
  const start = new Date(from); start.setMinutes(0, 0, 0);
  for (let t = start.getTime(); t <= until; t += HOUR) if (C.timeOfDay.some(x => x.fromHour === new Date(t).getHours())) out.push(t);
  if (input.lastVisitAt !== undefined) for (const t of C.absenceTiers) out.push(input.lastVisitAt + t.fromHours * HOUR);
  if (input.lastCareAt !== undefined) out.push(input.lastCareAt + C.partnerCareWindowHours * HOUR);
  if (input.restUntil !== undefined) out.push(input.restUntil, input.restUntil + C.justWokeMinutes * 60000);
  if (input.lastFedAt !== undefined) out.push(input.lastFedAt + C.justFedMinutes * 60000);
  if (input.returnedAt !== undefined) out.push(Math.max(input.returnedAt, input.lastVisitAt || 0) + C.welcomeHours * HOUR);
  out.push(input.observedAt + C.staleAfterHours * HOUR);
  return out.filter(t => t > from && t <= until);
}

/** WidgetUpdateManager: precomputed frames (dense for a day, sparse up to two weeks), deduplicated. */
export function buildTimeline(raw: WidgetInput, now: number, previous: Codes = {}) {
  const input = normalizeInput(raw);
  const t = C.timeline;
  const until = now + t.sparseDays * DAY;
  const times = new Set<number>([now]);
  for (let x = now + t.denseStepMinutes * 60000; x <= now + t.denseHours * HOUR; x += t.denseStepMinutes * 60000) times.add(x);
  for (let x = now + t.denseHours * HOUR; x <= until; x += t.sparseStepHours * HOUR) times.add(x);
  for (const b of boundaryTimes(input, now, until)) times.add(b);
  const frames: RenderModel[] = [];
  let codes = previous;
  for (const at of [...times].sort((a, b) => a - b)) {
    const frame = resolveWidgetState(input, at, codes);
    codes = frame.codes;
    const last = frames[frames.length - 1];
    if (last && sameFrame(last, frame)) continue;
    frames.push(frame);
  }
  return frames;
}
const sameFrame = (a: RenderModel, b: RenderModel) => JSON.stringify({...a, at: 0}) === JSON.stringify({...b, at: 0});
