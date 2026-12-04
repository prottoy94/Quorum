import ReactMarkdown from 'react-markdown'

type ChatMessageProps = {
  sender: string
  text: string
  isAgent: boolean
}

// One message bubble in the chat.
// The agent writes markdown (bold text, lists, quizzes), so its text is shown with ReactMarkdown.
function ChatMessage({ sender, text, isAgent }: ChatMessageProps) {
  if (isAgent) {
    return (
      <div className="message agent-message">
        <p className="message-sender">{sender}</p>
        <div className="bubble agent-bubble">
          {text ? <ReactMarkdown>{text}</ReactMarkdown> : <p className="waiting">…</p>}
        </div>
      </div>
    )
  }

  return (
    <div className="message student-message">
      <p className="message-sender">{sender}</p>
      <div className="bubble student-bubble">{text}</div>
    </div>
  )
}

export default ChatMessage
