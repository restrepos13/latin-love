import { io, type Socket } from 'socket.io-client'
import { API_URL } from './api'

let socket: Socket | null = null
let socketToken: string | null = null

export function getSocket(accessToken: string | null): Socket | null {
  if (!accessToken) {
    if (socket) {
      socket.disconnect()
      socket = null
      socketToken = null
    }
    return null
  }

  if (socket && socketToken === accessToken) {
    return socket
  }

  if (socket) {
    socket.disconnect()
  }

  socket = io(API_URL, {
    auth: { token: accessToken },
    transports: ['websocket'],
  })
  socketToken = accessToken

  return socket
}

export function disconnectSocket(): void {
  socket?.disconnect()
  socket = null
  socketToken = null
}
