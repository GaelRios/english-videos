// Banco del examen inicial. SOLO vive en el servidor: nunca se importa desde src/.
// La PRIMERA opción es siempre la correcta; el orden se revuelve al crear cada examen.
// skill: grammar | vocabulary | reading | listening. "script" es lo que dice el audio.
const q = (id, level, skill, prompt, options, extra = {}) => ({ id, level, skill, prompt, options, ...extra })

export const BANK = [
  // ---------- A1 ----------
  q('a1-01', 'A1', 'grammar', 'She ___ a student.', ['is', 'are', 'am', 'be']),
  q('a1-02', 'A1', 'grammar', 'They ___ in Monterrey.', ['live', 'lives', 'living', 'is live']),
  q('a1-03', 'A1', 'grammar', 'How many brothers ___ you have?', ['do', 'does', 'are', 'is']),
  q('a1-04', 'A1', 'vocabulary', 'My mother’s sister is my ___.', ['aunt', 'cousin', 'grandmother', 'niece']),
  q('a1-05', 'A1', 'grammar', 'I usually have breakfast ___ seven o’clock.', ['at', 'on', 'in', 'to']),
  q('a1-06', 'A1', 'vocabulary', 'It’s raining. Take your ___.', ['umbrella', 'sunglasses', 'wallet', 'homework']),
  q('a1-07', 'A1', 'reading', 'What does Diego do on Sundays?',
    ['He visits his grandparents.', 'He plays soccer.', 'He goes to school.', 'He washes his dogs.'],
    { passage: 'Hi! I’m Diego. I’m thirteen and I have two dogs. I play soccer on Saturdays, but on Sundays I visit my grandparents.' }),
  q('a1-l1', 'A1', 'listening', 'How much is the notebook?', ['35 pesos', '25 pesos', '53 pesos', '45 pesos'],
    { script: 'This notebook is nice. It is thirty-five pesos.' }),
  q('a1-l2', 'A1', 'listening', 'Where does Laura live?', ['In Mexico', 'In Canada', 'In the United States', 'In Spain'],
    { script: "My name is Laura. I'm from Canada, but I live in Mexico with my family." }),
  q('a1-l3', 'A1', 'listening', 'What time does the class start?', ['9:15', '9:45', '9:12', '8:45'],
    { script: 'The math class starts at a quarter past nine, in room twelve.' }),

  // ---------- A2 ----------
  q('a2-01', 'A2', 'grammar', 'We ___ to the movies last Friday.', ['went', 'go', 'have gone', 'were go']),
  q('a2-02', 'A2', 'grammar', 'This phone is ___ than my old one.', ['better', 'more good', 'best', 'the better']),
  q('a2-03', 'A2', 'grammar', 'I ___ my homework when the lights went out.', ['was doing', 'am doing', 'do', 'have done']),
  q('a2-04', 'A2', 'grammar', 'You ___ wear a helmet on a motorcycle. It’s the law.', ['must', 'might', 'would', 'could']),
  q('a2-05', 'A2', 'grammar', 'There isn’t ___ milk in the fridge.', ['any', 'some', 'many', 'a few']),
  q('a2-06', 'A2', 'vocabulary', 'I can’t find my keys. I’m ___ them.', ['looking for', 'looking at', 'looking after', 'looking like']),
  q('a2-07', 'A2', 'vocabulary', 'The train was two hours late, so we were very ___.', ['annoyed', 'delicious', 'careful', 'crowded']),
  q('a2-08', 'A2', 'grammar', '___ you ever been to Oaxaca?', ['Have', 'Did', 'Are', 'Do']),
  q('a2-09', 'A2', 'grammar', 'Look at those clouds! It ___ rain.', ['is going to', 'going to', 'will to', 'is go to']),
  q('a2-10', 'A2', 'reading', 'Ana’s book is due on Thursday, but she can only go on Friday. What can she do?',
    ['Return it on Friday and pay nothing.', 'Return it on Friday and pay extra.', 'Keep the book for another week.', 'Give it to the staff at the meeting.'],
    { passage: 'LIBRARY NOTICE: The library will close at 4 p.m. on Thursday because of a staff meeting. Books that are due on Thursday can be returned on Friday with no extra charge.' }),
  q('a2-l1', 'A2', 'listening', 'Why can’t Julia go to the party?',
    ['Her family has visitors.', 'She feels sick.', 'She has to study.', 'She doesn’t like parties.'],
    { script: "Hi Sam, it's Julia. Thanks for inviting me to your party. I'd love to go, but my cousins are visiting this weekend, so I have to stay home." }),
  q('a2-l2', 'A2', 'listening', 'Where is the museum?', ['Next to the park', 'Next to the bank', 'Opposite the bank', 'Behind the school'],
    { script: "To get to the museum, go straight for two blocks and turn left at the bank. It's next to the park." }),
  q('a2-l3', 'A2', 'listening', 'What did the speaker buy?', ['A green sweater', 'A blue jacket', 'A blue sweater', 'A green jacket'],
    { script: 'Yesterday I wanted to buy the blue jacket, but it was too expensive, so I bought a green sweater.' }),
  q('a2-l4', 'A2', 'listening', 'What will the weather be like in the afternoon?', ['Rainy', 'Sunny', 'Windy', 'Snowy'],
    { script: "It will be sunny in the morning, but take an umbrella, because it's going to rain in the afternoon." }),

  // ---------- B1 ----------
  q('b1-01', 'B1', 'grammar', 'If I ___ more time, I would learn to play the guitar.', ['had', 'have', 'would have', 'will have']),
  q('b1-02', 'B1', 'grammar', 'The bridge ___ in 1950.', ['was built', 'built', 'has built', 'was building']),
  q('b1-03', 'B1', 'grammar', 'She has lived here ___ 2019.', ['since', 'for', 'from', 'during']),
  q('b1-04', 'B1', 'grammar', 'He asked me where ___.', ['I lived', 'did I live', 'do I live', 'was I living']),
  q('b1-05', 'B1', 'grammar', 'I’m not used to ___ so early.', ['getting up', 'get up', 'got up', 'be getting up']),
  q('b1-06', 'B1', 'grammar', '___ it was raining, we finished the match.', ['Although', 'Despite', 'However', 'In spite']),
  q('b1-07', 'B1', 'grammar', 'The girl ___ won the contest is my neighbor.', ['who', 'which', 'whose', 'whom']),
  q('b1-08', 'B1', 'vocabulary', 'The concert was ___ because the singer was ill.', ['called off', 'taken off', 'put out', 'looked up']),
  q('b1-09', 'B1', 'grammar', 'By the time we arrived, the movie ___.', ['had already started', 'has already started', 'already starts', 'was already start']),
  q('b1-10', 'B1', 'reading', 'Why does Marcos tell new members what he doesn’t know?',
    ['To show that nobody knows everything.', 'To ask them for robotics lessons.', 'To explain why he wants to leave.', 'To prove that the captain is wrong.'],
    { passage: 'When Marcos first joined the robotics club, he almost quit. The others seemed to know everything, and he was afraid of asking silly questions. Then he noticed that even the team captain looked things up all the time. Two years later, Marcos is the one who welcomes new members, and he always begins by telling them what he doesn’t know.' }),
  q('b1-l1', 'B1', 'listening', 'How did the speaker travel?', ['By car', 'By bus', 'On foot', 'By bike'],
    { script: 'I was going to take the bus, but my neighbor offered me a ride in her car, which was lucky, because I later heard that the bus had broken down.' }),
  q('b1-l2', 'B1', 'listening', 'What must students do to get more time?',
    ['Tell their teacher in advance.', 'Hand in half of the project.', 'Choose a different topic.', 'Work with a partner.'],
    { script: 'The school has decided to extend the deadline for the science project. Instead of this Friday, you now have until the following Wednesday, as long as you tell your teacher in advance.' }),
  q('b1-l3', 'B1', 'listening', 'How did the speaker feel at the end of the book?',
    ['She was really enjoying it.', 'She was bored with it.', 'She was confused by it.', 'She was angry about it.'],
    { script: "To be honest, I expected the book to be boring. It took me a while to get into it, but by the end, I couldn't put it down." }),
  q('b1-l4', 'B1', 'listening', 'What is the problem?',
    ['They can’t sit together.', 'There are no tickets left.', 'The tickets cost too much.', 'They chose the wrong day.'],
    { script: "We should have booked the tickets earlier. Now the only seats left are in different rows, so we won't be able to sit together." }),
]

export const byId = new Map(BANK.map((x) => [x.id, x]))
