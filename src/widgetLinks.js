// Home-screen widget taps (via the Expo app) open a screen. They never feed, pet or spend anything.
const SCREENS={
 cat:{section:'room',room:'home'},
 hunger:{section:'room',room:'feed'},
 joy:{section:'room',room:'home',today:true},
 sleep:{section:'room',room:'sleep'},
 streak:{section:'room',room:'home',today:true},
 care:{section:'care',room:'home'},
}
export const widgetScreen=target=>SCREENS[target]||null
/** Calls `open(screen)` for widget taps; also consumes one tap stashed before the app mounted. */
export function listenWidgetOpen(open){
 if(typeof window==='undefined')return ()=>{}
 const handle=target=>{const screen=widgetScreen(target);if(screen)open(screen)}
 if(window.__bizimWidgetTarget){handle(window.__bizimWidgetTarget);window.__bizimWidgetTarget=null}
 const listener=event=>{window.__bizimWidgetTarget=null;handle(event.detail)}
 window.addEventListener('bizim-widget-open',listener)
 return ()=>window.removeEventListener('bizim-widget-open',listener)
}
