import { createClient } from '@supabase/supabase-js'

// Datos PÚBLICOS del proyecto de Supabase (se pueden ver en el navegador, no son secretos).
// La seguridad la dan las reglas de supabase/schema.sql: los alumnos solo leen lo publicado
// y solo una cuenta de profe puede crear o cambiar videos.
// NUNCA pongas aquí la clave "secret" / "service_role".
const URL = import.meta.env.VITE_SUPABASE_URL || 'https://fookfafqcsjfijcmqrfl.supabase.co'
const KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_OChmfSLG93BBWvT_XZAz-A_yvj7yhyE'

export const supabase = createClient(URL, KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'ev-auth' },
})
