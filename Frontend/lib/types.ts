// The shapes of the data the backend sends us.
// Keeping them in one file makes it easy to see what each page gets.

// One group in the list from GET /groups
export type GroupSummary = {
  id: string
  name: string
  description: string | null
  memberCount: number
  myRole: 'OWNER' | 'MEMBER'
  createdAt: string
}

// One member of a group
export type GroupMember = {
  userId: string
  name: string
  role: 'OWNER' | 'MEMBER'
  joinedAt: string
}

// One group with all its details, from GET /groups/:id
export type GroupDetails = {
  id: string
  name: string
  description: string | null
  inviteCode: string
  ownerId: string
  createdAt: string
  myRole: 'OWNER' | 'MEMBER'
  maxMembers: number
  members: GroupMember[]
}

// One member in the "room:presence" message: is this person in the Live Room right now?
export type RoomMember = {
  userId: string
  name: string
  online: boolean
}

// One saved message, from GET /groups/:id/messages or a live socket message.
//  - Group chat: always role 'USER'.
//  - Study agent tab: 'USER' = a question, 'AGENT' = an answer,
//    'SYSTEM' = "Nadia brought the Study Agent into the room".
// user is null for the agent's answers and the system lines.
export type ServerMessage = {
  id: string
  role: 'USER' | 'AGENT' | 'SYSTEM'
  content: string
  createdAt: string
  user: { id: string; name: string } | null
}

// Is the Study agent in the room, and is it answering a question right now?
export type AgentStatus = {
  enabled: boolean
  busy: boolean
}

// One note in the list from GET /groups/:id/notes
export type NoteSummary = {
  id: string
  title: string
  owner: { id: string; name: string }
  updatedAt: string
}

// One full note, from GET /notes/:id (the list above has no content, to stay small).
// The content is a "document" object; lib/notes.ts turns it into plain text and back.
export type Note = NoteSummary & {
  content: NoteDocument
}

// How the backend stores the text of a note:
// { type: 'doc', content: [ { type: 'paragraph', content: [ { type: 'text', text: 'Hello' } ] } ] }
export type NoteDocument = {
  type: string
  content?: NoteDocument[]
  text?: string
}

// What is on the main screen right now (null = nothing).
//  - type 'note':     itemId is a note id
//  - type 'material': itemId is a file id, and page is the PDF page everyone is on
//  - type 'screen':   someone shares their screen (video comes in Phase 6)
export type Stage = {
  type: 'note' | 'material' | 'screen'
  itemId: string
  page?: number
  sharedBy: { userId: string; name: string }
}

// One file in the list from GET /groups/:id/materials
export type Material = {
  id: string
  fileName: string
  mimeType: string
  size: number
  createdAt: string
  uploadedBy: { id: string; name: string }
}
