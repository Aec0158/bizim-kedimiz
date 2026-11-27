import {useApkUpdates} from '../lib/apkUpdates';
import GameBanner from '../components/GameBanner';
import {syncWidget,trackForeground,WIDGET_AVAILABLE} from '../lib/widgetBridge';
import {onWidgetTarget,takeWidgetTarget,widgetOpenScript} from '../lib/widgetLinks';
import {readReminderCommand} from '../lib/reminderPlan';
import {useVisitReminder,VISIT_REMINDERS_AVAILABLE} from '../lib/visitReminder';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, BackHandler, KeyboardAvoidingView, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { EXPO_WEB_SCRIPT, gameUrl, navigationTarget } from '../lib/game';

const GAME_URL = gameUrl(process.env.EXPO_PUBLIC_GAME_URL, __DEV__);
const GAME_SOURCE = {uri: GAME_URL};
const MOBILE_WEB_SCRIPT = EXPO_WEB_SCRIPT
  + `document.documentElement.dataset.widgetSupport='${WIDGET_AVAILABLE?'native':'expo-go'}';true;`;

export default function GameScreen() {
  const updater = useApkUpdates(GAME_URL);
  const {status: reminderStatus, apply: applyReminder} = useVisitReminder();
  const web = useRef<WebView<object>>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [gameEntered, setGameEntered] = useState(false);
  const loaded = useRef(false);
  useEffect(() => { trackForeground(); }, []);
  const publishUpdate = useCallback(() => {
    if (!loaded.current) return;
    const ready = updater.version === null ? 'false' : 'true';
    web.current?.injectJavaScript(`document.documentElement.dataset.apkUpdateReady='${ready}';window.dispatchEvent(new Event('bizim-apk-state'));true;`);
  }, [updater.version]);
  useEffect(publishUpdate, [publishUpdate]);
  const publishReminder = useCallback(() => {
    if (!VISIT_REMINDERS_AVAILABLE || !loaded.current) return;
    web.current?.injectJavaScript(`document.documentElement.dataset.visitReminders=${JSON.stringify(reminderStatus)};window.dispatchEvent(new Event('bizim-visit-reminder-state'));true;`);
  }, [reminderStatus]);
  useEffect(publishReminder, [publishReminder]);
  // Widget taps arrive as deep links; hand the screen to the game once it is loaded.
  const deliverWidgetTarget = useCallback(() => {
    if (!loaded.current) return;
    const target = takeWidgetTarget();
    if (target) web.current?.injectJavaScript(widgetOpenScript(target));
  }, []);
  useEffect(() => onWidgetTarget(deliverWidgetTarget), [deliverWidgetTarget]);
  useEffect(() => {
    if (!loading || error) return;
    const timeout = setTimeout(() => {
      setLoading(false);
      setError('Oyun zamanında açılmadı. Bağlantını kontrol edip tekrar dene.');
    }, 25000);
    return () => clearTimeout(timeout);
  }, [loading, error, revision]);
  useFocusEffect(useCallback(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      // The game's own back stack closes dialogs and returns to the previous section.
      if (error) return false;
      web.current?.injectJavaScript('window.history.back(); true;');
      return true;
    });
    return () => back.remove();
  }, [error]));
  const openExternal = (url: string) => {
    if (navigationTarget(url, GAME_URL) !== 'external') return;
    Linking.openURL(url).catch(() => Alert.alert('Bağlantı açılamadı', 'Telefonunda uygun bir uygulama bulunamadı.'));
  };
  const updateButton = updater.version !== null &&
    <Pressable accessibilityRole="button" style={styles.button} onPress={updater.install}>
      <Text style={styles.buttonText}>Güncellemeyi kur</Text>
    </Pressable>;
  return <SafeAreaView style={styles.root} edges={['top','bottom','left','right']}>
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <WebView<object> key={revision} ref={web} source={GAME_SOURCE} style={styles.web}
        applicationNameForUserAgent="BizimKedimizExpo"
        javaScriptEnabled domStorageEnabled cacheEnabled allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction allowsFullscreenVideo
        contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false}
        bounces={false} overScrollMode="never" setDisplayZoomControls={false}
        originWhitelist={['*']}
        injectedJavaScriptBeforeContentLoaded={MOBILE_WEB_SCRIPT} injectedJavaScript={MOBILE_WEB_SCRIPT}
        onMessage={({nativeEvent})=>{
          if (nativeEvent.data === 'bizim-install-apk') {
            if (updater.version !== null && nativeEvent.url.startsWith('https:') && navigationTarget(nativeEvent.url,GAME_URL) === 'internal') void updater.install();
            return;
          }
          const reminder = readReminderCommand(nativeEvent.data,nativeEvent.url,GAME_URL);
          if (reminder) {
            if (reminder === 'enter' || reminder === 'leave') setGameEntered(reminder === 'enter');
            applyReminder(reminder);
            return;
          }
          void syncWidget(nativeEvent.data,nativeEvent.url,GAME_URL);
        }}
        onShouldStartLoadWithRequest={request => {
          const target = navigationTarget(request.url, GAME_URL);
          if (target === 'external' && request.isTopFrame !== false) openExternal(request.url);
          return target === 'internal';
        }}
        onOpenWindow={({nativeEvent}) => openExternal(nativeEvent.targetUrl)}
        // Android also emits onLoadStart for history changes inside the running game.
        onLoad={() => {setLoading(false);loaded.current=true;publishUpdate();publishReminder();setTimeout(deliverWidgetTarget,1500);}}
        onError={() => {setLoading(false);setError('Oyuna bağlanamadık. İnternet bağlantını kontrol edip tekrar dene.');}}
        onHttpError={({nativeEvent}) => {if (navigationTarget(nativeEvent.url,GAME_URL)==='internal' && nativeEvent.url === GAME_URL) {setLoading(false);setError(`Sunucu şu anda yanıt veremiyor (${nativeEvent.statusCode}).`);}}}
        onContentProcessDidTerminate={() => {setLoading(false);setError('Oyun görünümü kapandı. Yeniden açabilirsin.');}}
        onRenderProcessGone={() => {setLoading(false);setError('Oyun görünümü kapandı. Yeniden açabilirsin.');}}
      />
      <GameBanner visible={gameEntered && !loading && !error}/>
      {(loading || error) && <View style={styles.cover} accessibilityLiveRegion="polite">
        <Image source={require('../../assets/misket.png')} style={styles.cat} accessibilityLabel="Misket"/><Text style={styles.title}>Bizim Kedimiz</Text>
        {error ? <><Text style={styles.description}>{error}</Text><Pressable accessibilityRole="button" style={styles.button} onPress={() => {setError('');setLoading(true);setGameEntered(false);setRevision(n=>n+1);}}><Text style={styles.buttonText}>Yeniden dene</Text></Pressable>{updateButton}</>
          : <><ActivityIndicator size="large" color="#934455"/><Text style={styles.description}>Ortak evimiz açılıyor…</Text></>}
      </View>}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  root:{flex:1,backgroundColor:'#f7f0e8'}, web:{flex:1,backgroundColor:'#f7f0e8'},
  cover:{position:'absolute',top:0,bottom:0,left:0,right:0,backgroundColor:'#f7f0e8',alignItems:'center',justifyContent:'center',padding:28,gap:16},
  cat:{width:210,height:210,resizeMode:'contain'},title:{fontSize:26,fontWeight:'700',color:'#594536'},
  description:{fontSize:15,lineHeight:23,textAlign:'center',color:'#806a55'},
  button:{backgroundColor:'#934455',paddingHorizontal:24,paddingVertical:14,borderRadius:16},buttonText:{color:'#fff',fontWeight:'600',fontSize:16},
});
