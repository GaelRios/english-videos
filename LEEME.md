# English Videos — prototipo de plataforma

Plataforma en React + Vite para aprender inglés con videos cortos.
Diseño infantil (cielo, colores suaves, letra redondeada) y responsivo (celular, tablet y computadora).

## Dos usuarios

**🧑‍🏫 Profe** (entra con su correo y contraseña; la sesión se cierra sola tras 30 min sin uso):
- Sube videos con un enlace de YouTube o un archivo MP4.
- Elige el minuto que se muestra (segundo de inicio y de fin).
- Pega la **transcripción real del video**. En YouTube: *…más → Mostrar transcripción*, luego Ctrl+A y Ctrl+C en la página y pegar en la app: la app toma solo los subtítulos.
  Se pega en inglés y, si el video la tiene, en español.
  También acepta archivos `.srt` / `.vtt`. La app crea las tarjetas con esas frases y sus tiempos: **no inventa ni traduce subtítulos**.
  Si una parte no tiene español en el video, la tarjeta queda solo en inglés.
- El juego sale solo del video: palabras importantes de sus subtítulos y sus frases reales. Opcionalmente el profe agrega el significado de algunas palabras.
- YouTube no permite que una página lea los subtítulos sola (los bloquea el navegador y su API solo se los da al dueño del canal); por eso se pegan.
- Publica u oculta cada video, lo edita o lo borra.

**🧒 Alumno** (escribe su nombre):
- Ve la lista de videos publicados, con su mejor puntaje 🏆.
- Mira el video con el subtítulo en un globo de diálogo y las tarjetas de frases
  (🔊 escuchar, 🔁 repetir, español sí/no, velocidad).
- Juega: 8 preguntas de 5 tipos: ¿qué significa?, ¿cómo se dice?, escucha y elige,
  ordena la frase y completa la frase. Racha 🔥, medalla y confeti al final.

## Ejecutar

```
npm install
npm run dev      # desarrollo en http://localhost:5173
npm run build    # genera dist/ para publicar (Netlify, Vercel, GitHub Pages)
```

## Dónde se guardan los datos

Todo vive en **Supabase** (base de datos en la nube), así que lo que sube el profe desde su computadora
lo ven los alumnos en cualquier celular:

- `supabase/schema.sql` crea las tablas (`teachers`, `videos`, `scores`) y sus reglas de seguridad:
  los alumnos solo leen videos publicados y guardan su puntaje; solo una cuenta de profe crea o cambia videos.
- `supabase/agregar-profe.sql` da permiso de profe a una cuenta creada en Supabase → Authentication → Add user.
- `src/lib/supabase.js` tiene la dirección del proyecto y su clave **publishable** (es pública).
  Nunca pongas ahí la clave *secret* / *service_role*.
- Si una computadora tenía videos de la versión anterior (guardados solo en el navegador),
  el panel del profe muestra el botón **Subirlos a la nube**.

## Estructura

```
src/
├── App.jsx                       encabezado y rutas
├── lib/db.js                     videos, archivos, puntajes y cuenta del profe (Supabase)
├── lib/supabase.js               conexión con Supabase
├── lib/router.js                 navegación (#/ruta)
├── lib/youtube.js                leer enlaces de YouTube
├── pages/Home.jsx                elegir usuario
├── pages/StudentList.jsx         lista de videos del alumno
├── pages/Watch.jsx               video + subtítulos + juego
├── pages/TeacherDashboard.jsx    panel del profe
├── pages/VideoEditor.jsx         subir / editar video
├── components/VideoPlayer.jsx    YouTube o MP4
├── components/SubtitleCard(s).jsx
├── components/Controls.jsx
├── components/Game.jsx           juego
└── lib/transcript.js             lee la transcripción de YouTube / .srt / .vtt y elige palabras importantes
```
