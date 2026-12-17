import type { NoteSummary } from '@/lib/types'
import { formatDate } from '@/lib/time'

type NotesListProps = {
  notes: NoteSummary[]
}

// The notes the members shared with the group.
// (Writing notes is added in Phase 4, from the Live Room.)
function NotesList({ notes }: NotesListProps) {
  return (
    <section className="list-section">
      <h2 className="section-title">
        Notes <span className="count">{notes.length}</span>
      </h2>

      {notes.length === 0 && (
        <p className="page-note box">No shared notes yet. Notes you write in the Live Room will show up here.</p>
      )}

      <div className="note-grid">
        {notes.map((note) => (
          <div key={note.id} className="note-card">
            <p className="note-title">{note.title || 'Untitled note'}</p>
            <p className="note-info">{note.owner.name} · {formatDate(note.updatedAt)}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

export default NotesList
