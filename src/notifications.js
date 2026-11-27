import * as firebaseClient from './firebase.js'

const vapidKey=import.meta.env.VITE_FIREBASE_VAPID_KEY
export const webPushConfigured=import.meta.env.VITE_BACKEND_ENABLED==='true'
 && Boolean(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID && vapidKey)

export async function enablePush(room,uid){
 if(!webPushConfigured)throw new Error('Bildirim hizmeti henüz etkinleştirilmedi.')
 if(!('Notification' in window)||!('serviceWorker' in navigator))throw new Error('Bu tarayıcı bildirimleri desteklemiyor. iPhone’da uygulamayı ana ekrana eklemeyi dene.')
 const permission=await Notification.requestPermission();if(permission!=='granted')throw new Error('Bildirim izni verilmedi. Tarayıcı ayarlarından değiştirebilirsin.')
 const [{getMessaging,getToken,isSupported},{getApp},{db},database]=await Promise.all([import('firebase/messaging'),import('firebase/app'),Promise.resolve(firebaseClient),import('firebase/database')])
 if(!await isSupported())throw new Error('Bu tarayıcıda push bildirimleri kullanılamıyor.')
 const registration=await navigator.serviceWorker.ready,token=await getToken(getMessaging(getApp()),{vapidKey,serviceWorkerRegistration:registration})
 await database.set(database.ref(db,`pushPreferences/${uid}`),{token,room})
 return 'Bildirimler bu cihaz için açıldı.'
}
export async function disablePush(uid){const [{db},database]=await Promise.all([Promise.resolve(firebaseClient),import('firebase/database')]);await database.remove(database.ref(db,`pushPreferences/${uid}`));return 'Bildirimler kapatıldı.'}
