const DAY=86400000
export function waterNeedsChanging(entry,now){return !entry?.at || Math.floor((now+10800000)/DAY)!==Math.floor((entry.at+10800000)/DAY)}
export function litterNeedsCleaning(entry,now){return !entry?.at || now-entry.at>=DAY}
export function bowlHasFood(pet,now){const fed=(pet.actions?.feed||0)-(pet.feedCooldownMs===900000?900000:3600000);return fed>0 && now-fed>=0 && now-fed<20000}
