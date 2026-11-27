import { toWidgetInput, type WidgetSummary } from '../lib/widgetData.ts';
import { DAY, HOUR, STREAK_DAY_OFFSET, WIDGET_CONFIG } from './engine/config.ts';
import { formatStreak, needsAt, resolveStreak, streakDay } from './engine/resolver.ts';

export type CardFrame<T> = { at: number; data: T };
export type CardTimeline<T> = { frames?: CardFrame<T>[] };
export type StreakCard = {
  count: string;
  caption: string;
  mood: 'waiting' | 'done' | 'soon' | 'unknown';
  art?: string;
  flame: string;
};
export type CareCard = { name: string; scores: number[]; caption: string };
export type CalendarCard = {
  days: { label: string; count: number | null }[];
  caption: string;
  complete: number;
};

const weekdays = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

export function companionTimelines(summary: WidgetSummary, now: number, sprites: Record<string, string>) {
  const streak: CardFrame<StreakCard>[] = [];
  const care: CardFrame<CareCard>[] = [];
  const calendar: CardFrame<CalendarCard>[] = [];
  if (!summary.ready) return { streak, care, calendar };

  const input = toWidgetInput(summary, {});
  const x = summary.extras;
  const dayEnd = (streakDay(now) + 1) * DAY - STREAK_DAY_OFFSET;
  const { danger, urgent } = WIDGET_CONFIG.streakDangerHours;
  const streakTimes = [now, ...[danger, urgent, 0].map(hours => dayEnd - hours * HOUR).filter(at => at > now)];
  for (const at of streakTimes) {
    const state = resolveStreak(input, at);
    const currentDayKnown = x?.streakDay === streakDay(at);
    const hoursLeft = Math.ceil((dayEnd - at) / HOUR);
    let caption = 'Oyunu aç, eşitle';
    let mood: StreakCard['mood'] = 'unknown';
    if (x && !x.streakReady) {
      caption = 'Partnerini davet et';
    } else if (currentDayKnown) {
      if (x.streakDone) {
        caption = 'Bugün tamam!';
        mood = 'done';
      } else if (state.count > 0 && hoursLeft <= danger) {
        caption = hoursLeft <= urgent ? 'Son saat!' : `Son ${danger} saat`;
        mood = 'soon';
      } else {
        caption = x.streakPeopleDone === undefined ? 'Bugünkü bakım' : `${x.streakPeopleDone}/2 kişi bugün`;
        mood = 'waiting';
      }
    }
    const pose = { waiting: 'waiting', done: 'celebrate', soon: 'attention', unknown: 'curious' }[mood];
    streak.push({ at, data: { count: formatStreak(state.count), caption, mood, art: sprites[pose] || sprites.base, flame: state.flame } });
  }

  const lastEstimateAt = summary.observedAt + WIDGET_CONFIG.extrapolateMaxHours * HOUR;
  const careTimes = [now];
  for (let at = now + HOUR; at < lastEstimateAt; at += HOUR) careTimes.push(at);
  if (lastEstimateAt > now) careTimes.push(lastEstimateAt);
  for (const at of careTimes) {
    const need = needsAt(input, at);
    const scores = [100 - (need.hunger ?? 100), need.joy ?? 0, 100 - (need.sleep ?? 100)];
    const lowest = Math.min(...scores);
    const hints = ['Mama zamanı', 'Biraz sevgi iyi gider', 'Dinlenme zamanı'];
    const caption = at >= lastEstimateAt ? 'Son tahmin · Oyunu aç' : lowest < 55 ? hints[scores.indexOf(lowest)] : 'Bakımı görmek için dokun';
    care.push({ at, data: { name: summary.name, scores, caption } });
  }

  // A new day is unknown until the next sync. Keep known days in their original columns.
  const calendarTimes = [now, ...Array.from({ length: 7 }, (_, i) => dayEnd + i * DAY)];
  for (const at of calendarTimes) {
    const today = streakDay(at);
    const days = Array.from({ length: 7 }, (_, i) => {
      const day = today - 6 + i;
      const index = day - (x?.streakDay ?? today) + 6;
      return { label: weekdays[new Date(day * DAY).getUTCDay()], count: x?.streakWeek?.[index] ?? null };
    });
    const todayCount = days[6].count;
    const caption = !x?.streakWeek || todayCount === null ? 'Güncellemek için oyunu aç'
      : !x.streakReady ? 'Partnerini davet et'
      : todayCount === 2 ? 'Bugünkü ortak bakım tamam!' : `Bugün ${todayCount}/2 kişi bakım yaptı`;
    calendar.push({ at, data: { days, caption, complete: days.filter(day => day.count === 2).length } });
  }
  return { streak, care, calendar };
}
