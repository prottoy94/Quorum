// Example data for the Live Room.
// Later this will come from the backend (the group, its members and who is online).

export type Member = {
  name: string
  initials: string
  isSpeaking: boolean
  isCameraOn: boolean
  isMuted: boolean
}

export const group = {
  name: 'Thermodynamics Crew',
  sessionTime: '42:18',
  membersHere: 5,
  maxMembers: 5,
}

// The person using this screen.
export const currentUser = 'Tanvir'

// The other 4 members. Two tiles on the left, two on the right.
export const leftMembers: Member[] = [
  { name: 'Rahim Ahmed', initials: 'RA', isSpeaking: true, isCameraOn: true, isMuted: false },
  { name: 'Nadia Islam', initials: 'NI', isSpeaking: false, isCameraOn: false, isMuted: false },
]

export const rightMembers: Member[] = [
  { name: 'Arif Hasan', initials: 'AH', isSpeaking: false, isCameraOn: false, isMuted: false },
  { name: 'Sara Khan', initials: 'SK', isSpeaking: false, isCameraOn: false, isMuted: true },
]
