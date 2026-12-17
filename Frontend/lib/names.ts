// Makes the initials for a name: "Nadia Islam" -> "NI", "Sara" -> "S".
export function makeInitials(name: string) {
  const words = name.trim().split(' ')
  const initials = words.map((word) => word[0]).join('')
  return initials.slice(0, 2).toUpperCase()
}
