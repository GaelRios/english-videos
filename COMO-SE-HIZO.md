# English Videos: cómo se hizo

**English Videos** es una página web para que niños aprendan inglés. La usan dos tipos de personas:

- **El profe** sube videos cortos de YouTube (de 1 minuto, más o menos). Pega la transcripción del video y la app crea sola las tarjetas de subtítulos y un juego.
- **El alumno** escribe su nombre, ve el video con los subtítulos en inglés (y en español si quiere) y después juega para practicar.

Funciona en celular, tablet y computadora, y lo que sube el profe lo ven todos los alumnos desde cualquier dispositivo.

---

## 1. Herramientas que se usaron

### Para programar
| Herramienta | Para qué sirve |
|---|---|
| **React 19** | Librería de JavaScript para hacer la interfaz. Cada parte de la pantalla (tarjeta, botón, juego) es un "componente" que se puede reutilizar. |
| **Vite 7** | Herramienta que arranca la app mientras se programa (`npm run dev`) y la empaqueta para publicarla (`npm run build`). |
| **JavaScript (JSX)** | El lenguaje en el que está escrita la app. JSX es JavaScript con etiquetas parecidas a HTML. |
| **CSS** | Los colores, letras, animaciones y el diseño que se adapta al celular. Todo está en `src/styles.css`. |
| **Node.js y npm** | Node ejecuta las herramientas en la computadora; npm instala las librerías que necesita el proyecto. |
| **Visual Studio Code** | Editor donde se abre y modifica el código. |
| **Claude Code** | Asistente de inteligencia artificial que escribió el código, lo probó en un navegador y fue corrigiendo errores siguiendo las indicaciones del creador. |

### Servicios en internet
| Servicio | Para qué sirve | Costo |
|---|---|---|
| **GitHub** | Guarda el código y su historial de cambios (repositorio `english-videos`). | Gratis |
| **Render** | Publica la página en internet. Cada vez que se sube un cambio a GitHub, Render lo publica solo. | Gratis (sitio estático) |
| **Supabase** | La **base de datos** en la nube, las **cuentas del profe** y el lugar donde se guardan los archivos de video. | Gratis |
| **YouTube** | De ahí salen los videos. Se muestran con el reproductor oficial de YouTube (YouTube IFrame API), sin descargarlos. | Gratis |
| **Google Fonts** | Las letras: **Baloo 2** para los títulos y **Nunito** para el texto. | Gratis |

### Funciones que ya trae el navegador
- **Voz del navegador** (Web Speech API, `speechSynthesis`): lee en voz alta las palabras, las frases y las instrucciones del juego.
- **localStorage**: guarda en el celular del alumno su nombre y su mejor puntaje.

### Dibujos
El logo (una tele sonriente), las ilustraciones (una tablet y un pizarrón con ABC), las medallas y los íconos están **dibujados con código (SVG)**. No se usaron imágenes de otras personas, así que no hay problemas de derechos de autor.

---

## 2. Cómo se fue haciendo (paso a paso)

1. **Idea y primer prototipo.** Al principio era una app de videos de superhéroes con subtítulos en tarjetas, para niños de nivel A2.
2. **Dos usuarios.** Se agregaron la entrada de **alumno** y la de **profe**, el panel para subir videos y el **juego**.
3. **Logo, diseño y pruebas.** Se probó la app "a lo bruto" para encontrar errores y se corrigieron 13 problemas, como datos que se perdían o pantallas que fallaban.
4. **Subtítulos reales.** Las tarjetas dejaron de ser inventadas: ahora salen de la **transcripción real del video de YouTube**. El profe la copia de YouTube (Ctrl+A, Ctrl+C) y la pega; la app reconoce sola los tiempos y las frases. También acepta archivos de subtítulos `.srt` y `.vtt`.
5. **Publicación.** Se creó el repositorio en GitHub y se publicó en Render.
6. **Base de datos en la nube.** Al principio los videos se guardaban solo en el navegador de la laptop, así que en el celular no aparecían. Se creó la base de datos en **Supabase** y se conectó la app. Desde entonces el profe entra con **correo y contraseña**.
7. **Diseño infantil.** El estilo de cómic de superhéroes se cambió por uno de infancia: cielo con nubes y estrellas, letra redondeada, colores suaves y una mascota.
8. **Todo en inglés y juego mejorado.** Todos los textos de la app se pasaron al inglés, y el juego ganó instrucciones claras, voz, animaciones, la mascota y estrellas.

---

## 3. Base de datos (Supabase)

Supabase usa una base de datos **PostgreSQL**. Se creó con el archivo `supabase/schema.sql`, que se pega en el **SQL Editor** de Supabase.

### Tablas
| Tabla | Qué guarda |
|---|---|
| **teachers** | Las cuentas que tienen permiso de profe, con su nombre. |
| **videos** | Cada video: título, descripción, enlace de YouTube (o archivo MP4), segundo de inicio y de fin, **las tarjetas** (frase en inglés, frase en español y tiempo), **las palabras del juego**, la transcripción pegada y si está **publicado** o es borrador. |
| **scores** | Los puntajes del juego: qué video, nombre del alumno y cuántas acertó de cuántas. |

Además hay un **almacenamiento de archivos** llamado `videos` para los MP4 que suba el profe (50 MB como máximo).

### Seguridad (reglas RLS)
La base de datos misma decide quién puede hacer qué, aunque alguien intente saltarse la app:

- **Alumnos (sin cuenta):** solo **ven los videos publicados** y **guardan su puntaje**. No pueden ver los puntajes de otros, ni crear, editar o borrar nada.
- **Profe (con cuenta y registrado en `teachers`):** crea, edita, publica y borra **sus** videos, y ve los puntajes de sus videos.
- **Una cuenta cualquiera** que no esté en `teachers` **no puede** subir nada.
- El registro público de cuentas está **apagado**. Las cuentas de profe se crean en Supabase (Authentication → Add user) y se les da permiso con `supabase/agregar-profe.sql`.

