// The quick buttons under the chat.
// Each button just sends a ready-made message to the agent.
const quickButtons = [
  { label: 'Summarize this', message: 'Summarize this material.' },
  { label: 'Quiz us', message: 'Make a 5-question quiz on this material.' },
  { label: 'Explain simpler', message: 'Explain your last answer in simpler words, with an everyday example.' },
]

type QuickButtonsProps = {
  disabled: boolean
  onPick: (message: string) => void
}

function QuickButtons({ disabled, onPick }: QuickButtonsProps) {
  return (
    <div className="quick-buttons">
      <span className="try-label">Try</span>
      {quickButtons.map((button) => (
        <button
          key={button.label}
          type="button"
          className="soft-button"
          disabled={disabled}
          onClick={() => onPick(button.message)}
        >
          {button.label}
        </button>
      ))}
    </div>
  )
}

export default QuickButtons
