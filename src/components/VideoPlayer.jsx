import { useEffect, useImperativeHandle, useRef } from 'react'

// Carga la API de YouTube una sola vez
let ytApiPromise = null
function loadYouTubeApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT)
  if (!ytApiPromise) {
    ytApiPromise = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady
      window.onYouTubeIframeAPIReady = () => {
        prev && prev()
        resolve(window.YT)
      }
      const s = document.createElement('script')
      s.src = 'https://www.youtube.com/iframe_api'
      document.head.appendChild(s)
    })
  }
  return ytApiPromise
}

/**
 * Reproductor que funciona con YouTube o con un MP4 propio.
 * Expone por ref: play, pause, seek(t), setRate(r), getTime(), isPlaying().
 * Llama onTime(segundos) varias veces por segundo.
 */
export default function VideoPlayer({ video, onTime, onPlayingChange, ref, children }) {
  const containerRef = useRef(null)
  const ytRef = useRef(null)
  const mp4Ref = useRef(null)
  const useMp4 = video.source === 'mp4' && video.mp4

  useImperativeHandle(ref, () => ({
    play() {
      if (useMp4) mp4Ref.current?.play()
      else ytRef.current?.playVideo?.()
    },
    pause() {
      if (useMp4) mp4Ref.current?.pause()
      else ytRef.current?.pauseVideo?.()
    },
    seek(t) {
      if (useMp4) { if (mp4Ref.current) mp4Ref.current.currentTime = t }
      else ytRef.current?.seekTo?.(t, true)
    },
    setRate(r) {
      if (useMp4) { if (mp4Ref.current) mp4Ref.current.playbackRate = r }
      else ytRef.current?.setPlaybackRate?.(r)
    },
    getTime() {
      if (useMp4) return mp4Ref.current?.currentTime ?? 0
      return ytRef.current?.getCurrentTime?.() ?? 0
    },
  }), [useMp4])

  // YouTube
  useEffect(() => {
    if (useMp4) return
    let cancelled = false
    loadYouTubeApi().then((YT) => {
      if (cancelled || !containerRef.current) return
      // YouTube reemplaza el nodo por un iframe: usamos un hijo creado a mano
      // para que React no pierda el control de su propio <div>.
      const mount = document.createElement('div')
      containerRef.current.replaceChildren(mount)
      ytRef.current = new YT.Player(mount, {
        videoId: video.youtubeId,
        width: '100%',
        height: '100%',
        playerVars: {
          start: video.start,
          end: video.end,
          playsinline: 1, // necesario en iPhone
          rel: 0,
          modestbranding: 1,
          cc_load_policy: 0,
          iv_load_policy: 3,
        },
        events: {
          onStateChange: (e) => {
            onPlayingChange?.(e.data === YT.PlayerState.PLAYING)
            // Al terminar, YouTube muestra videos sugeridos: avisamos que llegó al final
            if (e.data === YT.PlayerState.ENDED) onTime?.(video.end)
          },
        },
      })
    })
    return () => {
      cancelled = true
      ytRef.current?.destroy?.()
      ytRef.current = null
    }
  }, [useMp4, video.youtubeId, video.start, video.end])

  // Reloj: informa el tiempo actual y respeta el minuto (start → end)
  useEffect(() => {
    const id = setInterval(() => {
      let t = 0
      if (useMp4) t = mp4Ref.current?.currentTime ?? 0
      else t = ytRef.current?.getCurrentTime?.() ?? 0
      if (t >= video.end) {
        if (useMp4) mp4Ref.current?.pause()
        else ytRef.current?.pauseVideo?.()
      }
      onTime?.(t)
    }, 150)
    return () => clearInterval(id)
  }, [useMp4, video.end, onTime])

  return (
    <div className="video-frame">
      {useMp4 ? (
        <video
          ref={mp4Ref}
          src={video.mp4}
          controls
          playsInline
          preload="metadata"
          onLoadedMetadata={(e) => { e.currentTarget.currentTime = video.start }}
          onPlay={() => onPlayingChange?.(true)}
          onPause={() => onPlayingChange?.(false)}
        />
      ) : (
        <div ref={containerRef} className="yt-host" />
      )}
      {children}
    </div>
  )
}
