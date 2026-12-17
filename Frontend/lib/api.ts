import { getToken } from './auth'

// The address of the NestJS backend.
export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

// Sends a request to the backend and returns its answer.
// If you are logged in, the token is added, so the backend knows who you are.
//
// Example:  const groups = await apiRequest('/groups')
//           await apiRequest('/auth/login', 'POST', { email, password })
export async function apiRequest(path: string, method = 'GET', body?: unknown) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }

  const token = getToken()
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  let response: Response
  try {
    response = await fetch(API_URL + path, {
      method: method,
      headers: headers,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new Error('Could not reach the server. Make sure the backend is running.')
  }

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    throw new Error(readErrorMessage(data))
  }

  return data
}

// Uploads one file to the backend (as a form, the way a browser sends files).
//
// Example:  const material = await uploadFile(`/groups/${groupId}/materials`, file)
export async function uploadFile(path: string, file: File) {
  const form = new FormData()
  form.append('file', file) // the backend reads the field named "file"

  let response: Response
  try {
    response = await fetch(API_URL + path, {
      method: 'POST',
      headers: { Authorization: `Bearer ${getToken()}` },
      body: form,
    })
  } catch {
    throw new Error('Could not reach the server. Make sure the backend is running.')
  }

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    throw new Error(readErrorMessage(data))
  }

  return data
}

// Downloads a file from the backend and returns it as a Blob (the raw file).
// We can't just put the link in <img src>, because the backend needs our login token.
//
// Example:  const blob = await downloadFile(`/materials/${materialId}/file`)
export async function downloadFile(path: string) {
  let response: Response
  try {
    response = await fetch(API_URL + path, {
      headers: { Authorization: `Bearer ${getToken()}` },
    })
  } catch {
    throw new Error('Could not reach the server. Make sure the backend is running.')
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new Error(readErrorMessage(data))
  }

  const blob = await response.blob()
  return blob
}

// The backend sends errors like { message: "Invalid email or password" }
// or, for form checks, { message: ["email must be an email", ...] }.
function readErrorMessage(data: { message?: string | string[] } | null) {
  if (!data || !data.message) {
    return 'Something went wrong. Please try again.'
  }

  if (Array.isArray(data.message)) {
    return data.message.join('. ')
  }

  return data.message
}
