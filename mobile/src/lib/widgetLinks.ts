// Widget taps open the app at a screen; they never act on the cat (no feeding, no petting, no spending).
export const WIDGET_TARGETS=['cat','hunger','joy','sleep','streak','care'] as const;
export type WidgetTarget=typeof WIDGET_TARGETS[number];
export const isWidgetTarget=(value:unknown):value is WidgetTarget=>typeof value==='string'&&(WIDGET_TARGETS as readonly string[]).includes(value);
let pending:WidgetTarget|null=null;
const listeners=new Set<(target:WidgetTarget)=>void>();
export function openWidgetTarget(target:WidgetTarget){pending=target;listeners.forEach(fn=>fn(target));}
export function takeWidgetTarget(){const value=pending;pending=null;return value;}
export function onWidgetTarget(fn:(target:WidgetTarget)=>void){listeners.add(fn);return ()=>{listeners.delete(fn);};}
/** Script for the game WebView: the web app maps the target to its own screen (or reads the stash once mounted). */
export const widgetOpenScript=(target:WidgetTarget)=>`window.__bizimWidgetTarget=${JSON.stringify(target)};window.dispatchEvent(new CustomEvent('bizim-widget-open',{detail:${JSON.stringify(target)}}));true;`;
