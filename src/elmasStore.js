// Elmas & Pass veritabanı işlemleri. Her işlem güncel elmas düğümünü okur ve defterin sıradaki
// satırını sayaçlarla birlikte tek atomik çok yollu güncellemede yazar. Partnerle aynı anda işlem
// yapılırsa aynı satır (ledger/{n}) dolu olacağından kurallar ikinciyi reddeder; bir kez taze veriyle
// yeniden denenir. Gün anahtarı için sunucu saati farkı (.info/serverTimeOffset) kullanılır; build'e
// `attempt` (0 ilk deneme, 1 yeniden deneme) verilir ki günlük ödül komşu gün anahtarıyla denenebilsin.
async function connection(){const [{db},database]=await Promise.all([import('./firebase'),import('firebase/database')]);return {db,database}}
async function withRetry(run){try{return await run(0)}catch(error){if(String(error?.code||error?.message).includes('PERMISSION_DENIED'))return run(1);throw error}}
export async function writeElmas(room,build){
 const {db,database}=await connection()
 const offset=await database.get(database.ref(db,'.info/serverTimeOffset')).then(s=>Number(s.val())||0).catch(()=>0)
 return withRetry(async attempt=>{
  const elmas=(await database.get(database.ref(db,`rooms/${room}/elmas`))).val()||{}
  const patch=build(elmas,{now:Date.now()+offset,at:database.serverTimestamp(),attempt})
  await database.update(database.ref(db,`rooms/${room}/elmas`),patch)
 })
}
