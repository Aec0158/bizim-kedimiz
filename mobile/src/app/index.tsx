import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, KeyboardAvoidingView, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { EXPO_WEB_SCRIPT, gameUrl, navigationTarget } from '../lib/game';

const GAME_URL = gameUrl(process.env.EXPO_PUBLIC_GAME_URL, __DEV__);

export default function GameScreen() {
  const web = useRef<WebView<object>>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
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
  return <SafeAreaView style={styles.root} edges={['top','bottom','left','right']}>
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <WebView<object> key={revision} ref={web} source={{uri:GAME_URL}} style={styles.web}
        applicationNameForUserAgent="BizimKedimizExpo"
        javaScriptEnabled domStorageEnabled cacheEnabled allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction allowsFullscreenVideo
        contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false}
        bounces={false} overScrollMode="never" setDisplayZoomControls={false}
        originWhitelist={['*']}
        injectedJavaScriptBeforeContentLoaded={EXPO_WEB_SCRIPT} injectedJavaScript={EXPO_WEB_SCRIPT}
        onShouldStartLoadWithRequest={request => {
          const target = navigationTarget(request.url, GAME_URL);
          if (target === 'external' && request.isTopFrame !== false) openExternal(request.url);
          return target === 'internal';
        }}
        onOpenWindow={({nativeEvent}) => openExternal(nativeEvent.targetUrl)}
        onLoadStart={() => setLoading(true)} onLoadEnd={() => setLoading(false)}
        onError={() => {setLoading(false);setError('Oyuna bağlanamadık. İnternet bağlantını kontrol edip tekrar dene.');}}
        onHttpError={({nativeEvent}) => {if (navigationTarget(nativeEvent.url,GAME_URL)==='internal' && nativeEvent.url === GAME_URL) {setLoading(false);setError(`Sunucu şu anda yanıt veremiyor (${nativeEvent.statusCode}).`);}}}
        onContentProcessDidTerminate={() => {setLoading(false);setError('Oyun görünümü kapandı. Yeniden açabilirsin.');}}
        onRenderProcessGone={() => {setLoading(false);setError('Oyun görünümü kapandı. Yeniden açabilirsin.');}}
      />
      {(loading || error) && <View style={styles.cover} accessibilityLiveRegion="polite">
        <Text style={styles.cat}>🐈</Text><Text style={styles.title}>Bizim Kedimiz</Text>
        {error ? <><Text style={styles.description}>{error}</Text><Pressable accessibilityRole="button" style={styles.button} onPress={() => {setError('');setLoading(true);setRevision(n=>n+1);}}><Text style={styles.buttonText}>Yeniden dene</Text></Pressable></>
          : <><ActivityIndicator size="large" color="#78568f"/><Text style={styles.description}>Ortak evimiz açılıyor…</Text></>}
      </View>}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  root:{flex:1,backgroundColor:'#f7f1eb'}, web:{flex:1,backgroundColor:'#f7f1eb'},
  cover:{position:'absolute',top:0,bottom:0,left:0,right:0,backgroundColor:'#f7f1eb',alignItems:'center',justifyContent:'center',padding:28,gap:16},
  cat:{fontSize:64},title:{fontSize:26,fontWeight:'700',color:'#493d53'},
  description:{fontSize:15,lineHeight:23,textAlign:'center',color:'#63576c'},
  button:{backgroundColor:'#78568f',paddingHorizontal:24,paddingVertical:14,borderRadius:16},buttonText:{color:'#fff',fontWeight:'600',fontSize:16},
});
