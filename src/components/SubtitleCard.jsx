import { useEffect, useRef } from 'react'
import { speak } from '../speak'
import Icon from './Icon'

export default function SubtitleCard({ line, index, active, done, showSpanish, onSelect, onRepeat }) {
  const ref = useRef(null)

  useEffect(() => {
    // En escritorio la lista sigue al video. En celular no, para no mover la página
    // mientras el niño mira el video (ahí el subtítulo va en el globo bajo el video).
    if (active && window.matchMedia('(min-width: 900px)').matches) {
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [active])

  const stop = (fn) => (e) => { e.stopPropagation(); fn() }

  return (
    <li
      ref={ref}
      className={`card ${active ? 'is-active' : ''} ${done ? 'is-done' : ''}`}
      style={{ '--i': index }}
      onClick={() => onSelect(line)}
      onKeyDown={(e) => { if (e.key === 'Enter') onSelect(line) }}
      role="button"
      tabIndex={0}
      aria-current={active ? 'true' : undefined}
    >
      <span className="card-num" aria-hidden="true">{index + 1}</span>
      {active && <span className="card-pow" aria-hidden="true">¡AHORA!</span>}

      <div className="card-body">
        <p className="card-en" lang="en">{line.en}</p>
        {showSpanish && <p className="card-es" lang="es">{line.es}</p>}
      </div>

      <div className="card-actions">
        <button type="button" className="icon-btn" aria-label="Escuchar la frase" title="Escuchar" onClick={stop(() => speak(line.en, 0.8))}><Icon name="speaker" /></button>
        <button type="button" className="icon-btn" aria-label="Ver esta parte otra vez" title="Ver otra vez" onClick={stop(() => onRepeat(line))}><Icon name="repeat" /></button>
      </div>
    </li>
  )
}
