// Logo de English Videos: una tele sonriente con antenas y botón de play + "English" con letras de colores.
const INK = '#2b2d42'

export function LogoMark({ size = 56 }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      {/* antenas */}
      <path d="M24 14l-7-9M40 14l7-9" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="17" cy="5" r="3.5" fill="#e63e62" stroke={INK} strokeWidth="2.5" />
      <circle cx="47" cy="5" r="3.5" fill="#ffd84d" stroke={INK} strokeWidth="2.5" />
      {/* cuerpo de la tele */}
      <rect x="5" y="17" width="54" height="40" rx="12" fill={INK} transform="translate(0 4)" />
      <rect x="5" y="15" width="54" height="40" rx="12" fill="#5cc9a7" stroke={INK} strokeWidth="3.5" />
      <rect x="12" y="21" width="40" height="27" rx="8" fill="#fff" stroke={INK} strokeWidth="3" />
      {/* play */}
      <path d="M27.5 27.5v13a1.4 1.4 0 0 0 2.1 1.2l10.3-6.5a1.4 1.4 0 0 0 0-2.4l-10.3-6.5a1.4 1.4 0 0 0-2.1 1.2z" fill="#8b6cf0" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      {/* mejillas */}
      <circle cx="17" cy="42" r="2.4" fill="#ff9fb2" />
      <circle cx="47" cy="42" r="2.4" fill="#ff9fb2" />
    </svg>
  )
}

export default function Logo({ big = false }) {
  return (
    <span className={`brand ${big ? 'brand-big' : ''}`}>
      <LogoMark size={big ? 96 : 54} />
      <span className="brand-words">
        <span className="brand-english" aria-label="English">
          {'English'.split('').map((ch, i) => <span key={i} aria-hidden="true">{ch}</span>)}
        </span>
        <span className="brand-videos">Videos</span>
      </span>
    </span>
  )
}
