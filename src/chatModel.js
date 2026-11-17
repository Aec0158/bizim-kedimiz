export const CHUNK_SIZE = 256 * 1024
export const MEDIA_LIMIT = 8 * 1024 * 1024 // encoded characters, including base64 overhead
export const MEDIA_SLOTS = 18
export const unreadCount = (messages, uid, read = 0) => messages.filter(m => m.senderUid !== uid && m.at > read).length
export function presenceLabel(value, now = Date.now()) {
 if (value?.online) return 'Çevrimiçi'
 if (!value?.lastSeen) return 'Çevrimdışı'
 const minutes = Math.max(0, Math.floor((now-value.lastSeen)/60000))
 return minutes < 1 ? 'Son görülme az önce' : `Son görülme ${minutes < 60 ? `${minutes} dk` : `${Math.floor(minutes/60)} sa`} önce`
}
export function splitMedia(value) {
 if (!value.length || value.length > MEDIA_LIMIT) throw new Error('Medya en fazla 8 MB kodlanmış veri olabilir (yaklaşık 6 MB dosya).')
 return Array.from({length:Math.ceil(value.length/CHUNK_SIZE)}, (_,i)=>value.slice(i*CHUNK_SIZE,(i+1)*CHUNK_SIZE))
}
