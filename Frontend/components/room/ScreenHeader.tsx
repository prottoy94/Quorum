type ScreenHeaderProps = {
  tag: string // "NOTE", "PDF", "PNG"…
  title: string
  presenterText: string // "You are presenting" or "Nadia is presenting"
  canStop: boolean // the presenter and the group owner can stop sharing
  onStop: () => void
}

// The line at the top of the main screen: what is shown, who shows it, and "Stop sharing".
function ScreenHeader({ tag, title, presenterText, canStop, onStop }: ScreenHeaderProps) {
  return (
    <div className="screen-header">
      <div className="screen-title">
        <span className="note-tag">{tag}</span>
        <span className="note-name">{title}</span>
        <span className="presenter">{presenterText}</span>
      </div>

      {canStop && <button className="stop-button" onClick={onStop}>Stop sharing</button>}
    </div>
  )
}

export default ScreenHeader
