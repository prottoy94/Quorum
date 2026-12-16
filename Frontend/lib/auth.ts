// Remembers who is logged in.
// After logging in, the backend gives us a token and the user. We keep both in the browser's
// localStorage, so the user stays logged in after a page refresh.
//
// localStorage only exists in the browser, so only call these functions inside
// event handlers (like onSubmit) or inside useEffect.

export type User = {
  id: string
  name: string
  email: string
}

const TOKEN_KEY = 'quorum-token'
const USER_KEY = 'quorum-user'

export function saveLogin(token: string, user: User) {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

// Returns the logged-in user, or null if nobody is logged in.
export function getUser(): User | null {
  const savedUser = localStorage.getItem(USER_KEY)
  if (!savedUser) {
    return null
  }
  return JSON.parse(savedUser)
}

export function logout() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}
