import type { NoteDocument } from './types'

// The backend saves a note as a "document" object, not as plain text.
// Every line of the note is one paragraph:
//
//   "Newton's laws\nF = m × a"
//      <->
//   { type: 'doc', content: [
//       { type: 'paragraph', content: [{ type: 'text', text: "Newton's laws" }] },
//       { type: 'paragraph', content: [{ type: 'text', text: 'F = m × a' }] },
//   ] }

// Plain text -> document (before we send a note to the backend).
export function textToDocument(text: string): NoteDocument {
  const lines = text.split('\n')

  const paragraphs = lines.map((line) => {
    if (line === '') {
      return { type: 'paragraph' } // an empty line has no text inside
    }
    return { type: 'paragraph', content: [{ type: 'text', text: line }] }
  })

  return { type: 'doc', content: paragraphs }
}

// Document -> plain text (after we get a note from the backend).
export function documentToText(document: NoteDocument): string {
  const paragraphs = document.content || []

  const lines = paragraphs.map((paragraph) => {
    const pieces = paragraph.content || []
    return pieces.map((piece) => piece.text || '').join('')
  })

  return lines.join('\n')
}
