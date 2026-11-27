export const VISIT_REMINDER_ID = 'bizim-kedimiz-inactive-24h';
export const VISIT_REMINDER_DELAY = 24 * 60 * 60 * 1000;

const messages = [
  ['Pati yoklaması 🐾', 'Bir gündür görüşmedik. Eve uğrayıp patimi tutar mısın?'],
  ['Koltuktaki yerin duruyor', 'Sana ayırdığım mindere oturmadım… Tamam, biraz oturdum.'],
  ['Sana bir miyav bıraktım', 'Günün nasıl geçti? Ben evde seni beklerken yeni bir uyku rekoru denedim.'],
  ['Evden minik haber', 'Oyuncak fare yine koltuğun altında. Gelirsen birlikte arayalım mı?'],
] as const;

export function planVisitReminder(lastActiveAt: number) {
  const [title, body] = messages[Math.floor(lastActiveAt / VISIT_REMINDER_DELAY) % messages.length];
  return { identifier: VISIT_REMINDER_ID, at: lastActiveAt + VISIT_REMINDER_DELAY, title, body };
}

const commands = ['enter', 'leave', 'enable', 'disable'] as const;
export type ReminderCommand = typeof commands[number];
export const REMINDER_MESSAGE = 'bizim-visit-reminder:';

export function readReminderCommand(message: string, source: string, game: string): ReminderCommand | null {
  if (!message.startsWith(REMINDER_MESSAGE)) return null;
  try {
    const url = new URL(source);
    if (!['https:', 'http:'].includes(url.protocol) || url.origin !== new URL(game).origin) return null;
    return commands.find(command => message === REMINDER_MESSAGE + command) ?? null;
  } catch {
    return null;
  }
}
