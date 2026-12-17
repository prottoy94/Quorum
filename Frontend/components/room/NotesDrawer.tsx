import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { apiRequest } from '@/lib/api'
import { formatDate } from '@/lib/time'
import type { NoteSummary } from '@/lib/types'
import Drawer from './Drawer'

type NotesDrawerProps = {
  groupId: string
  myUserId: string
  onShowNote: (noteId: string) => void
  onClose: () => void
}

type NoteErrors = {
  title?: string
}

// The Notes drawer: the notes shared with this group.
//  - "Create and show" makes a new note and puts it on the main screen, so you can start typing.
//  - "Show" puts one of YOUR notes on the main screen (you can only present your own notes).
function NotesDrawer({ groupId, myUserId, onShowNote, onClose }: NotesDrawerProps) {
  const [notes, setNotes] = useState<NoteSummary[]>([])
  const [statusText, setStatusText] = useState('Loading notes…')
  const [title, setTitle] = useState('')
  const [errors, setErrors] = useState<NoteErrors>({})
  const [isCreating, setIsCreating] = useState(false)

  // Runs when the drawer opens.
  useEffect(() => {
    loadNotes()
  }, [groupId])

  async function loadNotes() {
    try {
      const groupNotes: NoteSummary[] = await apiRequest(`/groups/${groupId}/notes`)
      setNotes(groupNotes)
      setStatusText('')
    } catch (error) {
      if (error instanceof Error) {
        setStatusText(error.message)
      }
    }
  }

  function handleTitleChange(event: ChangeEvent<HTMLInputElement>) {
    setTitle(event.target.value)
  }

  // Checks the form and returns the problems it found (an empty object = no problems).
  function validate() {
    const newErrors: NoteErrors = {}

    if (!title.trim()) {
      newErrors.title = 'Give the note a title.'
    } else if (title.trim().length > 120) {
      newErrors.title = 'The title can have at most 120 letters.'
    }

    return newErrors
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // stop the browser from reloading the page

    const newErrors = validate()
    setErrors(newErrors)
    if (Object.keys(newErrors).length > 0) {
      return
    }

    setIsCreating(true)
    try {
      // groupId = the note is shared with this group right away
      const note: NoteSummary = await apiRequest('/notes', 'POST', { title: title.trim(), groupId: groupId })
      setNotes([note, ...notes])
      setTitle('')
      onShowNote(note.id)
    } catch (error) {
      if (error instanceof Error) {
        setErrors({ title: error.message })
      }
    }
    setIsCreating(false)
  }

  return (
    <Drawer title="Notes" onClose={onClose}>
      <form className="drawer-form" onSubmit={handleSubmit}>
        <label htmlFor="note-title">New note</label>
        <input
          id="note-title"
          value={title}
          onChange={handleTitleChange}
          placeholder="e.g. Newton's laws summary"
        />
        {errors.title && <p className="drawer-error">{errors.title}</p>}
        <button type="submit" className="drawer-button" disabled={isCreating}>
          {isCreating ? 'Creating…' : 'Create and show'}
        </button>
      </form>

      <h3 className="drawer-title">Shared with the group</h3>

      {statusText && <p className="hint">{statusText}</p>}
      {!statusText && notes.length === 0 && <p className="hint">No notes yet. Create the first one above.</p>}

      {notes.map((note) => (
        <div key={note.id} className="drawer-row">
          <div className="drawer-row-text">
            <p className="drawer-row-name">{note.title}</p>
            <p className="hint">
              {note.owner.id === myUserId ? 'You' : note.owner.name} · {formatDate(note.updatedAt)}
            </p>
          </div>

          {note.owner.id === myUserId && (
            <button className="soft-button" onClick={() => onShowNote(note.id)}>Show</button>
          )}
        </div>
      ))}
    </Drawer>
  )
}

export default NotesDrawer
