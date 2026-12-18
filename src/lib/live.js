import { onSnapshot } from 'firebase/firestore'
import { useEffect, useState } from 'react'

// Escucha una consulta o documento en vivo. make() la construye; key decide cuándo volver a empezar.
export function useLive(make, key) {
  const [state, setState] = useState({ data: undefined, error: false })
  useEffect(() => onSnapshot(make(), (snap) => {
    const row = (d) => ({ id: d.id, ...d.data() })
    setState({ data: snap.docs ? snap.docs.map(row) : snap.exists() ? row(snap) : null, error: false })
  }, () => setState({ data: undefined, error: true })), [key])
  return state
}
