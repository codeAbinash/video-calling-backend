import type { Env, Variables } from '@/types'
import { requireEnv } from '@/utils/env'
import { verifyToken } from '@/utils/jwt'
import { Hono } from 'hono'
import { upgradeWebSocket } from 'hono/cloudflare-workers'
import type { WSContext } from 'hono/ws'

export interface WebSocketMessage {
  type:
    | 'offer'
    | 'answer'
    | 'ice-candidate'
    | 'join'
    | 'leave'
    | 'call-ended'
    | 'ping'
    | 'pong'
    | 'call-initiated'
    | 'incoming-call'
  dealUid?: string
  payload?: any
  from?: string
  sessionId?: string
}

const rooms = new Map<string, Set<WSContext>>()
const userConnections = new Map<string, { ws: WSContext; dealUid: string }>()
const pendingOffers = new Map<string, any>()

export const signalingRouter = new Hono<{ Bindings: Env; Variables: Variables }>()

signalingRouter.get(
  '/signaling',
  upgradeWebSocket((c) => {
    let dealUid: string | null = null
    let userUid: string | null = null
    let currentWs: WSContext | null = null
    let heartbeatInterval: NodeJS.Timeout | null = null

    return {
      async onOpen(evt: Event, ws: WSContext) {
        const url = new URL(c.req.url)
        const token = url.searchParams.get('token')
        const reqDealUid = url.searchParams.get('dealUid')

        if (!token || !reqDealUid) {
          ws.close(1008, 'Missing token or dealUid')
          return
        }

        try {
          const secret = requireEnv(c, 'JWT_SECRET')
          const payload = await verifyToken(token, secret)
          userUid = payload.userUid
          dealUid = reqDealUid
          currentWs = ws

          userConnections.set(userUid, { ws, dealUid })

          if (!rooms.has(dealUid)) {
            rooms.set(dealUid, new Set())
          }
          const room = rooms.get(dealUid)!
          const isFirstUser = room.size === 0
          room.add(ws)

          ws.send(
            JSON.stringify({
              type: 'joined',
              dealUid,
              message: 'Successfully joined room',
            }),
          )

          if (!isFirstUser && pendingOffers.has(dealUid)) {
            const offer = pendingOffers.get(dealUid)
            ws.send(JSON.stringify(offer))
          }
          broadcastToRoom(dealUid, ws, {
            type: 'user-joined',
            from: userUid,
          })

          heartbeatInterval = setInterval(() => {
            if (ws.readyState === 1) {
              ws.send(JSON.stringify({ type: 'ping' }))
            }
          }, 30000)
        } catch (error) {
          ws.close(1008, 'Invalid token')
        }
      },

      onMessage(evt, ws) {
        if (!dealUid || !userUid) {
          return
        }

        try {
          const message: WebSocketMessage = JSON.parse(evt.data as string)

          if (message.type === 'pong') {
            return
          }

          if (!message.dealUid || message.dealUid !== dealUid) {
            return
          }

          switch (message.type) {
            case 'offer':
              const offerMessage = {
                type: message.type,
                from: userUid,
                payload: message.payload,
              }
              pendingOffers.set(dealUid, offerMessage)
              broadcastToRoom(dealUid, ws, offerMessage)
              break

            case 'answer':
              pendingOffers.delete(dealUid)
              broadcastToRoom(dealUid, ws, {
                type: message.type,
                from: userUid,
                payload: message.payload,
              })
              break

            case 'ice-candidate':
            case 'call-ended':
              broadcastToRoom(dealUid, ws, {
                type: message.type,
                from: userUid,
                payload: message.payload,
              })
              break

            default:
              break
          }
        } catch (error) {
          ws.send(JSON.stringify({ error: 'Invalid message format' }))
        }
      },

      onClose(evt, ws) {
        if (heartbeatInterval) {
          clearInterval(heartbeatInterval)
        }

        if (dealUid && currentWs) {
          rooms.get(dealUid)?.delete(currentWs)
          if (rooms.get(dealUid)?.size === 0) {
            rooms.delete(dealUid)
            pendingOffers.delete(dealUid)
          }

          if (userUid) {
            userConnections.delete(userUid)
          }
          broadcastToRoom(dealUid, ws, {
            type: 'user-left',
            from: userUid || 'unknown',
          })
        }
      },

      onError(evt, ws) {},
    }
  }),
)

function broadcastToRoom(roomId: string, sender: WSContext, message: any): boolean {
  const room = rooms.get(roomId)
  if (!room) {
    return false
  }

  const messageStr = JSON.stringify(message)
  let sentCount = 0

  room.forEach((ws) => {
    if (ws !== sender && ws.readyState === 1) {
      ws.send(messageStr)
      sentCount++
    }
  })

  return sentCount > 0
}

export function cleanupStaleConnections() {
  rooms.forEach((connections, roomId) => {
    connections.forEach((ws) => {
      if (ws.readyState !== 1) {
        connections.delete(ws)
      }
    })
    if (connections.size === 0) {
      rooms.delete(roomId)
    }
  })
}
export function notifyIncomingCall(receiverUid: string, sessionData: any) {
  const connection = userConnections.get(receiverUid)
  if (connection && connection.ws.readyState === 1) {
    connection.ws.send(
      JSON.stringify({
        type: 'incoming-call',
        payload: sessionData,
      }),
    )
  }
}
