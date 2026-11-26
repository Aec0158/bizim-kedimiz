// Central scenario config for the dynamic widget (V2). Every threshold, colour, message,
// pose mapping and asset fallback lives here so new poses/backgrounds/streak levels can be
// added without touching the resolver or renderers. Widget-layer only: game mechanics and
// the shared streak rule are untouched (see src/domain.js and src/partnerStreak.js).

export const HOUR = 3600000;
export const DAY = 86400000;
/** Mirror of src/partnerStreak.js: the streak day starts at 00:00 Türkiye time (UTC+3). */
export const STREAK_DAY_OFFSET = 10800000;
/** Mirror of src/domain.js decayPerHour (game values: fullness, joy, energy). A unit test keeps them equal. */
export const GAME_DECAY_PER_HOUR = {hunger: 4, joy: 2, energy: 3} as const;

export type Band = {id: string; min: number; max: number};

export const WIDGET_CONFIG = {
  /** Value bands keep this many points of hysteresis around their edges. */
  hysteresis: 3,
  /** Widget-side need extrapolation stops here; later frames hold values and show the stale mark. */
  extrapolateMaxHours: 12,
  staleAfterHours: 6,
  justFedMinutes: 15,
  justWokeMinutes: 30,
  welcomeHours: 3,
  /** The welcome-back moment never lasts longer than this after the return, however often the app is reopened. */
  welcomeMaxHours: 12,
  welcomeAfterAbsenceHours: 72,
  /** If anyone cared for the shared cat this recently, the absence tier is capped (two-player rule). */
  partnerCareWindowHours: 24,
  partnerCareCapTier: 'A24',
  timeline: {denseHours: 24, denseStepMinutes: 30, sparseDays: 14, sparseStepHours: 3},

  /** Açlık and Uyku: higher = more need. Mutluluk: higher = happier. */
  hungerBands: [
    {id: 'F01', min: 0, max: 19}, {id: 'F02', min: 20, max: 39}, {id: 'F03', min: 40, max: 59},
    {id: 'F04', min: 60, max: 79}, {id: 'F05', min: 80, max: 94}, {id: 'F06', min: 95, max: 100},
  ] as Band[],
  sleepBands: [
    {id: 'U01', min: 0, max: 19}, {id: 'U02', min: 20, max: 39}, {id: 'U03', min: 40, max: 59},
    {id: 'U04', min: 60, max: 79}, {id: 'U05', min: 80, max: 94}, {id: 'U06', min: 95, max: 100},
  ] as Band[],
  joyBands: [
    {id: 'M06', min: 0, max: 9}, {id: 'M05', min: 10, max: 29}, {id: 'M04', min: 30, max: 49},
    {id: 'M03', min: 50, max: 74}, {id: 'M02', min: 75, max: 89}, {id: 'M01', min: 90, max: 100},
  ] as Band[],
  criticalNeed: 80,
  emphasizedNeed: 60,
  lowJoy: 30,
  highJoy: 75,

  /** Hours since THIS player's last foreground session. */
  absenceTiers: [
    {id: 'A0', fromHours: 0, bg: 'vividPurple', message: 'Yine birlikteyiz!'},
    {id: 'A1', fromHours: 1, bg: 'purple', message: 'Her şey yolunda.'},
    {id: 'A6', fromHours: 6, bg: 'lavender', message: 'Ne yapıyorsun?'},
    {id: 'A12', fromHours: 12, bg: 'palePurple', message: 'Biraz vakit geçirelim mi?', pose: 'curious', scenario: 'A01'},
    {id: 'A24', fromHours: 24, bg: 'bluePurple', message: 'Seni özledim.', pose: 'missYou', scenario: 'A02'},
    {id: 'A48', fromHours: 48, bg: 'paleBlue', message: 'Seni bekliyorum.', pose: 'waitingToys', props: ['toy_mouse', 'toy_ball'], scenario: 'A03'},
    {id: 'A72', fromHours: 72, bg: 'greyPurple', message: 'Uzun zaman oldu.', pose: 'hurt', desaturate: true, scenario: 'A04'},
    {id: 'A120', fromHours: 120, bg: 'darkGreyBlue', message: 'Birlikte vakit geçirebiliriz.', pose: 'blanketWrapped', props: ['blanket'], scenario: 'A05'},
    {id: 'A168', fromHours: 168, bg: 'calmNight', message: 'Geri dönmek ister misin?', pose: 'waitingInBed', props: ['pillow', 'blanket'], scenario: 'A06'},
    {id: 'A336', fromHours: 336, bg: 'paleNight', message: 'Her zaman buradayım.', pose: 'restingCalm', props: ['pillow'], scenario: 'A06'},
  ] as {id: string; fromHours: number; bg: string; message: string; pose?: string; props?: string[]; desaturate?: boolean; scenario?: string}[],

  /** Streak length → flame (10 levels). Streak never changes the cat's pose. */
  flameTiers: [
    {tier: 0, from: 0, flame: 'wv2_flame_0', label: 'gri'},
    {tier: 1, from: 1, flame: 'wv2_flame_1', label: 'küçük turuncu'},
    {tier: 2, from: 3, flame: 'wv2_flame_2', label: 'turuncu kıvılcım'},
    {tier: 3, from: 7, flame: 'wv2_flame_3', label: 'altın parçacık'},
    {tier: 4, from: 14, flame: 'wv2_flame_4', label: 'kırmızı-altın'},
    {tier: 5, from: 30, flame: 'wv2_flame_5', label: 'mor büyülü'},
    {tier: 6, from: 60, flame: 'wv2_flame_6', label: 'mor-mavi kristal'},
    {tier: 7, from: 100, flame: 'wv2_flame_7', label: 'mavi efsanevi'},
    {tier: 8, from: 200, flame: 'wv2_flame_8', label: 'altın-beyaz taç'},
    {tier: 9, from: 365, flame: 'wv2_flame_9', label: 'gökkuşağı yıl dönümü'},
  ],
  milestones: [7, 14, 30, 60, 100, 200, 365],
  streakDangerHours: {warn: 6, danger: 3, urgent: 1},

  /** Local time-of-day atmosphere (secondary layer). */
  timeOfDay: [
    {id: 'night', fromHour: 0, bg: 'navyNight', overlay: 'wv2_atm_night'},
    {id: 'morning', fromHour: 6, bg: 'peachMorning', overlay: 'wv2_atm_morning'},
    {id: 'day', fromHour: 10, bg: 'mintDay', overlay: 'wv2_atm_day'},
    {id: 'sunset', fromHour: 17, bg: 'sunset', overlay: 'wv2_atm_sunset'},
    {id: 'evening', fromHour: 21, bg: 'eveningPurple', overlay: 'wv2_atm_evening'},
  ],

  /** Background palette: solid base + shared sheen overlay (Glance has no gradients). */
  backgrounds: {
    vividPurple: {base: '#7B4FD6', ink: '#FFFFFF', panel: '#5E36B5', dark: true},
    warmPurple: {base: '#9A5CC9', ink: '#FFFFFF', panel: '#7C43AC', dark: true},
    purple: {base: '#7E62C9', ink: '#FFFFFF', panel: '#644BAE', dark: true},
    lavender: {base: '#BDA8F0', ink: '#3C2A63', panel: '#A68DE3', dark: false},
    palePurple: {base: '#CDB9EC', ink: '#3C2A63', panel: '#B7A0E0', dark: false},
    palePinkPurple: {base: '#E3B8E2', ink: '#4A2A55', panel: '#D19ED2', dark: false},
    bluePurple: {base: '#6E73D2', ink: '#FFFFFF', panel: '#575CB8', dark: true},
    paleBlue: {base: '#A9C3EA', ink: '#283C63', panel: '#8FAEDD', dark: false},
    greyBlue: {base: '#8A97B8', ink: '#FFFFFF', panel: '#73809F', dark: true},
    greyPurple: {base: '#A69AB9', ink: '#FFFFFF', panel: '#8D80A3', dark: true},
    darkGreyBlue: {base: '#4F5A78', ink: '#FFFFFF', panel: '#3F4964', dark: true},
    calmNight: {base: '#2E2F63', ink: '#FFFFFF', panel: '#25264F', dark: true},
    paleNight: {base: '#4A4C86', ink: '#FFFFFF', panel: '#3C3E70', dark: true},
    navyNight: {base: '#1F2350', ink: '#FFFFFF', panel: '#191C42', dark: true},
    eveningPurple: {base: '#3E2A6E', ink: '#FFFFFF', panel: '#321F5C', dark: true},
    sleepNavy: {base: '#232655', ink: '#FFFFFF', panel: '#1B1D45', dark: true},
    peachMorning: {base: '#FFC9A3', ink: '#5A3426', panel: '#F6B184', dark: false},
    mintDay: {base: '#8ED9C8', ink: '#1F4A47', panel: '#6FC6B3', dark: false},
    sunset: {base: '#F59A86', ink: '#4E2233', panel: '#E37E6E', dark: false},
    mint: {base: '#A6E6CF', ink: '#1F4A47', panel: '#86D6BA', dark: false},
    hungryAmber: {base: '#E39A5B', ink: '#4A2512', panel: '#CF8045', dark: false},
    sleepyNight: {base: '#5A4AA6', ink: '#FFFFFF', panel: '#4A3C8F', dark: true},
    softGrey: {base: '#B8AFC9', ink: '#3A3150', panel: '#A399B8', dark: false},
    celebrate: {base: '#8B5CF6', ink: '#FFFFFF', panel: '#6D3FD8', dark: true},
    anniversary: {base: '#E9B949', ink: '#4A3208', panel: '#D7A332', dark: false},
  } as Record<string, {base: string; ink: string; panel: string; dark: boolean}>,

  /** Happiness → background and message (M01..M06). */
  joyScenarios: {
    M01: {bg: 'mint', message: 'Bugün harika hissediyorum!', pose: 'veryHappy', props: ['hearts', 'stars']},
    M02: {bg: 'warmPurple', message: 'Keyfim yerinde!', pose: 'smiling'},
    M03: {bg: 'purple', message: 'Birlikte vakit geçirelim.', pose: 'normal'},
    M04: {bg: 'palePinkPurple', message: 'Beni biraz sever misin?', pose: 'pawOut'},
    M05: {bg: 'greyBlue', message: 'Biraz ilgiye ihtiyacım var.', pose: 'sad'},
    M06: {bg: 'softGrey', message: 'Birlikte biraz vakit geçirebiliriz.', pose: 'withdrawn', props: ['blanket']},
  } as Record<string, {bg: string; message: string; pose: string; props?: string[]}>,
  hungerScenarios: {
    F01: {message: 'Karnım doydu!', pose: 'full'},
    F02: {message: '', pose: 'normal'},
    F03: {message: 'Biraz mama iyi gider.', pose: 'normal', props: ['food_thought']},
    F04: {message: 'Mama zamanı!', pose: 'askingFood', props: ['bowl_empty']},
    F05: {message: 'Çok acıktım.', pose: 'pointingBowl', props: ['bowl_empty'], bg: 'hungryAmber'},
    F06: {message: 'Mama kabım boş.', pose: 'veryHungry', props: ['bowl_empty'], bg: 'hungryAmber'},
    F07: {message: 'Mmm, çok lezzetliydi!', pose: 'eating', props: ['bowl_full', 'sparkles']},
  } as Record<string, {message: string; pose: string; props?: string[]; bg?: string}>,
  sleepScenarios: {
    U01: {message: '', pose: 'energetic'},
    U02: {message: '', pose: 'normal'},
    U03: {message: 'Biraz yoruldum.', pose: 'slightlySleepy'},
    U04: {message: 'Uyku vakti yaklaşıyor.', pose: 'yawning', props: ['zzz'], bg: 'sleepyNight'},
    U05: {message: 'Biraz dinlenmeliyim.', pose: 'verySleepy', props: ['pillow'], bg: 'sleepyNight'},
    U06: {message: 'Uykuya ihtiyacım var.', pose: 'dozing', props: ['pillow', 'zzz'], bg: 'sleepyNight'},
    U07: {message: '{name} uyuyor.', pose: 'sleeping', props: ['pillow', 'zzz', 'moon'], bg: 'sleepNavy'},
    U08: {message: 'Günaydın!', pose: 'stretching', props: ['sun_small'], bg: 'peachMorning'},
  } as Record<string, {message: string; pose: string; props?: string[]; bg?: string}>,
  streakScenarios: {
    S01: {message: 'İlk serimizi başlatalım!', bg: 'mint'},
    S02: {message: 'Bugünkü serimiz hazır!'},
    S03: {message: 'Bir gün daha birlikte!'},
    S04: {message: 'Serimizi unutmayalım.', ring: 'wv2_ring_warn'},
    S05: {message: 'Seri için son birkaç saat!', ring: 'wv2_ring_danger'},
    S06: {message: 'Bugünkü seri bitmek üzere.', ring: 'wv2_ring_urgent'},
    S07: {message: 'Yeniden başlayalım mı?', bg: 'greyPurple'},
    S08: {message: '{count} gün! Birlikte başardık!', bg: 'celebrate', props: ['confetti']},
  } as Record<string, {message: string; ring?: string; bg?: string; props?: string[]}>,
  welcome: {message: 'Tekrar görüşmek güzel!', pose: 'welcoming', props: ['hearts']},

  /**
   * Message priority (first match wins; only ONE message is ever shown).
   * Ids: special, streakUrgent, critical, welcome, milestone, absence, lowJoy, need, streakBroken,
   * streakPending, recentVisit, joyStrong (M01/M04), streakDone, joy (M02/M03), visit.
   */
  messagePriority: ['special', 'streakUrgent', 'critical', 'welcome', 'milestone', 'absence', 'lowJoy', 'need',
    'streakBroken', 'streakNew', 'streakPending', 'recentVisit', 'joyStrong', 'streakDone', 'joy', 'full', 'visit'],

  /** Stat rows (right side). Colours: orange / pink / lavender; critical turns red-orange. */
  stats: {
    hunger: {label: 'Açlık', icon: 'wv2_ic_hunger', color: '#FF9F43', track: '#FFE3C7'},
    joy: {label: 'Mutluluk', icon: 'wv2_ic_joy', color: '#FF6FA5', track: '#FFD9E7'},
    sleep: {label: 'Uyku', icon: 'wv2_ic_sleep', color: '#A88BFA', track: '#E7DEFF'},
    critical: {color: '#FF4D2E', track: '#FFD3C7'},
  },

  /** Prop/effect slots so props never overlap: bottom-left, bottom-right, top, overlay. */
  props: {
    bowl_empty: {slot: 'bl', drawable: 'wv2_bowl_empty'},
    bowl_full: {slot: 'bl', drawable: 'wv2_bowl_full'},
    food_thought: {slot: 'top', drawable: 'wv2_food_thought'},
    pillow: {slot: 'br', drawable: 'wv2_pillow'},
    blanket: {slot: 'over', drawable: 'wv2_blanket'},
    toy_mouse: {slot: 'bl', drawable: 'wv2_toy_mouse'},
    toy_ball: {slot: 'br', drawable: 'wv2_toy_ball'},
    hearts: {slot: 'top', drawable: 'wv2_fx_hearts'},
    stars: {slot: 'top2', drawable: 'wv2_fx_stars'},
    sparkles: {slot: 'top2', drawable: 'wv2_fx_sparkles'},
    confetti: {slot: 'sky', drawable: 'wv2_fx_confetti'},
    zzz: {slot: 'top', drawable: 'wv2_fx_zzz'},
    moon: {slot: 'top2', drawable: 'wv2_fx_moon'},
    sun_small: {slot: 'top2', drawable: 'wv2_fx_sun'},
    crown: {slot: 'top2', drawable: 'wv2_crown'},
  } as Record<string, {slot: string; drawable: string}>,

  /**
   * Semantic poses (spec §13, 30 poses) → rendered sprite. Sprites are rendered offline from the
   * real rig by scripts/render-widget-poses.gd. Missing sprites fall back along SPRITE_FALLBACK and finally
   * to the SAME cat's base portrait — never to another cat.
   */
  poses: {
    normal: 'normal', smiling: 'happy', veryHappy: 'joyful', laughing: 'laugh', celebrating: 'celebrate',
    pawsUp: 'paws_up', energetic: 'paws_up', curious: 'curious', wantsAttention: 'attention', pawOut: 'pawout',
    missYou: 'miss_you', hurt: 'hurt', sad: 'sad', withdrawn: 'sad', blanketWrapped: 'blanket', waiting: 'waiting',
    waitingToys: 'waiting', waitingInBed: 'dozing', restingCalm: 'content', askingFood: 'hungry',
    pointingBowl: 'pointing', veryHungry: 'very_hungry', eating: 'eating', full: 'content', slightlySleepy: 'sleepy',
    yawning: 'yawn', verySleepy: 'dozing', dozing: 'dozing', sleeping: 'sleeping', huggingPillow: 'pillow',
    justWoke: 'wake', stretching: 'stretch', hungrySleepy: 'hungry_sleepy', hungrySad: 'hungry_sad', happySleepy: 'happy_sleepy',
    welcoming: 'welcome',
  } as Record<string, string>,
} as const;

