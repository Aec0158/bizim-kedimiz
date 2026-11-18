import {Component} from 'react'
import {recordError} from './errorLog.js'
export default class ErrorBoundary extends Component{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 componentDidCatch(error,info){recordError(error,info)}
 // Clear a failure when the user navigates elsewhere without remounting healthy
 // children: a remount would also reload the persistent Godot home iframe.
 componentDidUpdate(previous){if(this.state.failed&&previous.resetKey!==this.props.resetKey)this.setState({failed:false})}
 render(){return this.state.failed?<section className="section-error" role="alert"><h2>Bir şey ters gitti</h2><p>Bu bölümü yeniden açabilir veya menüden başka bir bölüme geçebilirsin.</p><button className="primary-button" onClick={()=>this.setState({failed:false})}>Yeniden dene</button></section>:this.props.children}
}
