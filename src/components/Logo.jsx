// Logo de English Videos: globo de diálogo con botón de play + palabra "English" y cinta "VIDEOS".
export function LogoMark({ size = 56 }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      {/* sombra desplazada, como impresión de cómic */}
      <path d="M10 10h40a8 8 0 0 1 8 8v20a8 8 0 0 1-8 8H28l-12 10 2-10h-8a8 8 0 0 1-8-8V18a8 8 0 0 1 8-8z" transform="translate(4 4)" fill="#111318" />
      <path d="M10 10h40a8 8 0 0 1 8 8v20a8 8 0 0 1-8 8H28l-12 10 2-10h-8a8 8 0 0 1-8-8V18a8 8 0 0 1 8-8z" fill="#ffd23f" stroke="#111318" strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M25 19.5v17a1.5 1.5 0 0 0 2.3 1.3l13.5-8.5a1.5 1.5 0 0 0 0-2.6L27.3 18.2A1.5 1.5 0 0 0 25 19.5z" fill="#e8222b" stroke="#111318" strokeWidth="3" strokeLinejoin="round" />
      <path d="M14 17h6" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

export default function Logo({ big = false }) {
  return (
    <span className={`brand ${big ? 'brand-big' : ''}`}>
      <LogoMark size={big ? 92 : 52} />
      <span className="brand-words">
        <span className="brand-english">English</span>
        <span className="brand-videos">Videos</span>
      </span>
    </span>
  )
}
