import base from './playwright.config.mjs'

export default {
 ...base,
 testIgnore:[],
 testMatch:'**/shared-home.spec.mjs',
 outputDir:'test-results/shared-home',
 retries:0,
 use:{...base.use,baseURL:'http://127.0.0.1:4248'},
 webServer:{
  ...base.webServer,
  command:base.webServer.command.replaceAll('4173','4248').replaceAll('.playwright-dist','.shared-home-dist'),
  url:'http://127.0.0.1:4248',
  env:{...base.webServer.env,VITE_SHARED_HOME_ENABLED:'true',VITE_FIREBASE_API_KEY:'demo-api-key',
   VITE_FIREBASE_PROJECT_ID:'demo-bizim-kedimiz',VITE_FIREBASE_APP_ID:'1:123456789:web:sharedhome',
   VITE_FIREBASE_DATABASE_URL:'https://demo-bizim-kedimiz.firebaseio.com'},
 },
}
