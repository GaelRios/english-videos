// Frenos contra copiar. Solo desaniman: quien sabe de computación puede saltárselos.
// Lo que de verdad protege el examen es que las respuestas nunca salen del servidor.
const isField = (t) => t instanceof Element && Boolean(t.closest('input, textarea, select'))

export function protectPage() {
  const block = (e) => { if (!isField(e.target)) e.preventDefault() }
  for (const type of ['contextmenu', 'copy', 'cut', 'dragstart']) document.addEventListener(type, block)
  document.addEventListener('keydown', (e) => {
    const k = e.key?.toLowerCase()
    const mod = e.ctrlKey || e.metaKey
    const tools = k === 'f12' || (mod && (e.shiftKey || e.altKey) && ['i', 'j', 'c'].includes(k)) || (mod && ['u', 's', 'p'].includes(k))
    if (tools) e.preventDefault()
  }, true)
}
