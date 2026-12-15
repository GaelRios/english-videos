// Pronunciación con la voz del navegador (funciona sin internet en la mayoría de equipos)
export function speak(text, rate = 0.9) {
  if (!('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'
  u.rate = rate
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang?.startsWith('en'))
  if (voice) u.voice = voice
  window.speechSynthesis.speak(u)
}
