// Example members for the Live Room tiles.
// In Phase 3 the tiles will show the real members from the backend instead.

export type Member = {
  name: string
  initials: string
  isSpeaking: boolean
  isCameraOn: boolean
  isMuted: boolean
}

// The other 4 members. Two tiles on the left, two on the right.
export const leftMembers: Member[] = [
  { name: 'Rahim Ahmed', initials: 'RA', isSpeaking: true, isCameraOn: true, isMuted: false },
  { name: 'Nadia Islam', initials: 'NI', isSpeaking: false, isCameraOn: false, isMuted: false },
]

export const rightMembers: Member[] = [
  { name: 'Arif Hasan', initials: 'AH', isSpeaking: false, isCameraOn: false, isMuted: false },
  { name: 'Sara Khan', initials: 'SK', isSpeaking: false, isCameraOn: false, isMuted: true },
]
