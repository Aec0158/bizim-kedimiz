import data from './catAnimationSets.json' with {type:'json'}
export const COMMON_CAT_ANIMATIONS=data.common
export const catAnimations=id=>data.sets[id]||data.sets.misket
export const catAnimation=(id,index=0)=>catAnimations(id)[Math.max(0,Math.min(2,Number(index)||0))]