export const POSE_SPRITES = ['normal', 'happy', 'joyful', 'celebrate', 'curious', 'pawout', 'waiting', 'sad', 'hungry',
  'eating', 'content', 'sleepy', 'yawn',  'dozing', 'sleeping', 'stretch', 'laugh', 'paws_up', 'attention', 'miss_you', 'hurt', 'blanket',
  'pointing', 'very_hungry', 'pillow', 'wake', 'hungry_sleepy', 'hungry_sad', 'happy_sleepy', 'welcome'] as const;
export const SPRITE_FALLBACK: Record<string, string> = {
  happy: 'normal', joyful: 'happy', celebrate: 'joyful', curious: 'normal', pawout: 'curious', waiting: 'sad',
  sad: 'normal', hungry: 'pawout', eating: 'content', content: 'happy', sleepy: 'content', yawn: 'sleepy',
  dozing: 'sleepy', sleeping: 'dozing', stretch: 'yawn', laugh: 'joyful', paws_up: 'celebrate',
  attention: 'pawout', miss_you: 'waiting', hurt: 'sad', blanket: 'dozing', pointing: 'pawout',
  very_hungry: 'hungry', pillow: 'content', wake: 'stretch', hungry_sleepy: 'yawn',
  hungry_sad: 'sad', happy_sleepy: 'content', welcome: 'pawout',
};
/** Every drawable the renderer may reference; the asset test checks each one exists. */
export const DECOR_DRAWABLES = [...new Set([
  'wv2_sheen', 'wv2_desat',
  ...WIDGET_CONFIG.flameTiers.map(t => t.flame), 'wv2_flame_out',
  'wv2_ring_warn', 'wv2_ring_danger', 'wv2_ring_urgent', 'wv2_check', 'wv2_crown',
  ...WIDGET_CONFIG.timeOfDay.map(t => t.overlay),
  ...new Set(Object.values(WIDGET_CONFIG.props).map(p => p.drawable)),
  'wv2_ic_hunger', 'wv2_ic_joy', 'wv2_ic_sleep', 'wv2_ic_alert',
])];
