export function overlapBlock(previous, x, tolerance = 1) {
 if (Math.abs(previous.x - x) <= tolerance) return { x: previous.x, width: previous.width, perfect: true }
 const left = Math.max(previous.x, x)
 const right = Math.min(previous.x + previous.width, x + previous.width)
 return { x: left, width: Math.max(0, right - left), perfect: false }
}

// Growth begins on the third perfect placement, then compounds until a cut.
export function placeTowerBlock(previous,x,tolerance=1,perfectStreak=0){
 const landed=overlapBlock(previous,x,tolerance)
 const streak=landed.perfect?perfectStreak+1:0
 const grew=landed.width>0&&streak>=3
 const width=grew?landed.width*1.1:landed.width
 return {...landed,x:grew?landed.x-(width-landed.width)/2:landed.x,width,streak,grew,cutWidth:Math.max(0,previous.width-landed.width)}
}
export function towerArena(width){const size=Math.max(100,width*1.55);return {min:50-size/2,max:50+size/2-width,size}}

// Smoothly approaches twice the initial speed without an abrupt difficulty jump.
export function towerSpeed(base,floors){return base*(1+Math.max(0,floors)/(Math.max(0,floors)+45))}
