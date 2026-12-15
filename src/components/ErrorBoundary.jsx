import { Component } from 'react'

// Red de seguridad: si una pantalla falla, muestra un mensaje en lugar de dejar todo en blanco.
// Se reinicia sola al cambiar de dirección (resetKey).
export default class ErrorBoundary extends Component {
  state = { error: null, key: this.props.resetKey }

  static getDerivedStateFromError(error) {
    return { error }
  }

  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.key) return { error: null, key: props.resetKey }
    return null
  }

  componentDidCatch(error, info) {
    console.error('Error en la pantalla:', error, info?.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="page empty" role="alert">
        <p className="empty-title">¡Ups! Algo salió mal</p>
        <p>Esta pantalla tuvo un problema. Puedes volver al inicio e intentarlo otra vez.</p>
        <div className="end-actions">
          <button type="button" className="btn btn-yellow big" onClick={() => { window.location.hash = '#/' }}>Ir al inicio</button>
          <button type="button" className="btn btn-white big" onClick={() => window.location.reload()}>Recargar</button>
        </div>
      </div>
    )
  }
}
