import {useEffect,useState} from 'react';
import {Alert,AppState,Platform} from 'react-native';
import {requireOptionalNativeModule} from 'expo';

type NativeUpdates = {
  schedule?(url: string): Promise<void>;
  prepare(): Promise<number|null>;
  applyAutomatically(): Promise<void>;
  install(): Promise<boolean>;
};
const updates = Platform.OS === 'android'
  ? requireOptionalNativeModule<NativeUpdates>('BizimApkUpdates')
  : null;

export function useApkUpdates(gameUrl: string) {
  const [version, setVersion] = useState<number|null>(null);
  useEffect(() => {
    if (!updates) return;
    void updates.schedule?.(gameUrl).catch(() => {});
    let mounted = true;
    let lastCheck = 0;
    let checking = false;
    let readyVersion: number|null = null;
    const applyInBackground = () => {
      if (readyVersion !== null && AppState.currentState === 'background') {
        void updates.applyAutomatically().catch(() => {
          // Installation can still be requested from preferences if Android needs approval.
        });
      }
    };
    const check = async () => {
      if (checking || Date.now() - lastCheck < 5 * 60000) return;
      lastCheck = Date.now();
      checking = true;
      try {
        readyVersion = await updates.prepare();
        if (mounted) {
          setVersion(readyVersion);
          applyInBackground();
        }
      } catch {
        // The game continues when the private update server cannot be reached.
      } finally {
        checking = false;
      }
    };
    void check();
    const foreground = AppState.addEventListener('change', state => {
      if (state === 'active') void check();
      else if (state === 'background') applyInBackground();
    });
    const interval = setInterval(() => { if (AppState.currentState === 'active') void check(); }, 30 * 60000);
    return () => { mounted = false; foreground.remove(); clearInterval(interval); };
  }, [gameUrl]);
  return {version, install: async () => {
    try {
      await updates?.install();
    } catch {
      Alert.alert('Güncelleme açılamadı', 'Uygulamayı yeniden açıp tekrar dene.');
    }
  }};
}
