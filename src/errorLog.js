export const errorLogKey='bizim-error-log'
export function readErrors(storage){try{const v=JSON.parse((storage||globalThis.localStorage).getItem(errorLogKey));return Array.isArray(v)?v.filter(e=>e&&Number.isFinite(e.at)&&typeof e.message==='string'&&typeof e.stack==='string').slice(-5):[]}catch{return []}}
// Never persist raw exception text: React errors can interpolate private object values.
export function recordError(error,info,storage){
 const message= /Cannot read properties of (null|undefined)/.exec(String(error?.message))?.[0] || (/Element type is invalid/.test(String(error?.message))?'Element type is invalid':'Render error')
 const stack=String(info?.componentStack||'').split('\n').map(line=>/^\s*at ([A-Za-z_$][\w$]*)/.exec(line)?.[1]).filter(Boolean).slice(0,25).join(' → ')
 const entry={at:Date.now(),message,stack}
 try{(storage||globalThis.localStorage).setItem(errorLogKey,JSON.stringify([...readErrors(storage),entry].slice(-5)))}catch{}
 return entry
}