### Claves
- La app usa la **clave pública** (*publishable key*). Es normal que esté en el código: está hecha para eso, y la seguridad la dan las reglas de arriba.
- La **clave secreta** (*secret / service_role*) y la contraseña de la base de datos **nunca** se ponen en la app ni se comparten.

---

## 4. Carpetas y archivos (qué hay en cada uno)

```
avengers-english/
├── index.html                  Página base: título de la pestaña e idioma
├── package.json                Lista de librerías del proyecto y comandos (dev, build)
├── vite.config.js              Configuración de Vite
├── LEEME.md                    Instrucciones cortas del proyecto
├── COMO-SE-HIZO.md             Este documento
├── public/
│   └── favicon.svg             Ícono de la pestaña (la tele)
├── supabase/
│   ├── schema.sql              Crea las tablas, reglas de seguridad y almacenamiento
│   └── agregar-profe.sql       Da permiso de profe a una cuenta
└── src/                        Código de la app
    ├── main.jsx                Arranca la app (y recupera la sesión del profe)
    ├── App.jsx                 Encabezado y decide qué pantalla mostrar
    ├── styles.css              Todo el diseño: colores, letras, animaciones, celular
    ├── speak.js                Voz que lee en inglés
    │
    ├── pages/                  PANTALLAS
    │   ├── Home.jsx            Inicio: "Who are you?" (alumno o profe)
    │   ├── StudentList.jsx     Lista de videos para el alumno
    │   ├── Watch.jsx           Ver el video con subtítulos y el juego
    │   ├── TeacherDashboard.jsx  Panel del profe: sus videos, publicar, borrar
    │   └── VideoEditor.jsx     Subir/editar video, pegar transcripción, palabras
    │
    ├── components/             PIEZAS que usan las pantallas
    │   ├── VideoPlayer.jsx     Reproductor (YouTube o MP4) que corta el minuto elegido
    │   ├── SubtitleCards.jsx   Lista de tarjetas de subtítulos
    │   ├── SubtitleCard.jsx    Una tarjeta: frase en inglés/español, escuchar, repetir
    │   ├── Controls.jsx        Botones de español ON/OFF y velocidad (1x, 0.75x, 0.5x)
    │   ├── Game.jsx            El juego completo (preguntas, instrucciones, mascota)
    │   ├── Logo.jsx            Logo de la tele + "English Videos"
    │   ├── Illustrations.jsx   Dibujos del inicio y medallas
    │   ├── Icon.jsx            Íconos (play, estrella, bocina…)
    │   └── ErrorBoundary.jsx   Si una pantalla falla, muestra un aviso en vez de quedar en blanco
    │
    └── lib/                    LÓGICA (sin dibujos)
        ├── supabase.js         Conexión con Supabase
        ├── db.js               Guardar y leer videos y puntajes; entrada del profe
        ├── transcript.js       Lee la transcripción de YouTube / .srt / .vtt y crea tarjetas
        ├── youtube.js          Saca el código del video de un enlace de YouTube
        └── router.js           Navegación entre pantallas (#/videos, #/profe…)
```

### Arquitectura
Es una **SPA** (aplicación de una sola página) hecha con **componentes**, organizada en tres capas:

- **pages:** las pantallas.
- **components:** las piezas visuales.
- **lib:** la lógica y los datos.

No tiene servidor propio: la página es estática (Render) y habla directo con **Supabase**, que funciona como "backend como servicio".

---

## 5. Cómo funciona por dentro

### Las tarjetas de subtítulos
1. El profe pega la transcripción de YouTube.
2. `transcript.js` busca los tiempos (por ejemplo `0:47`) y la frase que va con cada uno. Ignora el resto de la página copiada (títulos, botones y otros videos).
3. Se queda solo con las frases que caen dentro del minuto elegido. Si también se pegó la transcripción en español, junta cada frase en inglés con su traducción por tiempo.
4. Mientras el video corre, la tarjeta de ese momento se ilumina y la frase aparece en un globo debajo del video.

Los subtítulos **no se inventan ni se traducen con una máquina**: son los del video.

### El juego (7 u 8 preguntas, todas sacadas del video)
| Pregunta | Qué hace el niño |
|---|---|
| 👂 **Listen and choose** | Escucha una palabra y elige cuál es. |
| 📖 **What does it mean?** | Lee una frase del video y elige su traducción. |
| 🧩 **Put the words in order** | Arma una frase del video tocando las palabras en orden. |
| ✏️ **Fill in the blank** | Completa la palabra que falta en una frase. |
| 🤔 / 💬 **Meaning / Say it in English** | Solo aparecen si el profe escribió el significado de algunas palabras. |

Cada pregunta tiene instrucciones con pasos y un botón para escucharlas. Al terminar aparece una medalla (oro, plata o bronce) y el puntaje se guarda.

---

## 6. Cómo se publica un cambio

1. Se edita el código en la computadora (VS Code / Claude Code).
2. Se prueba con `npm run dev` en `http://localhost:5173`.
3. Se guarda con **git** (`git commit`) y se sube a **GitHub** (`git push`).
4. **Render** ve el cambio y en 1 o 2 minutos la página nueva queda en internet.

## 7. Qué se necesita para seguir trabajando en ella
- Node.js instalado y, dentro de la carpeta, `npm install` y luego `npm run dev`.
- Acceso a la cuenta de **GitHub** (código), **Render** (publicación) y **Supabase** (base de datos y cuentas del profe).
