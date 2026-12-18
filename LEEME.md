# English Academy

Plataforma de inglés para alumnos de 1º de secundaria a 1º de prepa. Ya tiene cuentas, examen inicial (A1, A2 o B1) y videos propios con subtítulos automáticos.

## Probarla en esta computadora

No hace falta cuenta de Firebase ni tarjeta. Todo corre en un simulador.

1. Abre una terminal en esta carpeta y escribe `npm install`. Luego `npm --prefix functions install`.
2. Escribe `npm run emulators` y deja esa ventana abierta. Pide Java 21 o más nuevo; si tienes Android Studio, usa el suyo.
   Los datos de prueba se guardan al cerrarlo con **Ctrl+C** (en `C:\Users\<tu usuario>\english-academy-datos`) y vuelven al abrirlo. Para empezar en blanco: `npm run emulators -- --fresh`.
3. Abre otra terminal y escribe `npm run seed`. Crea las cuentas de prueba.
4. Ahí mismo escribe `npm run dev` y abre `http://localhost:5174`.

| Quién | Usuario | Contraseña |
|---|---|---|
| Profe | teacher@example.com | demo-teacher |
| Tutor | tutor@example.com | demo-tutor |
| Alumno | sofia | demo-student |

Al cerrar el simulador se borra todo. Estas cuentas no existen en la versión real.

## Cómo funciona

- **Tutor:** crea su cuenta, acepta el aviso de privacidad y da de alta hasta 6 alumnos. Puede cambiarles la contraseña o borrar todos sus datos.
- **Alumno:** entra con usuario y contraseña, sin correo. Hace el examen una vez y después entra a su clase, con cinco secciones de su nivel: Grammar, Reading, Videos, Movies y Games. Gana XP con sus aciertos y juegos.
- **Profe:** ve a todos, sus aciertos por nivel y si salieron de la página o reabrieron el examen. Puede permitir otro examen. Crea y edita las clases, los videos, las películas y las listas de palabras de los juegos de cada nivel.

**El examen:** 24 preguntas al azar de un banco de 38 (gramática, vocabulario, lectura y audio), en 25 minutos. Para A2 hay que acertar 6 de 9 preguntas de A2. Para B1, además, 6 de 9 de B1.

**Las clases:** en "Lessons" la profe crea ejercicios de gramática (una explicación y preguntas) y lecturas con preguntas de comprensión, para A1, A2 o B1. Marca la respuesta correcta y una explicación opcional. Con "Add the starter lessons" se agregan 6 clases de ejemplo (una de cada tipo por nivel), ya con audio. El alumno contesta, ve al instante si acertó y por qué, y su calificación se guarda. (Las reglas ya dejan que el tutor y la profe lean esas calificaciones, pero todavía no se muestran en sus pantallas.)

**Las tarjetas de los videos:** se ven como historias: una frase a la vez, en inglés y español, y cada palabra se ilumina justo cuando se dice. Avanzan a la derecha deslizando, tocando los lados o con las flechas. Cada tarjeta reproduce solo su frase; hay modo lento, modo automático (el video corre y las tarjetas lo siguen) y un botón para ocultar el español.

**Los juegos:** cuatro juegos animados, con instrucciones en inglés, que usan las listas de palabras que escribe la profe (o las 6 de ejemplo):
- *Match Up:* voltear cartas y juntar cada palabra con su significado.
- *Word Rain:* caen palabras en inglés; hay que tocar la que corresponde a la palabra en español antes de que llegue al suelo.
- *Sentence Builder:* armar la oración en inglés tocando las palabras en orden.
- *Listen Up:* escuchar la palabra y elegir su significado.

Se guarda el mejor puntaje de cada juego. La voz de los juegos es la del dispositivo del alumno.

