// Ilustraciones de las tarjetas de inicio y medallas del juego (SVG propio, estilo cómic)
const INK = '#111318'

export function StudentArt() {
  return (
    <svg className="role-art" viewBox="0 0 160 110" aria-hidden="true">
      <rect x="18" y="14" width="104" height="70" rx="10" fill={INK} transform="translate(5 5)" />
      <rect x="18" y="14" width="104" height="70" rx="10" fill="#1546c2" stroke={INK} strokeWidth="4" />
      <rect x="28" y="24" width="84" height="40" rx="5" fill="#0b2a7a" />
      <path d="M62 33v22l18-11z" fill="#fff" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <rect x="28" y="70" width="58" height="6" rx="3" fill="#fff" />
      <rect x="28" y="70" width="30" height="6" rx="3" fill="#e8222b" />
      <path d="M104 62h40a8 8 0 0 1 8 8v16a8 8 0 0 1-8 8h-22l-10 9 2-9h-10a8 8 0 0 1-8-8V70a8 8 0 0 1 8-8z" fill="#fff" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <text x="124" y="85" textAnchor="middle" fontFamily="Bangers, Impact, sans-serif" fontSize="20" fill={INK}>HI!</text>
    </svg>
  )
}

export function TeacherArt() {
  return (
    <svg className="role-art" viewBox="0 0 160 110" aria-hidden="true">
      <rect x="20" y="10" width="110" height="74" rx="8" fill={INK} transform="translate(5 5)" />
      <rect x="20" y="10" width="110" height="74" rx="8" fill="#2fbf71" stroke={INK} strokeWidth="4" />
      <path d="M34 30h44M34 42h60M34 54h36" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".85" />
      <path d="M60 84l-8 18M90 84l8 18" stroke={INK} strokeWidth="5" strokeLinecap="round" />
      <circle cx="126" cy="70" r="24" fill={INK} transform="translate(4 4)" />
      <circle cx="126" cy="70" r="24" fill="#ffd23f" stroke={INK} strokeWidth="4" />
      <path d="M126 82V58M115 68l11-11 11 11" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

const MEDAL_COLORS = {
  gold: ['#ffd23f', '#e6a800'],
  silver: ['#e4e9f2', '#9aa6ba'],
  bronze: ['#f0a868', '#b8682a'],
}

export function Medal({ tier = 'gold', perfect = false }) {
  const [face, edge] = MEDAL_COLORS[tier]
  return (
    <svg className="medal" viewBox="0 0 120 140" aria-hidden="true">
      <path d="M38 6h18l12 40H50zM82 6H64L52 46h18z" fill="#e8222b" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d="M45 6h4l12 40h-4z" fill="#fff" />
      <circle cx="64" cy="94" r="40" fill={INK} />
      <circle cx="60" cy="90" r="40" fill={edge} stroke={INK} strokeWidth="4" />
      <circle cx="60" cy="90" r="29" fill={face} stroke={INK} strokeWidth="3" />
      <path d="M60 70l6.2 12.6 13.9 2-10 9.8 2.4 13.8L60 101.7l-12.5 6.5 2.4-13.8-10-9.8 13.9-2z" fill={perfect ? '#e8222b' : '#fff'} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
    </svg>
  )
}
