import { lazy, Suspense } from 'react'
const WebGLScene = lazy(() => import('./WebGLScene.jsx'))
export default function GameScene(props) {
 return <Suspense fallback={<div className="webgl-game" role="status">3D sahne hazırlanıyor…</div>}><WebGLScene {...props}/></Suspense>
}
