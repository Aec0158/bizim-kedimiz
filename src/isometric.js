// Orthographic room units, independent of screen pixels and persisted layout size.
export const ISO_X=Math.sqrt(3)/2,ISO_Y=.5
export function project({x=0,y=0,z=0},view){return {x:view.cx+(x-z)*ISO_X*view.scale,y:view.cy+(x+z)*ISO_Y*view.scale-y*view.scale}}
export function unproject(point,view,y=0){const a=(point.x-view.cx)/(ISO_X*view.scale),b=(point.y-view.cy)/view.scale+y;return {x:b+a/2,z:b-a/2,y}}
export function wallPoint(point,view,wall){const a=(point.x-view.cx)/(ISO_X*view.scale);if(wall==='back'){const z=-5.72,x=a+z;return {x,z,y:(x+z)*ISO_Y-(point.y-view.cy)/view.scale}}const x=-5.72,z=x-a;return {x,z,y:(x+z)*ISO_Y-(point.y-view.cy)/view.scale}}
export function makeView(width,height,zoom=1,focus=null){const scale=Math.min((width-24)/(24*ISO_X),(height-30)/17.4)*zoom;const view={scale,cx:width/2,cy:(height+5.2*scale)/2};if(focus){const p=project(focus,view);view.cx+=width/2-p.x;view.cy+=height*.6-p.y}return view}
export function followFloor(previous,target,delta){
 if(!previous)return target
 const dx=target.x-previous.x,dz=target.z-previous.z,distance=Math.hypot(dx,dz)
 if(distance<.001)return target
 const time=Math.min(delta,.06),amount=Math.min(1-Math.exp(-time*10),7.6*time/distance)
 return {x:previous.x+dx*amount,z:previous.z+dz*amount}
}
export function polygonContains(point,vertices){let inside=false;for(let i=0,j=vertices.length-1;i<vertices.length;j=i++){const a=vertices[i],b=vertices[j];if(((a.y>point.y)!==(b.y>point.y))&&point.x<(b.x-a.x)*(point.y-a.y)/(b.y-a.y)+a.x)inside=!inside}return inside}
export function rotatePoint(x,z,degrees){const angle=degrees*Math.PI/180;return {x:x*Math.cos(angle)+z*Math.sin(angle),z:-x*Math.sin(angle)+z*Math.cos(angle)}}
export function snapPosition(point,wall='floor'){const snap=n=>Math.round(n*4)/4;if(wall==='floor')return {x:snap(point.x),z:snap(point.z)};return wall==='left'?{z:snap(point.z),y:snap(point.y)}:{x:snap(point.x),y:snap(point.y)}}
// Footprint ordering: disjoint back edges establish precedence; ambiguous diagonals use foot depth.
export function compareDepth(a,b){if(a.layer!==b.layer)return a.layer-b.layer;const ax=a.x+(a.w||0)/2,az=a.z+(a.d||0)/2,bx=b.x+(b.w||0)/2,bz=b.z+(b.d||0)/2;const aBehind=ax<=b.x-(b.w||0)/2||az<=b.z-(b.d||0)/2,bBehind=bx<=a.x-(a.w||0)/2||bz<=a.z-(a.d||0)/2;if(aBehind!==bBehind)return aBehind?-1:1;return a.x+a.z-b.x-b.z||String(a.id).localeCompare(String(b.id))}
export function historyChange(history,current,next,checkpoint=true){return {current:next,undo:checkpoint?[...history.undo,structuredClone(current)].slice(-50):history.undo,redo:checkpoint?[]:history.redo}}
export function historyStep(history,current,direction){const from=direction==='undo'?'undo':'redo',to=from==='undo'?'redo':'undo';if(!history[from].length)return {current,...history};return {current:history[from].at(-1),[from]:history[from].slice(0,-1),[to]:[...history[to],structuredClone(current)].slice(-50)}}
