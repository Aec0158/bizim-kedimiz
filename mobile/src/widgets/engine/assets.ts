// WidgetAssetManager: maps the resolver's semantic poses to pre-rendered sprites of the SAME cat,
// with a fallback chain that ends at that cat's base portrait (never another cat), and packs the
// render model into the compact frame both renderers (Glance widget, web dev preview) consume.
import {SPRITE_FALLBACK, WIDGET_CONFIG as C} from './config.ts';
import type {RenderModel} from './resolver.ts';

export const BASE_SPRITE = 'base';

/** Resolves a semantic pose to an available sprite id, or BASE_SPRITE (same cat's portrait). */
export function spriteFor(pose: string, available: (sprite: string) => boolean) {
  let sprite: string | undefined = C.poses[pose] || 'normal';
  const seen = new Set<string>();
  while (sprite && !seen.has(sprite)) {
    if (available(sprite)) return sprite;
    seen.add(sprite);
    sprite = SPRITE_FALLBACK[sprite];
  }
  return available('normal') ? 'normal' : BASE_SPRITE;
}

/** Compact frame: short keys keep the stored widget props small (they are re-read on every render). */
export type CompactFrame = {
  t: number; bg: string; pn: string; ink: string; ov: string; ds: number;
  fl: string; fa: number; rg: string; ck: number; cr: number; sc: string; sb: string; dl: number;
  cat: string; pr: Record<string, string>;
  s: [string, string, string, number, string, string, number][];
  m: string; sl: number;
};

export function compactFrame(model: RenderModel, available: (sprite: string) => boolean): CompactFrame {
  const pr: Record<string, string> = {};
  for (const p of model.props) pr[p.slot] = p.drawable;
  return {
    t: model.at, bg: model.background.base, pn: model.background.panel, ink: model.background.ink,
    ov: model.background.overlay || '', ds: model.background.desaturate ? 1 : 0,
    fl: model.streak.flame, fa: model.streak.alpha, rg: model.streak.ring || '', ck: model.streak.check ? 1 : 0,
    cr: 0, sc: model.streak.text,
    sb: model.streak.state === 'S07' && model.streak.previous ? `önceki ${model.streak.previous}` : model.streak.state === 'S01' ? 'seri' : 'gün', dl: model.streak.deadlineAt || 0,
    cat: spriteFor(model.pose.id, available), pr,
    s: model.stats.map(x => [x.icon, x.label, x.text, x.value === null ? 0 : x.value / 100, x.color, x.track, x.critical ? 1 : x.emphasized ? 2 : 0]),
    m: model.message, sl: model.stale ? 1 : 0,
  };
}
