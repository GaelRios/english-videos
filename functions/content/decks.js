// Listas de palabras iniciales (originales) para los juegos, dos por nivel.
const list = (text) => text.trim().split('\n').map((line) => {
  const [en, es] = line.split(' = ').map((x) => x.trim())
  return { en, es }
})

export const STARTER_DECKS = [
  {
    id: 'starter-a1-home',
    level: 'A1',
    title: 'My day at home',
    words: list(`
wake up = despertarse
breakfast = desayuno
kitchen = cocina
bedroom = recámara
brush my teeth = lavarme los dientes
homework = tarea
shower = regadera
dinner = cena
sleep = dormir
weekend = fin de semana
always = siempre
never = nunca`),
    sentences: list(`
I wake up at seven every day. = Me despierto a las siete todos los días.
My brother never eats breakfast. = Mi hermano nunca desayuna.
We do our homework in the kitchen. = Hacemos la tarea en la cocina.
She takes a shower after school. = Ella se baña después de la escuela.
On the weekend I sleep late. = El fin de semana duermo hasta tarde.
Dinner is ready at eight. = La cena está lista a las ocho.`),
  },
  {
    id: 'starter-a1-school',
    level: 'A1',
    title: 'Food and school',
    words: list(`
classroom = salón de clases
teacher = maestro
notebook = cuaderno
pencil = lápiz
lunch = almuerzo
apple = manzana
water = agua
chicken = pollo
easy = fácil
difficult = difícil
friend = amigo
favorite = favorito`),
    sentences: list(`
My favorite subject is science. = Mi materia favorita es ciencias.
Can I borrow your pencil? = ¿Me prestas tu lápiz?
We eat lunch with our friends. = Comemos con nuestros amigos.
The math test was very difficult. = El examen de matemáticas fue muy difícil.
I drink water in every class. = Tomo agua en todas las clases.
Our teacher is very funny. = Nuestro maestro es muy chistoso.`),
  },
  {
    id: 'starter-a2-travel',
    level: 'A2',
    title: 'Travel and places',
    words: list(`
airport = aeropuerto
ticket = boleto
suitcase = maleta
beach = playa
hotel = hotel
map = mapa
left = izquierda
right = derecha
crowded = lleno de gente
expensive = caro
trip = viaje
abroad = en el extranjero`),
    sentences: list(`
We arrived at the airport very early. = Llegamos al aeropuerto muy temprano.
I forgot my ticket at home. = Olvidé mi boleto en casa.
The beach was crowded on Saturday. = La playa estaba llena el sábado.
Turn left at the next corner. = Da vuelta a la izquierda en la siguiente esquina.
Have you ever traveled abroad? = ¿Alguna vez has viajado al extranjero?
The hotel was expensive but nice. = El hotel era caro pero bonito.`),
  },
  {
    id: 'starter-a2-feelings',
    level: 'A2',
    title: 'Feelings and free time',
    words: list(`
bored = aburrido
excited = emocionado
worried = preocupado
proud = orgulloso
tired = cansado
scared = asustado
hang out = pasar el rato
practice = practicar
join = unirse
enjoy = disfrutar
match = partido
concert = concierto`),
    sentences: list(`
I was so excited before the concert. = Estaba muy emocionado antes del concierto.
My parents were proud of me. = Mis papás estaban orgullosos de mí.
We hang out at the park after school. = Pasamos el rato en el parque después de la escuela.
She joined the soccer team last year. = Ella se unió al equipo de fútbol el año pasado.
He was tired after the match. = Él estaba cansado después del partido.
Don’t be worried about the exam. = No te preocupes por el examen.`),
  },
  {
    id: 'starter-b1-tech',
    level: 'B1',
    title: 'Technology and media',
    words: list(`
download = descargar
screen = pantalla
password = contraseña
upload = subir
device = dispositivo
search = buscar
follower = seguidor
privacy = privacidad
fake news = noticias falsas
reliable = confiable
update = actualizar
addicted = adicto`),
    sentences: list(`
You should never share your password. = Nunca deberías compartir tu contraseña.
I have spent too much time on my screen today. = Hoy he pasado demasiado tiempo frente a la pantalla.
If a website isn’t reliable, look for another source. = Si un sitio no es confiable, busca otra fuente.
She has just uploaded a new video. = Ella acaba de subir un video nuevo.
Some people are addicted to social media. = Algunas personas son adictas a las redes sociales.
Check the news before you share it. = Revisa la noticia antes de compartirla.`),
  },
  {
    id: 'starter-b1-planet',
    level: 'B1',
    title: 'Our planet',
    words: list(`
pollution = contaminación
recycle = reciclar
waste = desperdicio
climate change = cambio climático
renewable = renovable
drought = sequía
species = especie
protect = proteger
reduce = reducir
plastic = plástico
temperature = temperatura
energy = energía`),
    sentences: list(`
If we recycle more, there will be less waste. = Si reciclamos más, habrá menos desperdicio.
Many species have disappeared because of pollution. = Muchas especies han desaparecido por la contaminación.
Solar energy is a renewable source. = La energía solar es una fuente renovable.
The drought has affected many farmers. = La sequía ha afectado a muchos agricultores.
We should reduce the plastic we use. = Deberíamos reducir el plástico que usamos.
The temperature keeps going up every year. = La temperatura sigue subiendo cada año.`),
  },
]
