// Returns the current time as "14:06".
export function currentTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
}

// Turns a date from the backend (like "2026-12-16T14:01:00.000Z") into "14:01".
export function formatTime(dateText: string) {
  return new Date(dateText).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
}

// Turns a date from the backend into "16 Dec".
export function formatDate(dateText: string) {
  return new Date(dateText).toLocaleDateString([], { day: 'numeric', month: 'short' })
}