**Las películas:** en "Videos & movies" la profe elige el tipo *Movie*. La película se ve completa y las tarjetas la van siguiendo; el alumno puede pausar, repetir una frase o ir más lento, y la próxima vez sigue donde se quedó. Acepta MP4 de hasta 2 GB. Para publicarla, la profe confirma que puede mostrarla: que es propia, libre (dominio público o licencia abierta) o que la escuela tiene licencia. Una película comercial normal no se puede subir sin permiso.

**Los videos:** la profe abre "Videos", elige un archivo de su computadora y la página escucha el audio y crea las tarjetas en inglés y español. Las revisa, elige el nivel y publica.

- Es gratis y el audio no se manda a ningún servicio: el trabajo lo hace el navegador de la profe. La primera vez descarga unos 500 MB y necesita internet.
- Con tarjeta gráfica usa un modelo más preciso (Whisper small). En una prueba con mucho ruido de fondo no falló ninguna palabra; el modelo anterior fallaba 5 de 172.
- El audio se corta en los silencios, para no partir palabras. Si el modelo se salta el final de un tramo, lo vuelve a escuchar.
- Tarda más o menos lo que dura el video. Hay que dejar la pestaña abierta, de preferencia en Chrome o Edge en una computadora.
- Puede fallar alguna palabra, sobre todo con música, ruido o varias personas a la vez. Por eso se revisa antes de publicar.
- El límite es de 300 MB por video y 2 GB por película (MP4).
- Usa modelos abiertos: Whisper small o base (inglés) y Opus-MT (traducción).

## Seguridad

- Las respuestas correctas están solo en `functions/`. Nunca llegan al navegador.
- **Si subes esto a GitHub, el repositorio debe ser privado.** El banco de preguntas incluye las respuestas.
- El servidor elige las preguntas, lleva el reloj y califica. Igual en las clases: las respuestas viven aparte (`lessonKeys`) y solo el servidor las lee.
- Cada alumno solo puede abrir las clases, videos y audios publicados de su nivel. Lo revisan las reglas, no la pantalla.
- Desde el navegador nadie puede escribir en la base (`firestore.rules`).
- El clic derecho, copiar, imprimir y F12 están bloqueados. Eso solo desanima: alguien que sepa puede saltárselo, y nada impide tomar una foto con otro celular. Lo mismo pasa con los videos: el botón de descargar está oculto, pero alguien que sepa puede guardarlos.

## Carpetas

| Carpeta | Qué tiene |
|---|---|
| `src/` | Lo que se ve: pantallas y estilos |
| `functions/` | El servidor: cuentas, preguntas y calificación |
| `firestore.rules`, `storage.rules` | Quién puede leer y subir qué |
| `public/audio/` | Audios del examen |
| `functions/content/` | Clases y listas de palabras de ejemplo, y audios de las lecturas |
| `scripts/` | Simulador, cuentas de prueba y grabación de audios |
| `tests/` | Pruebas del servidor y de las reglas |

Pruebas: `npm run test:unit`, y con el simulador abierto, `npm run test:emulator`.

## Falta antes de usarla con alumnos reales

- Crear el proyecto de Firebase. Publicar el servidor pide el plan Blaze, con tarjeta.
- Cuidar el costo de los videos y sobre todo de las películas: Firebase cobra por guardarlos y por cada vez que se ven, después de una parte gratis. Una película de 1 GB vista por 30 alumnos son 30 GB de descarga.
- Crear la cuenta real de la profe y darle su permiso.
- Que la profe revise las preguntas y los cortes de nivel. Son originales, pero no están validados con alumnos.
- Escuchar los audios. Ahora usan voces naturales (Kokoro, modelo abierto y gratis que corre en la computadora). Para regrabarlos: `node scripts/audio.mjs`. Las lecturas que escriba la profe usan la voz del dispositivo del alumno.
- Mandar el resultado del examen al tutor por correo y WhatsApp: necesita una cuenta de correo para enviar y WhatsApp Business de Meta.
- Que un abogado revise el aviso de privacidad: se guardan datos de menores.
