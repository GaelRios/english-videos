// Ilustraciones de las tarjetas de inicio y medallas del juego (SVG propio, estilo infantil)
const INK = '#2b2d42'

// Alumno: una tablet con un video y un globito que dice "Hi!"
export function StudentArt() {
  return (
    <svg className="role-art" viewBox="0 0 160 110" aria-hidden="true">
      <rect x="16" y="16" width="104" height="72" rx="14" fill={INK} />
      <rect x="16" y="12" width="104" height="72" rx="14" fill="#3b8beb" stroke={INK} strokeWidth="4" />
      <rect x="26" y="22" width="84" height="44" rx="8" fill="#dff3ff" />
      {/* sol y colinas dentro del video */}
      <circle cx="42" cy="36" r="7" fill="#ffd84d" />
      <path d="M26 58c12-12 24-12 36 0s24 12 48-4v4a8 8 0 0 1-8 8H34a8 8 0 0 1-8-8z" fill="#5cc9a7" />
      <circle cx="68" cy="44" r="12" fill="#fff" stroke={INK} strokeWidth="3" />
      <path d="M64.5 38.5v11l9-5.5z" fill="#8b6cf0" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <rect x="26" y="72" width="60" height="6" rx="3" fill="#fff" />
      <rect x="26" y="72" width="32" height="6" rx="3" fill="#ffd84d" />
      {/* globito */}
      <path d="M106 52h38a10 10 0 0 1 10 10v14a10 10 0 0 1-10 10h-20l-10 9 2-9h-10a10 10 0 0 1-10-10V62a10 10 0 0 1 10-10z" fill="#fff" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <text x="125" y="76" textAnchor="middle" fontFamily="'Baloo 2', Nunito, sans-serif" fontWeight="800" fontSize="20" fill="#e63e62">Hi!</text>
    </svg>
  )
}

// Profe: pizarrón con "ABC" y una manzana
export function TeacherArt() {
  return (
    <svg className="role-art" viewBox="0 0 160 110" aria-hidden="true">
      <path d="M50 84l-8 20M100 84l8 20" stroke="#b07a45" strokeWidth="6" strokeLinecap="round" />
      <rect x="14" y="12" width="120" height="74" rx="10" fill={INK} />
      <rect x="14" y="8" width="120" height="74" rx="10" fill="#c98a4b" stroke={INK} strokeWidth="4" />
      <rect x="22" y="16" width="104" height="58" rx="6" fill="#2f7d5b" />
      <text x="62" y="54" textAnchor="middle" fontFamily="'Baloo 2', Nunito, sans-serif" fontWeight="800" fontSize="30" fill="#fff">
        <tspan fill="#ffd84d">A</tspan><tspan fill="#ff9fb2">B</tspan><tspan fill="#9fdcff">C</tspan>
      </text>
      <path d="M30 64c8-4 14 4 22 0" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" opacity=".7" />
      {/* manzana */}
      <path d="M128 66c-6-6-18-4-18 8 0 12 9 22 18 18 9 4 18-6 18-18 0-12-12-14-18-8z" fill="#e63e62" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d="M128 66c0-6 2-10 6-12" stroke={INK} strokeWidth="4" strokeLinecap="round" fill="none" />
      <path d="M132 58c4-6 12-6 14-2-4 4-10 5-14 2z" fill="#5cc9a7" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M117 74a6 6 0 0 1 4-5" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".8" />
    </svg>
  )
}

const MEDAL_COLORS = {
  gold: ['#ffd84d', '#e0a800'],
  silver: ['#e8eef7', '#9aa6ba'],
  bronze: ['#f5b47a', '#c27433'],
}

export function Medal({ tier = 'gold', perfect = false }) {
  const [face, edge] = MEDAL_COLORS[tier]
  return (
    <svg className="medal" viewBox="0 0 120 140" aria-hidden="true">
      <path d="M38 6h18l12 40H50zM82 6H64L52 46h18z" fill="#8b6cf0" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d="M45 6h4l12 40h-4z" fill="#fff" opacity=".7" />
      <circle cx="60" cy="95" r="40" fill={INK} />
      <circle cx="60" cy="90" r="40" fill={edge} stroke={INK} strokeWidth="4" />
      <circle cx="60" cy="90" r="29" fill={face} stroke={INK} strokeWidth="3" />
      <path d="M60 70l6.2 12.6 13.9 2-10 9.8 2.4 13.8L60 101.7l-12.5 6.5 2.4-13.8-10-9.8 13.9-2z" fill={perfect ? '#e63e62' : '#fff'} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
    </svg>
  )
}
