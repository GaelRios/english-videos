# English Videos — prototipo de plataforma

Plataforma en React + Vite para aprender inglés con videos cortos.
Diseño estilo cómic y responsivo (celular, tablet y computadora).

## Dos usuarios

**🧑‍🏫 Profe** (la primera vez crea su propio código; después entra con él. 5 intentos fallidos bloquean 1 minuto y la sesión se cierra sola tras 30 min sin uso):
- Sube videos con un enlace de YouTube o un archivo MP4.
- Elige el minuto que se muestra (segundo de inicio y de fin).
- Pega la **transcripción real del video**. En YouTube: *…más → Mostrar transcripción* y luego el botón de favoritos **Copiar subtítulos** (está en el editor), que copia y descarga el archivo. También se puede copiar a mano.
  Se pega en inglés y, si el video la tiene, en español.
  También acepta archivos `.srt` / `.vtt`. La app crea las tarjetas con esas frases y sus tiempos: **no inventa ni traduce subtítulos**.
  Si una parte no tiene español en el video, la tarjeta queda solo en inglés.
- El juego sale solo del video: palabras importantes de sus subtítulos y sus frases reales. Opcionalmente el profe agrega el significado de algunas palabras.
- YouTube no permite que una página lea los subtítulos sola (los bloquea el navegador y su API solo se los da al dueño del canal); por eso se pegan.
- Publica u oculta cada video, lo edita o lo borra.

**🧒 Alumno** (escribe su nombre):
- Ve la lista de videos publicados, con su mejor puntaje 🏆.
- Mira el video con el subtítulo en un globo de cómic y las tarjetas de frases
  (🔊 escuchar, 🔁 repetir, español sí/no, velocidad).
- Juega: 8 preguntas de 5 tipos: ¿qué significa?, ¿cómo se dice?, escucha y elige,
  ordena la frase y completa la frase. Racha 🔥, medalla y confeti al final.

## Ejecutar

```
npm install
npm run dev      # desarrollo en http://localhost:5173
npm run build    # genera dist/ para publicar (Netlify, Vercel, GitHub Pages)
```

## Importante: dónde se guardan los datos

En este prototipo los videos se guardan **en el navegador** (IndexedDB), así que lo que sube el profe
solo lo ve quien use ese mismo navegador y dispositivo. Sirve para la demostración.
Para que el profe suba desde su computadora y los alumnos vean desde sus celulares hace falta un servidor
(por ejemplo Supabase o Firebase): solo hay que cambiar `src/lib/db.js`, el resto de la app no cambia.
El código del profe tampoco es un inicio de sesión seguro; con el servidor se cambia por cuentas reales.

## Estructura

```
src/
├── App.jsx                       encabezado y rutas
├── lib/db.js                     videos, archivos, puntajes, código del profe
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
├── lib/bookmarklet.js            botón "Copiar subtítulos" para usar en youtube.com
├── lib/transcript.js             lee la transcripción de YouTube / .srt / .vtt y elige palabras importantes
└── data/lesson.json              video de ejemplo inicial (sin subtítulos: el profe pega los reales)
```
