/**
 * Botón para la barra de favoritos del profe ("Copiar subtítulos").
 * Se usa en youtube.com con el panel "Mostrar transcripción" abierto: lee las frases que el
 * panel ya muestra (tiempo + texto), las copia y descarga un archivo .txt para la app.
 * No pide nada a los servidores de YouTube: solo lee lo que el profe tiene en pantalla.
 */
export function extractTranscript(doc) {
  const segs = [...doc.querySelectorAll('transcript-segment-view-model, ytd-transcript-segment-renderer')]
  const rows = []
  for (const s of segs) {
    const time = s.querySelector('[class*="Timestamp"]:not([class*="A11y"]), .segment-timestamp')
    const text = s.querySelector('.ytAttributedStringHost, .segment-text, yt-formatted-string')
    const t = (time?.textContent || '').trim()
    const x = (text?.textContent || '').replace(/\s+/g, ' ').trim()
    if (/^\d{1,2}(:\d{2}){1,2}$/.test(t) && x) rows.push(`${t}\n${x}`)
  }
  return rows
}

// Se arma como texto para que la minificación no cambie nada del código que corre en YouTube
const BODY = `
if (!/(^|\\.)youtube\\.com$/.test(location.hostname)) { alert('Usa este botón en la página del video en youtube.com'); return }
const rows = EXTRACT(document)
if (!rows.length) { alert('Primero abre la transcripción: debajo del video toca "…más" y luego "Mostrar transcripción". Después vuelve a tocar este botón.'); return }
const text = rows.join('\\n')
const id = new URLSearchParams(location.search).get('v') || 'video'
const a = document.createElement('a')
a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
a.download = 'subtitulos-' + id + '.txt'
document.body.appendChild(a); a.click(); a.remove()
const done = () => alert('Listo: ' + rows.length + ' subtítulos copiados y descargados (subtitulos-' + id + '.txt). Pégalos o súbelos en English Videos.')
if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, done); else done()
`

export function bookmarkletSource() {
  return `(() => { const EXTRACT = ${extractTranscript.toString()};${BODY}})()`
}

export const BOOKMARKLET_HREF = 'javascript:' + encodeURIComponent(bookmarkletSource())
