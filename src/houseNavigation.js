import plan from "../godot/house_plan.json" with {type:"json"}

export const DOORS={feed:{x:0,z:-5.9,angle:0,label:'Mutfak'},sleep:{x:-5.9,z:0,angle:Math.PI/2,label:'Yatak Odası'},bath:{x:4,z:-5.9,angle:0,label:'Banyo'},home:{x:-5.9,z:0,angle:Math.PI/2,label:'Salon'}}

// Room-local units, shared with Godot (two units per metre). The Canvas fallback
// uses DOORS above because it renders a single room at a time.
export const ROOM_ORIGINS=plan.rooms
export const ROOM_PORTALS=Object.fromEntries(Object.keys(ROOM_ORIGINS).map(room=>[room,[]]))
for(const {owner,side,neighbor,center} of plan.doors){
 const key=owner+':'+side
 const threshold=along=>side==='left'?{x:along,z:center}:{x:center,z:along}
 const approach=sign=>threshold(sign*5.4)
 ROOM_PORTALS[owner].push({key,to:neighbor,side,exit:threshold(-6),entry:threshold(6),approach:approach(-1),arrival:approach(1)})
 ROOM_PORTALS[neighbor].push({key,to:owner,side:side==='left'?'right':'front',exit:threshold(6),entry:threshold(-6),approach:approach(1),arrival:approach(-1)})
}

export function portalRoutes(from,to){
 if(!ROOM_PORTALS[from]||!ROOM_PORTALS[to]||from===to)return []
 const routes=[],queue=[{room:from,path:[],visited:[from]}]
 for(const {room,path,visited} of queue){
  if(routes.length&&path.length>=routes[0].length)break
  for(const portal of ROOM_PORTALS[room]){
   if(visited.includes(portal.to))continue
   const next=[...path,portal]
   if(portal.to===to)routes.push(next)
   else queue.push({room:portal.to,path:next,visited:[...visited,portal.to]})
  }
 }
 return routes
}
