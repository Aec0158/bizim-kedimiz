import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TurboModuleRegistry, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Ads = typeof import('react-native-google-mobile-ads');
const testMode = process.env.EXPO_PUBLIC_ADMOB_TEST === 'true';
const liveUnit = Constants.expoConfig?.extra?.liveAndroidBannerId;
const adsEnabled = Platform.OS === 'android' &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient &&
  (testMode || (!__DEV__ && typeof liveUnit === 'string'));

let initialization: Promise<{
  ads: Ads;
  consent?: Awaited<ReturnType<Ads['AdsConsent']['gatherConsent']>>;
} | null> | undefined;
let sdkReady: Promise<unknown> | undefined;
const requestOptions = { requestNonPersonalizedAdsOnly: true };

function initializeSdk(ads: Ads) {
  return sdkReady ??= ads.default().initialize();
}

function prepareBanner() {
  return initialization ??= (async () => {
    if (!TurboModuleRegistry.get('RNGoogleMobileAdsModule')) return null;
    const ads = await import('react-native-google-mobile-ads');
    const consent = testMode ? undefined : await ads.AdsConsent.gatherConsent()
      .catch(() => ads.AdsConsent.getConsentInfo());
    if (testMode || consent?.canRequestAds) await initializeSdk(ads);
    return { ads, consent };
  })().catch(() => null);
}

export default function GameBanner({ visible }: { visible: boolean }) {
  const {width} = useWindowDimensions();
  const {left,right} = useSafeAreaInsets();
  const eligible = adsEnabled && visible && width-left-right >= 320;
  const [prepared,setPrepared] = useState<Awaited<ReturnType<typeof prepareBanner>>>(null);

  useEffect(() => {
    if (!eligible) return;
    let active = true;
    void prepareBanner().then(value => { if (active) setPrepared(value); });
    return () => { active = false; };
  }, [eligible]);

  if (!eligible || !prepared) return null;
  const { ads, consent } = prepared;
  const canRequest = testMode || !!consent?.canRequestAds;
  const needsPrivacy = consent?.privacyOptionsRequirementStatus === ads.AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;

  return <View style={styles.footer}>
    {needsPrivacy && <Pressable accessibilityRole="button" onPress={() => {
      void ads.AdsConsent.showPrivacyOptionsForm().then(async result => {
        if (result.canRequestAds) await initializeSdk(ads);
        const updated = {ads,consent:result};
        initialization = Promise.resolve(updated);
        setPrepared(updated);
      }).catch(() => {});
    }}><Text style={styles.privacy}>Reklam gizliliği</Text></Pressable>}
    {canRequest && <BannerSlot ads={ads} unitId={testMode ? ads.TestIds.BANNER : liveUnit}/>}
  </View>;
}

function BannerSlot({ ads, unitId }: { ads: Ads; unitId: string }) {
  const [loaded,setLoaded] = useState(false);
  return <View style={[styles.slot, !loaded && styles.hidden]}>
    <ads.BannerAd
      unitId={unitId}
      size={ads.BannerAdSize.BANNER}
      requestOptions={requestOptions}
      onAdLoaded={() => setLoaded(true)}
      onAdFailedToLoad={() => setLoaded(false)}
    />
  </View>;
}

const styles = StyleSheet.create({
  footer: { alignItems: 'center', backgroundColor: '#f7f0e8' },
  slot: { paddingTop: 12, paddingBottom: 4, overflow: 'hidden' },
  hidden: { height: 0, paddingTop: 0, paddingBottom: 0 },
  privacy: { color: '#594536', paddingVertical: 5, paddingHorizontal: 12, fontSize: 11 },
});
