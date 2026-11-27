import Constants, { ExecutionEnvironment } from 'expo-constants';
import { requireOptionalNativeModule } from 'expo';
import { File, Paths } from 'expo-file-system';
import { AppState, Platform } from 'react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { openWidgetTarget } from './widgetLinks';
import { planVisitReminder, VISIT_REMINDER_ID, type ReminderCommand } from './reminderPlan';

export const VISIT_REMINDERS_AVAILABLE = (Platform.OS === 'android' || Platform.OS === 'ios')
  && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
  && requireOptionalNativeModule('ExpoNotificationScheduler') !== null;

const CHANNEL = 'ev-hatirlatmalari';
const preference = () => new File(Paths.document, 'visit-reminder-enabled');
type Event = ReminderCommand | 'load' | 'active' | 'background';
type Status = 'checking' | 'on' | 'off' | 'blocked' | 'error';

export function useVisitReminder() {
  const [status, setStatus] = useState<Status>('checking');
  const ready = useRef(false);
  const pending = useRef(Promise.resolve());

  const apply = useCallback((event: Event) => {
    if (!VISIT_REMINDERS_AVAILABLE) return;
    const at = Date.now();
    if (event === 'enable' || event === 'disable') setStatus('checking');
    // Serialize OS operations so a fast return, sign-out or opt-out clears the latest schedule.
    pending.current = pending.current.then(async () => {
      const api = await import('expo-notifications');
      const file = preference();
      if (event === 'enter') ready.current = true;
      if (event === 'leave') ready.current = false;

      if (event === 'disable') {
        await api.cancelScheduledNotificationAsync(VISIT_REMINDER_ID);
        if (file.exists) file.delete();
      }
      if (event === 'enable') {
        if (Platform.OS === 'android') {
          await api.setNotificationChannelAsync(CHANNEL, {
            name: 'Oyuna dönme hatırlatmaları',
            importance: api.AndroidImportance.DEFAULT,
          });
        }
        const permission = await api.requestPermissionsAsync();
        if (permission.granted || permission.ios?.status === api.IosAuthorizationStatus.PROVISIONAL) {
          if (!file.exists) file.create();
        } else {
          await api.cancelScheduledNotificationAsync(VISIT_REMINDER_ID);
          setStatus('blocked');
          return;
        }
      }

      const enabled = file.exists;
      if (event === 'leave') await api.cancelScheduledNotificationAsync(VISIT_REMINDER_ID);
      if (event === 'active' || event === 'enter' || event === 'disable' || event === 'leave') {
        await api.dismissNotificationAsync(VISIT_REMINDER_ID).catch(() => {});
      }
      if (!enabled) {
        const permission = await api.getPermissionsAsync();
        setStatus(event !== 'disable' && permission.status === 'denied' && !permission.canAskAgain ? 'blocked' : 'off');
        return;
      }

      const permission = await api.getPermissionsAsync();
      const channel = Platform.OS === 'android' ? await api.getNotificationChannelAsync(CHANNEL) : null;
      const allowed = (permission.granted || permission.ios?.status === api.IosAuthorizationStatus.PROVISIONAL)
        && channel?.importance !== api.AndroidImportance.NONE;
      if (!allowed) {
        await api.cancelScheduledNotificationAsync(VISIT_REMINDER_ID);
        setStatus('blocked');
        return;
      }
      if (ready.current && event !== 'load') {
        const plan = planVisitReminder(at);
        await api.cancelScheduledNotificationAsync(plan.identifier);
        await api.scheduleNotificationAsync({
          identifier: plan.identifier,
          content: { title: plan.title, body: plan.body, sound: 'default' },
          trigger: { type: api.SchedulableTriggerInputTypes.DATE, date: plan.at, channelId: CHANNEL },
        });
      }
      setStatus('on');
    }).catch(() => setStatus('error'));
  }, []);

  useEffect(() => {
    if (!VISIT_REMINDERS_AVAILABLE) return;
    let mounted = true;
    let cleanup: (() => void) | undefined;
    void import('expo-notifications').then(api => {
      if (!mounted) return;
      api.setNotificationHandler({
        handleNotification: async notification => {
          const show = notification.request.identifier !== VISIT_REMINDER_ID || AppState.currentState !== 'active';
          return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
        },
      });
      const open = (response: ReturnType<typeof api.getLastNotificationResponse>) => {
        if (response?.notification.request.identifier !== VISIT_REMINDER_ID) return;
        if (response.actionIdentifier !== api.DEFAULT_ACTION_IDENTIFIER) return;
        void api.clearLastNotificationResponseAsync().catch(() => {});
        openWidgetTarget('cat');
      };
      const taps = api.addNotificationResponseReceivedListener(open);
      open(api.getLastNotificationResponse());
      const appState = AppState.addEventListener('change', next => {
        if (next === 'active' || next === 'background') apply(next);
      });
      cleanup = () => {
        taps.remove();
        appState.remove();
        api.setNotificationHandler(null);
      };
      apply('load');
    }).catch(() => setStatus('error'));
    return () => {
      mounted = false;
      cleanup?.();
    };
  }, [apply]);

  return { status, apply };
}
