import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { currentTime } from '@/lib/time'
import ChatBubble, { type ChatMessage } from './ChatBubble'

// Example messages so the group chat is not empty.
// Later the messages will come from the other members in real time.
const exampleMessages: ChatMessage[] = [
  { id: 1, sender: 'Arif', initials: 'AH', role: 'student', time: '14:02', note: '', text: 'Can we do the second law again after this?' },
  { id: 2, sender: 'Sara', initials: 'SK', role: 'student', time: '14:03', note: '', text: 'My mic is acting up, I will type here for now.' },
  { id: 3, sender: 'Nadia', initials: 'NI', role: 'student', time: '14:05', note: '', text: 'I shared newtons_laws.pdf in Files.' },
]

type GroupChatProps = {
  userName: string
}

// The "Group chat" tab: messages between the members of the room.
function GroupChat({ userName }: GroupChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(exampleMessages)
  const [input, setInput] = useState('')

  // An empty div at the bottom of the chat. We scroll to it so the newest message is visible.
  const chatBottomRef = useRef<HTMLDivElement>(null)

  // Runs every time a new message is added.
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages])

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    setInput(event.target.value)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // stop the browser from reloading the page

    if (!input.trim()) {
      return
    }

    const myMessage: ChatMessage = {
      id: Date.now(), sender: userName, initials: '', role: 'me', time: currentTime(), note: '', text: input,
    }

    setMessages([...messages, myMessage])
    setInput('')
  }

  return (
    <>
      <div className="chat-messages">
        {messages.map((message) => (
          <ChatBubble key={message.id} message={message} />
        ))}
        <div ref={chatBottomRef} />
      </div>

      <div className="ask-row">
        <form className="ask-box" onSubmit={handleSubmit}>
          <input
            value={input}
            onChange={handleInputChange}
            placeholder="Message the group…"
            aria-label="Message the group"
          />
          <button type="submit" className="ask-button">Send</button>
        </form>
      </div>
    </>
  )
}

export default GroupChat
