import {Component} from 'react'
import {recordError} from './errorLog.js'
export default class ErrorBoundary extends Component{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 componentDidCatch(error,info){recordError(error,info)}
 render(){return this.state.failed?<section className="section-error" role="alert"><h2>Bir şey ters gitti</h2><p>Bu bölümü yeniden açabilir veya menüden başka bir bölüme geçebilirsin.</p><button className="primary-button" onClick={()=>this.setState({failed:false})}>Yeniden dene</button></section>:this.props.children}
}
