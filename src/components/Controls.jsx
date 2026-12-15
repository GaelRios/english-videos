import Icon from './Icon'

const RATES = [
  { value: 1, label: '1x' },
  { value: 0.75, label: '0.75x' },
  { value: 0.5, label: '0.5x' },
]

export default function Controls({ showSpanish, onToggleSpanish, rate, onRate }) {
  return (
    <div className="controls" role="toolbar" aria-label="Controles">
      <button type="button" className={`btn ${showSpanish ? 'btn-red' : 'btn-white'}`} aria-pressed={showSpanish} onClick={onToggleSpanish}>
        <Icon name={showSpanish ? 'eye' : 'eyeOff'} /> {showSpanish ? 'Español: Sí' : 'Español: No'}
      </button>
      <div className="speed" role="group" aria-label="Velocidad del video">
        {RATES.map((r) => (
          <button
            key={r.value}
            type="button"
            className={`btn ${rate === r.value ? 'btn-yellow' : 'btn-white'}`}
            aria-pressed={rate === r.value}
            aria-label={`Velocidad ${r.label}`}
            onClick={() => onRate(r.value)}
          >
            {r.label}
          </button>
        ))}
      </div>
    </div>
  )
}
