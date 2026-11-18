import {benefitFor} from './elmasModel.js'
import {PASS_INDEX} from './billingCatalog.js'
// Kedinin adının yanındaki Pass rozeti; Pass yoksa hiçbir şey çizmez.
export default function PassBadge({elmas,members,uid,now}){
 const b=benefitFor(elmas,members,uid,now);if(!b)return null
 const p=PASS_INDEX[b.tier]
 return <span className={`pass-badge pass-badge-${b.tier}`} title={`${p.title} · ${b.daysLeft} gün kaldı`} aria-label={`${p.badge} rozeti`}>{p.icon} {p.badge}</span>
}
