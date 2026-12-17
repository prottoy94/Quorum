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

// One group chat message, from GET /groups/:id/messages or the "chat:new" message
export type ServerMessage = {
  id: string
  content: string
  createdAt: string
  user: { id: string; name: string } | null
}

// One note in the list from GET /groups/:id/notes
export type NoteSummary = {
  id: string
  title: string
  owner: { id: string; name: string }
  updatedAt: string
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
