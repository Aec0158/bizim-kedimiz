import {lazy,Suspense} from 'react'

// Keep suspension local: loading a secondary screen must never hide the home iframe.
export default function deferredPanel(load){
 const Panel=lazy(load)
 return function DeferredPanel(props){return <Suspense fallback={<span data-perf-pending role="status" aria-label="Yükleniyor"/>}><Panel {...props}/></Suspense>}
}
