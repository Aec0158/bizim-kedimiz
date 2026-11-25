// Authors the home-screen widget's decor art (flames, rings, props, effects, atmospheres, icons)
// as hand-written SVG and rasterises it to transparent PNGs with the project's Playwright Chromium.
// Original art for Bizim Kedimiz (no third-party or generated images). Output:
//   mobile/assets/widget/drawable/wv2_*.png  (bundled into the Android app as drawables)
// Run: node scripts/build-widget-art.mjs
import {chromium} from '@playwright/test'
import {mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import path from 'node:path'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const out = path.join(root, 'mobile/assets/widget/drawable')
mkdirSync(out, {recursive: true})

const FLAME = 'M50 6 C59 24 82 36 82 64 C82 88 67 106 50 106 C33 106 18 88 18 64 C18 50 26 41 32 31 C34 43 39 48 44 49 C41 33 43 18 50 6 Z'
const INNER = 'M50 50 C55 61 67 67 67 81 C67 94 59 102 50 102 C41 102 33 94 33 82 C33 72 39 67 42 61 C44 69 47 72 50 72 C48 64 47 57 50 50 Z'
const star = (x, y, r, fill, rot = 0) => `<path transform="translate(${x} ${y}) rotate(${rot}) scale(${r / 10})" d="M0 -10 C1.6 -3 3 -1.6 10 0 C3 1.6 1.6 3 0 10 C-1.6 3 -3 1.6 -10 0 C-3 -1.6 -1.6 -3 0 -10Z" fill="${fill}"/>`
const dot = (x, y, r, fill, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" opacity="${o}"/>`
const gem = (x, y, s, fill) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -8 L5 -2 L0 9 L-5 -2 Z" fill="${fill}" stroke="#ffffff" stroke-width=".8" stroke-opacity=".8"/>`
const crownPath = (x, y, s, fill = '#FFC93C', stroke = '#E59A1B') => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-20 8 L-22 -10 L-10 -1 L0 -16 L10 -1 L22 -10 L20 8 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round"/><rect x="-20" y="6" width="40" height="7" rx="3" fill="${fill}" stroke="${stroke}" stroke-width="2.4"/>${dot(0, -16, 3, '#FF6FA5')}${dot(-22, -10, 2.6, '#7BD3FF')}${dot(22, -10, 2.6, '#7BD3FF')}</g>`

function flame({outer, outer2, inner, inner2, glow, scale = 1, extra = '', back = ''}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 112" width="180" height="200">
  <defs>
   <linearGradient id="o" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${outer2}"/><stop offset="1" stop-color="${outer}"/></linearGradient>
   <linearGradient id="i" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${inner2}"/><stop offset="1" stop-color="${inner}"/></linearGradient>
   <radialGradient id="g" cx=".5" cy=".62" r=".5"><stop offset="0" stop-color="${glow}" stop-opacity=".55"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="50" cy="66" rx="50" ry="48" fill="url(#g)"/>
  ${back}
  <g transform="translate(50 106) scale(${scale}) translate(-50 -106)">
   <path d="${FLAME}" fill="url(#o)" stroke="#ffffff" stroke-opacity=".35" stroke-width="1.5"/>
   <path d="${INNER}" fill="url(#i)"/>
   <ellipse cx="38" cy="62" rx="5" ry="10" fill="#ffffff" opacity=".35" transform="rotate(18 38 62)"/>
  </g>
  ${extra}
 </svg>`
}

const rainbow = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 112" width="180" height="200"><defs>
 <linearGradient id="r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF5E8A"/><stop offset=".25" stop-color="#FFB443"/><stop offset=".5" stop-color="#FFE45C"/><stop offset=".7" stop-color="#5EE0A8"/><stop offset=".85" stop-color="#5AB8FF"/><stop offset="1" stop-color="#A47BFF"/></linearGradient>
 <radialGradient id="g" cx=".5" cy=".62" r=".5"><stop offset="0" stop-color="#FFE9A8" stop-opacity=".75"/><stop offset="1" stop-color="#FFE9A8" stop-opacity="0"/></radialGradient></defs>
 <ellipse cx="50" cy="66" rx="50" ry="48" fill="url(#g)"/>
 <path d="${FLAME}" fill="url(#r)" stroke="#ffffff" stroke-width="2"/><path d="${INNER}" fill="#FFFBEA"/>
 <ellipse cx="38" cy="62" rx="5" ry="10" fill="#ffffff" opacity=".45" transform="rotate(18 38 62)"/>
 ${crownPath(50, 12, .55)}${star(12, 30, 6, '#FFE45C')}${star(88, 40, 7, '#FF8FB8')}${star(10, 84, 5, '#7BD3FF')}${star(91, 88, 5, '#A47BFF')}${dot(22, 18, 2, '#fff')}${dot(80, 20, 2, '#fff')}
</svg>`

const flames = {
  wv2_flame_0: flame({outer: '#9E97AE', outer2: '#C7C1D3', inner: '#D7D2E0', inner2: '#ECE9F2', glow: '#C7C1D3', scale: .82}),
  wv2_flame_1: flame({outer: '#FF7A1A', outer2: '#FFA24A', inner: '#FFC65C', inner2: '#FFE7A3', glow: '#FFB36B', scale: .8}),
  wv2_flame_2: flame({outer: '#FF6A12', outer2: '#FF9A3A', inner: '#FFC14D', inner2: '#FFEBA6', glow: '#FFA35A', scale: .9,
    extra: dot(20, 44, 2.6, '#FFB347') + dot(82, 52, 2.2, '#FFC870') + dot(86, 30, 1.8, '#FF9A3A') + dot(14, 70, 1.8, '#FFC870')}),
  wv2_flame_3: flame({outer: '#FF8A00', outer2: '#FFC21A', inner: '#FFE04D', inner2: '#FFF8CF', glow: '#FFD45C',
    extra: star(14, 40, 5, '#FFD54A') + star(88, 50, 6, '#FFD54A') + dot(22, 20, 2.4, '#FFE27A') + dot(80, 22, 2, '#FFE27A') + dot(10, 76, 2, '#FFC21A')}),
  wv2_flame_4: flame({outer: '#E8311E', outer2: '#FF6A2A', inner: '#FFB627', inner2: '#FFF0A0', glow: '#FF7B4A',
    back: `<path d="M20 100 C8 86 10 66 22 56 C22 70 28 76 34 80 Z" fill="#FF7A2A"/><path d="M80 100 C92 86 90 66 78 56 C78 70 72 76 66 80 Z" fill="#FF7A2A"/>`,
    extra: star(16, 34, 5, '#FFC93C') + star(86, 38, 5.5, '#FFC93C') + dot(28, 16, 2.4, '#FFB627') + dot(74, 14, 2, '#FFB627')}),
  wv2_flame_5: flame({outer: '#7A3CF0', outer2: '#B06BFF', inner: '#F2A8FF', inner2: '#FFF0FF', glow: '#C69BFF',
    extra: star(12, 36, 6.5, '#FFD54A') + star(88, 46, 6, '#E6B8FF') + star(18, 86, 4.5, '#FFD54A') + star(86, 90, 4.5, '#C69BFF') + dot(30, 14, 2, '#fff') + dot(72, 16, 2, '#FFE27A')}),
  wv2_flame_6: flame({outer: '#4B4FE0', outer2: '#8A6BFF', inner: '#8FD8FF', inner2: '#F0FBFF', glow: '#8FA8FF',
    extra: gem(13, 42, 1.1, '#9FE3FF') + gem(88, 50, 1.25, '#C6A8FF') + gem(18, 86, .8, '#9FE3FF') + gem(84, 90, .85, '#C6A8FF') + dot(30, 16, 2, '#fff')}),
  wv2_flame_7: flame({outer: '#1E6BFF', outer2: '#46A8FF', inner: '#8FF0FF', inner2: '#FFFFFF', glow: '#6FC3FF',
    back: `<ellipse cx="50" cy="70" rx="46" ry="14" fill="none" stroke="#9FE3FF" stroke-width="2" opacity=".8" transform="rotate(-12 50 70)"/>`,
    extra: star(14, 34, 6, '#BDF4FF') + star(88, 42, 5, '#FFFFFF') + dot(20, 60, 1.6, '#fff') + dot(84, 74, 1.6, '#fff') + dot(28, 14, 1.6, '#fff') + dot(76, 18, 2, '#BDF4FF')}),
  wv2_flame_8: flame({outer: '#F2A900', outer2: '#FFD84A', inner: '#FFF6CF', inner2: '#FFFFFF', glow: '#FFE89A',
    extra: crownPath(50, 14, .62) + star(12, 44, 5.5, '#FFE27A') + star(88, 50, 5.5, '#FFFFFF') + dot(16, 84, 2, '#FFE27A') + dot(86, 86, 2, '#FFE27A')}),
  wv2_flame_9: rainbow,
  wv2_flame_out: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 112" width="180" height="200">
   <path d="M52 58 C40 50 58 40 48 28 C42 20 52 12 48 4" fill="none" stroke="#C9C3D6" stroke-width="5" stroke-linecap="round" opacity=".75"/>
   <path d="M60 62 C68 52 56 44 64 34" fill="none" stroke="#DAD5E3" stroke-width="3.5" stroke-linecap="round" opacity=".6"/>
   <path d="M30 98 C30 82 40 74 50 66 C60 74 70 82 70 98 C70 104 62 108 50 108 C38 108 30 104 30 98 Z" fill="#8E879E"/>
   <path d="M40 100 C40 90 46 84 50 80 C54 84 60 90 60 100 C60 104 56 106 50 106 C44 106 40 104 40 100Z" fill="#A9A2B8"/>
   ${dot(50, 96, 3, '#FF9A6B', .7)}</svg>`,
}

const ring = (c1, c2, w = 7) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200"><defs>
 <radialGradient id="g" cx=".5" cy=".5" r=".5"><stop offset=".62" stop-color="${c1}" stop-opacity="0"/><stop offset=".8" stop-color="${c1}" stop-opacity=".45"/><stop offset="1" stop-color="${c1}" stop-opacity="0"/></radialGradient></defs>
 <circle cx="50" cy="50" r="49" fill="url(#g)"/><circle cx="50" cy="50" r="41" fill="none" stroke="${c2}" stroke-width="${w}" stroke-dasharray="14 7" stroke-linecap="round" opacity=".95"/></svg>`

const sky = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 200" width="880" height="400">${body}</svg>`
const cloud = (x, y, s, o = .9) => `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o}"><path d="M-30 10 C-42 10 -42 -8 -28 -8 C-26 -22 -6 -24 0 -12 C6 -22 26 -18 24 -4 C38 -6 38 10 26 10 Z" fill="#ffffff"/></g>`
const moon = (x, y, r, fill = '#FFE9A8') => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="${fill}"/><circle cx="${r * .45}" cy="${-r * .25}" r="${r * .85}" fill="#000" opacity="0"/><path d="M${r * .2} ${-r} A${r} ${r} 0 1 0 ${r} ${r * .3} A${r * .8} ${r * .8} 0 1 1 ${r * .2} ${-r}Z" fill="#FFF6D6" opacity=".55"/>${dot(-r * .35, r * .2, r * .14, '#F2D488')}${dot(r * .05, r * .5, r * .1, '#F2D488')}</g>`
const sun = (x, y, r, fill = '#FFD25A') => `<g transform="translate(${x} ${y})">${Array.from({length: 10}, (_, i) => `<rect x="-2.5" y="${-r - 13}" width="5" height="9" rx="2.5" fill="${fill}" opacity=".85" transform="rotate(${i * 36})"/>`).join('')}<circle r="${r}" fill="${fill}"/><circle r="${r * .62}" fill="#FFEDA8" opacity=".7"/></g>`

const atmospheres = {
  wv2_atm_morning: sky(`<defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE7B0" stop-opacity=".75"/><stop offset=".55" stop-color="#FFE7B0" stop-opacity="0"/></linearGradient></defs>
   <rect width="440" height="200" fill="url(#a)"/>${sun(250, 28, 16, '#FFC94D')}${cloud(300, 30, .7, .85)}${cloud(196, 22, .5, .7)}`),
  wv2_atm_day: sky(`<defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C9EEFF" stop-opacity=".6"/><stop offset=".5" stop-color="#C9EEFF" stop-opacity="0"/></linearGradient></defs>
   <rect width="440" height="200" fill="url(#a)"/>${sun(262, 24, 12, '#FFD84A')}${cloud(210, 22, .6, .9)}${cloud(300, 32, .45, .8)}`),
  wv2_atm_sunset: sky(`<defs><linearGradient id="a" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#FF8A5B" stop-opacity=".0"/><stop offset=".6" stop-color="#FFB27A" stop-opacity=".35"/><stop offset="1" stop-color="#FF7FA8" stop-opacity=".55"/></linearGradient></defs>
   <rect width="440" height="200" fill="url(#a)"/>${sun(258, 30, 14, '#FFA94D')}${cloud(204, 26, .55, .6)}`),
  wv2_atm_evening: sky(`${moon(262, 26, 12)}${star(206, 18, 4, '#FFF3C4')}${star(300, 40, 3, '#FFF3C4')}${dot(230, 44, 1.4, '#fff', .8)}${dot(318, 16, 1.4, '#fff', .8)}${dot(186, 34, 1.2, '#fff', .7)}`),
  wv2_atm_night: sky(`${moon(262, 26, 13, '#FFEDB8')}${star(198, 20, 4.5, '#FFF3C4')}${star(306, 44, 3.5, '#FFF3C4')}${star(226, 50, 2.6, '#DCE6FF')}${dot(240, 14, 1.5, '#fff', .9)}${dot(322, 18, 1.5, '#fff', .9)}${dot(182, 44, 1.2, '#fff', .7)}${dot(288, 62, 1.1, '#fff', .6)}`),
}

const sheen = sky(`<defs>
 <radialGradient id="l" cx=".12" cy="0" r=".9"><stop offset="0" stop-color="#ffffff" stop-opacity=".34"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
 <linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stop-color="#1B0F2E" stop-opacity="0"/><stop offset="1" stop-color="#1B0F2E" stop-opacity=".22"/></linearGradient>
 <radialGradient id="c" cx=".5" cy=".62" r=".32"><stop offset="0" stop-color="#ffffff" stop-opacity=".22"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient></defs>
 <rect width="440" height="200" fill="url(#l)"/><rect width="440" height="200" fill="url(#d)"/><ellipse cx="220" cy="128" rx="110" ry="80" fill="url(#c)"/>`)
const desat = sky(`<rect width="440" height="200" fill="#8C8798" opacity=".38"/>`)

const svg = (w, h, vb, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${w}" height="${h}">${body}</svg>`
const heart = (x, y, s, fill) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 8 C-10 0 -14 -6 -10 -11 C-7 -15 -2 -14 0 -10 C2 -14 7 -15 10 -11 C14 -6 10 0 0 8Z" fill="${fill}" stroke="#ffffff" stroke-width="1.6"/>`

const props = {
  wv2_bowl_empty: svg(150, 100, '0 0 150 100', `<ellipse cx="75" cy="88" rx="58" ry="8" fill="#000" opacity=".14"/>
   <path d="M18 46 L132 46 C130 72 112 88 75 88 C38 88 20 72 18 46 Z" fill="#FF8FB1"/><path d="M18 46 L132 46 C131 56 126 64 118 70 C100 62 50 62 32 70 C24 64 19 56 18 46Z" fill="#FFA9C4"/>
   <ellipse cx="75" cy="46" rx="57" ry="11" fill="#FFD3E1"/><ellipse cx="75" cy="47" rx="47" ry="7" fill="#E9AFC2"/>
   <path d="M60 70 C60 62 66 58 70 62 C74 58 80 62 80 70" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity=".8"/>`),
  wv2_bowl_full: svg(150, 110, '0 -10 150 110', `<ellipse cx="75" cy="88" rx="58" ry="8" fill="#000" opacity=".14"/>
   <path d="M30 46 C34 24 60 18 75 22 C92 16 118 26 120 46 Z" fill="#C9874E"/>${dot(52, 34, 6, '#D99A5C')}${dot(72, 28, 7, '#E3A867')}${dot(94, 34, 6, '#D99A5C')}${dot(62, 40, 5, '#B8743E')}${dot(86, 40, 5, '#B8743E')}
   <path d="M18 46 L132 46 C130 72 112 88 75 88 C38 88 20 72 18 46 Z" fill="#FF8FB1"/><path d="M18 46 L132 46 C131 56 126 64 118 70 C100 62 50 62 32 70 C24 64 19 56 18 46Z" fill="#FFA9C4"/>
   <path d="M60 70 C60 62 66 58 70 62 C74 58 80 62 80 70" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity=".8"/>`),
  wv2_food_thought: svg(130, 110, '0 0 130 110', `${dot(22, 98, 5, '#ffffff', .95)}${dot(34, 84, 8, '#ffffff', .95)}
   <path d="M40 64 C22 64 20 40 38 36 C38 16 64 10 74 22 C86 8 114 16 110 38 C126 42 122 66 104 64 Z" fill="#ffffff"/>
   <g transform="translate(74 42)"><path d="M-22 0 C-12 -12 8 -12 16 0 C8 12 -12 12 -22 0Z" fill="#FFA94D"/><path d="M14 0 L26 -9 L26 9Z" fill="#FFA94D"/>${dot(-12, -2, 2.6, '#4A2512')}<path d="M-2 -6 C2 -2 2 2 -2 6" fill="none" stroke="#E07B26" stroke-width="2"/></g>`),
  wv2_pillow: svg(160, 110, '0 0 160 110', `<ellipse cx="80" cy="98" rx="66" ry="8" fill="#000" opacity=".12"/>
   <path d="M14 40 C10 24 26 16 40 22 C66 12 96 12 120 22 C136 16 150 26 146 42 C152 62 150 80 138 90 C110 100 50 100 22 90 C10 80 8 62 14 40Z" fill="#B9A6FF"/>
   <path d="M24 44 C24 32 34 28 44 32 C66 24 96 24 116 32 C126 28 136 34 134 46 C138 62 136 74 128 80 C104 88 56 88 32 80 C24 74 20 62 24 44Z" fill="#CFC2FF"/>
   ${star(58, 56, 6, '#FFF3C4')}${star(100, 62, 5, '#FFF3C4')}${dot(80, 48, 2.4, '#ffffff', .8)}`),
  wv2_blanket: svg(300, 130, '0 0 300 130', `<path d="M10 40 C60 20 110 30 150 22 C190 14 240 24 290 40 L284 112 C230 126 70 126 16 112 Z" fill="#FF9FBF"/>
   <path d="M10 40 C60 20 110 30 150 22 C190 14 240 24 290 40 L289 52 C240 38 190 30 150 36 C110 42 60 32 11 54Z" fill="#FFC4D7"/>
   ${[40, 90, 140, 190, 240].map((x, i) => `<rect x="${x}" y="${58 + (i % 2) * 18}" width="20" height="20" rx="6" fill="#FFD9E6" opacity=".85"/>`).join('')}
   ${heart(70, 96, .9, '#FF6FA5')}${heart(220, 92, .8, '#FF6FA5')}`),
  wv2_toy_mouse: svg(110, 80, '0 0 110 80', `<ellipse cx="52" cy="72" rx="34" ry="5" fill="#000" opacity=".12"/>
   <path d="M20 60 C20 36 46 26 66 34 C80 40 86 54 84 66 L22 68 Z" fill="#B9B3C9"/>${dot(70, 30, 9, '#CFC9DC')}${dot(70, 30, 5, '#FFB3C8')}${dot(78, 52, 2.4, '#3A3150')}
   <path d="M20 64 C8 64 6 50 14 46" fill="none" stroke="#B9B3C9" stroke-width="4" stroke-linecap="round"/>${dot(86, 60, 3, '#FF8FB1')}`),
  wv2_toy_ball: svg(90, 90, '0 0 90 90', `<ellipse cx="45" cy="82" rx="28" ry="5" fill="#000" opacity=".12"/><circle cx="45" cy="46" r="32" fill="#FF8FB1"/>
   <path d="M16 36 C32 30 58 30 74 38 M14 52 C34 46 58 48 76 56 M28 20 C40 36 42 58 34 76 M58 16 C50 36 52 60 62 74" fill="none" stroke="#FFC4D7" stroke-width="3.5" stroke-linecap="round"/>
   <path d="M70 66 C82 74 86 82 80 86" fill="none" stroke="#FF8FB1" stroke-width="3" stroke-linecap="round"/>`),
  wv2_fx_hearts: svg(150, 120, '0 0 150 120', `${heart(36, 70, 1.7, '#FF6FA5')}${heart(110, 46, 1.4, '#FF8FB8')}${heart(76, 22, 1, '#FFB3CF')}${dot(128, 80, 3, '#ffffff', .8)}${dot(16, 36, 2.4, '#ffffff', .8)}`),
  wv2_fx_stars: svg(150, 120, '0 0 150 120', `${star(30, 40, 12, '#FFD54A')}${star(116, 70, 10, '#FFE27A')}${star(80, 18, 7, '#ffffff')}${dot(54, 90, 3, '#FFE27A')}${dot(136, 26, 2.4, '#ffffff')}`),
  wv2_fx_sparkles: svg(150, 120, '0 0 150 120', `${star(28, 70, 9, '#ffffff')}${star(118, 44, 11, '#FFF3C4')}${star(80, 20, 6, '#ffffff')}${dot(62, 96, 2.6, '#ffffff')}${dot(134, 90, 2.2, '#FFF3C4')}`),
  wv2_fx_zzz: svg(150, 120, '0 0 150 120', `<g font-family="Arial Rounded MT Bold, Nunito, Arial, sans-serif" font-weight="900" fill="#ffffff" stroke="#8C7BE0" stroke-width="2.5" paint-order="stroke">
   <text x="30" y="98" font-size="34">z</text><text x="70" y="66" font-size="44">z</text><text x="112" y="34" font-size="30">z</text></g>`),
  wv2_fx_moon: svg(90, 90, '0 0 90 90', `${moon(45, 45, 26, '#FFE9A8')}${star(80, 16, 6, '#FFF3C4')}${star(12, 76, 4.5, '#FFF3C4')}`),
  wv2_fx_sun: svg(90, 90, '0 0 90 90', sun(45, 45, 20, '#FFC94D')),
  wv2_fx_confetti: svg(600, 300, '0 0 300 150', Array.from({length: 46}, (_, i) => {
    const x = (i * 53) % 292 + 4, y = (i * 37) % 132 + 6, c = ['#FF6FA5', '#FFD54A', '#7BD3FF', '#A47BFF', '#5EE0A8', '#FF9F43'][i % 6]
    return i % 3 === 0 ? `<circle cx="${x}" cy="${y}" r="3" fill="${c}"/>` : `<rect x="${x}" y="${y}" width="${i % 2 ? 9 : 5}" height="4" rx="1.5" fill="${c}" transform="rotate(${(i * 47) % 180} ${x} ${y})"/>`
  }).join('')),
  wv2_crown: svg(96, 72, '-30 -24 60 44', crownPath(0, 0, 1.1)),
  wv2_check: svg(72, 72, '0 0 72 72', `<circle cx="36" cy="36" r="31" fill="#38C989" stroke="#ffffff" stroke-width="5"/><path d="M22 37 L32 47 L51 27" fill="none" stroke="#ffffff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`),
}

const icons = {
  wv2_ic_hunger: svg(64, 64, '0 0 64 64', `<path d="M27 37 L15 49" stroke="#E0A27A" stroke-width="10" stroke-linecap="round"/><path d="M27 37 L15 49" stroke="#FFF1E0" stroke-width="6" stroke-linecap="round"/>
   <circle cx="10" cy="47" r="6" fill="#FFF1E0" stroke="#E0A27A" stroke-width="2"/><circle cx="17" cy="54" r="6" fill="#FFF1E0" stroke="#E0A27A" stroke-width="2"/>
   <ellipse cx="38" cy="26" rx="20" ry="15" transform="rotate(-45 38 26)" fill="#FF9F43"/><ellipse cx="34" cy="22" rx="8" ry="4.5" transform="rotate(-45 34 22)" fill="#FFD2A3" opacity=".9"/>`),
  wv2_ic_joy: svg(64, 64, '0 0 64 64', heart(32, 30, 2.5, '#FF6FA5').replace('stroke="#ffffff" stroke-width="1.6"', '')),
  wv2_ic_sleep: svg(64, 64, '0 0 64 64', `<path d="M40 8 C24 10 12 22 12 36 C12 50 24 58 36 58 C46 58 54 52 58 44 C52 46 40 46 32 38 C24 30 30 14 40 8Z" fill="#A88BFA"/>${star(48, 18, 6, '#D9CCFF')}`),
  wv2_ic_alert: svg(64, 64, '0 0 64 64', `<circle cx="32" cy="32" r="28" fill="#FF4D2E" stroke="#ffffff" stroke-width="4"/><rect x="28" y="14" width="8" height="24" rx="4" fill="#fff"/><circle cx="32" cy="47" r="4.5" fill="#fff"/>`),
}

const all = {...flames, wv2_ring_warn: ring('#FFB547', '#FFB547'), wv2_ring_danger: ring('#FF6A3D', '#FF6A3D', 8), wv2_ring_urgent: ring('#B0204A', '#C2185B', 9),
  ...atmospheres, wv2_sheen: sheen, wv2_desat: desat, ...props, ...icons}

const browser = await chromium.launch()
const page = await browser.newPage({deviceScaleFactor: 1})
for (const [name, markup] of Object.entries(all)) {
  await page.setContent(`<html><body style="margin:0;background:transparent">${markup}</body></html>`)
  await page.locator('svg').screenshot({path: path.join(out, `${name}.png`), omitBackground: true})
}
await browser.close()
console.log(`wrote ${Object.keys(all).length} drawables to ${path.relative(root, out)}`)
