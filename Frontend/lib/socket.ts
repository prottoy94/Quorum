import { io, type Socket } from 'socket.io-client'
import { API_URL } from './api'
import { getToken } from './auth'

// The live connection to the backend (Socket.IO).
// It is used for everything that happens live in the room: who is online, chat, the main screen
// and the Study agent. The browser tab keeps ONE connection and shares it.

let socket: Socket | null = null

// Returns the connection. It is created the first time this is called.
// The token goes with it, so the backend knows who is connecting.
export function getSocket() {
  if (!socket) {
    socket = io(API_URL, { auth: { token: getToken() } })
  }
  return socket
}

// Closes the connection (used when logging out).
export function closeSocket() {
  if (socket) {
    socket.disconnect()
    socket = null
  }
}
