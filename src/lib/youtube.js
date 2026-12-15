// Saca el id de un enlace de YouTube (watch, youtu.be, shorts, embed) o acepta el id directo
export function parseYouTubeId(input = '') {
  const text = input.trim()
  if (/^[\w-]{11}$/.test(text)) return text
  const m = text.match(/(?:youtu\.be\/|v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/)
  return m ? m[1] : ''
}

export const thumbnail = (video) =>
  video.source === 'youtube' && video.youtubeId ? `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg` : ''

export function fmtTime(t = 0) {
  const m = Math.floor(t / 60)
  const s = (t % 60).toFixed(1).padStart(4, '0')
  return `${m}:${s}`
}
