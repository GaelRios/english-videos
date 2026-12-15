import SubtitleCard from './SubtitleCard'

export default function SubtitleCards({ lines, activeIndex, showSpanish, onSelect, onRepeat }) {
  return (
    <ol className="cards" aria-label="Subtítulos del video">
      {lines.map((line, i) => (
        <SubtitleCard
          key={i}
          line={line}
          index={i}
          active={i === activeIndex}
          done={activeIndex > -1 && i < activeIndex}
          showSpanish={showSpanish}
          onSelect={onSelect}
          onRepeat={onRepeat}
        />
      ))}
    </ol>
  )
}
