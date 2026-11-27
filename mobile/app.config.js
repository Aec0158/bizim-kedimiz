// Always supply the SDK manifest identifier. Without publisher IDs, the app only
// makes requests when an explicit test build is enabled.
module.exports = ({ config }) => {
  const appId = process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID || '';
  const unitId = process.env.EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID || '';
  const testAppId = 'ca-app-pub-3940256099942544~3347511713';
  const useLiveIds = process.env.EXPO_PUBLIC_ADMOB_TEST !== 'true' &&
    /^ca-app-pub-\d{16}~\d{10}$/.test(appId) &&
    /^ca-app-pub-\d{16}\/\d{10}$/.test(unitId) &&
    appId.split('~')[0] === unitId.split('/')[0] &&
    !appId.startsWith('ca-app-pub-3940256099942544~');

  return {
    ...config,
    plugins: [
      ...config.plugins,
      ['react-native-google-mobile-ads', {
        androidAppId: useLiveIds ? appId : testAppId,
        iosAppId: 'ca-app-pub-3940256099942544~1458002511',
        delayAppMeasurementInit: true,
      }],
    ],
    extra: { ...config.extra, liveAndroidBannerId: useLiveIds ? unitId : null },
  };
};
