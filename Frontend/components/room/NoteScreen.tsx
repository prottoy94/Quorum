import { useEffect, useState, type ChangeEvent } from 'react'
import { apiRequest } from '@/lib/api'
import { getSocket } from '@/lib/socket'
import { documentToText, textToDocument } from '@/lib/notes'
import type { Note, NoteDocument } from '@/lib/types'
import ScreenHeader from './ScreenHeader'

type NoteScreenProps = {
  groupId: string
  noteId: string
  isPresenter: boolean
  presenterText: string
  canStop: boolean
  onStop: () => void
}

// A note on the main screen.
//  - The presenter can type in it. Every change is sent to the room right away ("note:live"),
//    and the note is saved 1 second after they stop typing.
//  - Everyone else sees the text change live ("note:updated").
function NoteScreen({ groupId, noteId, isPresenter, presenterText, canStop, onStop }: NoteScreenProps) {
  const [title, setTitle] = useState('Loading…')
  const [text, setText] = useState('')
  const [hasChanges, setHasChanges] = useState(false) // typed something that is not saved yet
  const [saveStatus, setSaveStatus] = useState('')
  const [errorText, setErrorText] = useState('')

  // Runs when the note opens: load it, then listen for the presenter's typing.
  useEffect(() => {
    loadNote()

    const socket = getSocket()

    function handleNoteUpdated(data: { noteId: string; content: NoteDocument }) {
      if (data.noteId === noteId) {
        setText(documentToText(data.content))
      }
    }

    socket.on('note:updated', handleNoteUpdated)

    return () => {
      socket.off('note:updated', handleNoteUpdated)
    }
  }, [noteId])

  // Saves the note 1 second after the last key press.
  // Every new key press cancels the old timer and starts a new one.
  useEffect(() => {
    if (!hasChanges) {
      return
    }

    const timer = setTimeout(saveNote, 1000)

    return () => {
      clearTimeout(timer)
    }
  }, [text, hasChanges])

  async function loadNote() {
    try {
      const note: Note = await apiRequest(`/notes/${noteId}`)
      setTitle(note.title)
      setText(documentToText(note.content))
    } catch (error) {
      if (error instanceof Error) {
        setErrorText(error.message)
      }
    }
  }

  async function saveNote() {
    setHasChanges(false)
    setSaveStatus('Saving…')

    try {
      await apiRequest(`/notes/${noteId}`, 'PATCH', { content: textToDocument(text) })
      setSaveStatus('Saved')
    } catch (error) {
      if (error instanceof Error) {
        setSaveStatus(`Not saved: ${error.message}`)
      }
    }
  }

  function handleTextChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const newText = event.target.value

    setText(newText)
    setHasChanges(true)
    setSaveStatus('')

    // Send the new text to everyone else in the room.
    getSocket().emit('note:live', { groupId: groupId, noteId: noteId, content: textToDocument(newText) })
  }

  // Save what is left before the note leaves the screen.
  async function handleStop() {
    if (hasChanges) {
      await saveNote()
    }
    onStop()
  }

  return (
    <>
      <ScreenHeader
        tag="NOTE"
        title={title}
        presenterText={presenterText}
        canStop={canStop}
        onStop={handleStop}
      />

      {errorText && <p className="screen-message">{errorText}</p>}

      {!errorText && isPresenter && (
        <div className="notebook">
          <textarea
            className="notebook-page note-editor"
            value={text}
            onChange={handleTextChange}
            placeholder="Start typing. Everyone in the room sees it as you write…"
            aria-label="Note text"
          />
          <span className="save-status">{saveStatus}</span>
        </div>
      )}

      {!errorText && !isPresenter && (
        <div className="notebook">
          <div className="notebook-page note-text">
            {text || <span className="hint">Nothing written yet…</span>}
          </div>
        </div>
      )}
    </>
  )
}

export default NoteScreen
