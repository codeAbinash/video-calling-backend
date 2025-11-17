import { db } from '@/db/db'
import { callSessions, deals } from '@/db/schema'
import { authMiddleware } from '@/middleware/auth'
import type { Env, Variables } from '@/types'
import { notifyIncomingCall } from '@/websocket/signaling'
import { zValidator } from '@hono/zod-validator'
import { and, eq, or } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'

const createDealSchema = z.object({
  userBUid: z.string().uuid(),
})

const initiateCallSchema = z.object({
  dealUid: z.string().uuid(),
  receiverUid: z.string().uuid(),
})

const endCallSchema = z.object({
  sessionId: z.string().uuid(),
})

const callsRouter = new Hono<{ Bindings: Env; Variables: Variables }>()

callsRouter.use('*', authMiddleware)

callsRouter.post('/deals', zValidator('json', createDealSchema), async (c) => {
  const user = c.get('user')
  const { userBUid } = c.req.valid('json')

  try {
    if (user.userUid === userBUid) {
      return c.json({ error: 'Cannot create deal with yourself' }, 400)
    }

    const existingDeal = await db
      .select()
      .from(deals)
      .where(
        or(
          and(eq(deals.userAUid, user.userUid), eq(deals.userBUid, userBUid)),
          and(eq(deals.userAUid, userBUid), eq(deals.userBUid, user.userUid)),
        ),
      )
      .limit(1)

    if (existingDeal.length > 0) {
      return c.json({
        success: true,
        deal: existingDeal[0],
        message: 'Deal already exists',
      })
    }

    const newDeal = await db
      .insert(deals)
      .values({
        userAUid: user.userUid,
        userBUid,
        status: 'active',
      })
      .returning()

    return c.json({
      success: true,
      deal: newDeal[0],
      message: 'Deal created successfully',
    })
  } catch (error) {
    console.error('Create deal error:', error)
    return c.json({ error: 'Failed to create deal' }, 500)
  }
})

callsRouter.get('/deals', async (c) => {
  const user = c.get('user')

  try {
    const userDeals = await db
      .select()
      .from(deals)
      .where(or(eq(deals.userAUid, user.userUid), eq(deals.userBUid, user.userUid)))

    return c.json({ success: true, deals: userDeals })
  } catch (error) {
    console.error('Get deals error:', error)
    return c.json({ error: 'Failed to fetch deals' }, 500)
  }
})

callsRouter.post('/initiate', zValidator('json', initiateCallSchema), async (c) => {
  const user = c.get('user')
  const { dealUid, receiverUid } = c.req.valid('json')

  try {
    const deal = await db
      .select()
      .from(deals)
      .where(
        and(
          eq(deals.dealUid, dealUid),
          eq(deals.status, 'active'),
          or(eq(deals.userAUid, user.userUid), eq(deals.userBUid, user.userUid)),
        ),
      )
      .limit(1)

    if (deal.length === 0) {
      return c.json({ error: 'Deal not found or unauthorized' }, 403)
    }

    const isValidReceiver =
      (deal[0].userAUid === user.userUid && deal[0].userBUid === receiverUid) ||
      (deal[0].userBUid === user.userUid && deal[0].userAUid === receiverUid)

    if (!isValidReceiver) {
      return c.json({ error: 'Invalid receiver for this deal' }, 400)
    }

    const existingCall = await db
      .select()
      .from(callSessions)
      .where(
        and(
          eq(callSessions.dealUid, dealUid),
          or(eq(callSessions.status, 'initiated'), eq(callSessions.status, 'connected')),
        ),
      )
      .limit(1)

    if (existingCall.length > 0) {
      const callAge = Date.now() - new Date(existingCall[0].createdAt).getTime()
      if (existingCall[0].status === 'initiated' && callAge > 5 * 60 * 1000) {
        await db
          .update(callSessions)
          .set({
            status: 'ended',
            endedAt: new Date(),
          })
          .where(eq(callSessions.sessionId, existingCall[0].sessionId))
      } else {
        return c.json({
          success: true,
          session: existingCall[0],
          message: 'Returning existing call session',
        })
      }
    }

    const session = await db
      .insert(callSessions)
      .values({
        dealUid,
        initiatorUid: user.userUid,
        receiverUid,
        status: 'initiated',
      })
      .returning()

    notifyIncomingCall(receiverUid, {
      sessionId: session[0].sessionId,
      dealUid: session[0].dealUid,
      initiatorUid: session[0].initiatorUid,
      createdAt: session[0].createdAt,
    })

    return c.json({
      success: true,
      session: session[0],
      message: 'Call initiated successfully',
    })
  } catch (error) {
    console.error('Initiate call error:', error)
    return c.json({ error: 'Failed to initiate call' }, 500)
  }
})

callsRouter.get('/session/deal/:dealUid', async (c) => {
  const user = c.get('user')
  const { dealUid } = c.req.param()

  try {
    const session = await db
      .select()
      .from(callSessions)
      .where(
        and(
          eq(callSessions.dealUid, dealUid),
          or(
            eq(callSessions.initiatorUid, user.userUid),
            eq(callSessions.receiverUid, user.userUid),
          ),
          or(eq(callSessions.status, 'initiated'), eq(callSessions.status, 'connected')),
        ),
      )
      .limit(1)

    if (session.length === 0) {
      return c.json({ error: 'No active session found for this deal' }, 404)
    }

    return c.json({ success: true, session: session[0] })
  } catch (error) {
    console.error('Get session by deal error:', error)
    return c.json({ error: 'Failed to fetch session' }, 500)
  }
})

callsRouter.get('/session/:sessionId', async (c) => {
  const user = c.get('user')
  const { sessionId } = c.req.param()

  try {
    const session = await db
      .select()
      .from(callSessions)
      .where(
        and(
          eq(callSessions.sessionId, sessionId),
          or(
            eq(callSessions.initiatorUid, user.userUid),
            eq(callSessions.receiverUid, user.userUid),
          ),
        ),
      )
      .limit(1)

    if (session.length === 0) {
      return c.json({ error: 'Session not found or unauthorized' }, 404)
    }

    return c.json({ success: true, session: session[0] })
  } catch (error) {
    console.error('Get session error:', error)
    return c.json({ error: 'Failed to fetch session' }, 500)
  }
})

callsRouter.post('/connect/:sessionId', async (c) => {
  const user = c.get('user')
  const { sessionId } = c.req.param()

  try {
    const session = await db
      .select()
      .from(callSessions)
      .where(
        and(
          eq(callSessions.sessionId, sessionId),
          or(
            eq(callSessions.initiatorUid, user.userUid),
            eq(callSessions.receiverUid, user.userUid),
          ),
        ),
      )
      .limit(1)

    if (session.length === 0) {
      return c.json({ error: 'Session not found or unauthorized' }, 404)
    }

    const updatedSession = await db
      .update(callSessions)
      .set({
        status: 'connected',
        startedAt: new Date(),
      })
      .where(eq(callSessions.sessionId, sessionId))
      .returning()

    return c.json({
      success: true,
      session: updatedSession[0],
      message: 'Call connected',
    })
  } catch (error) {
    console.error('Connect call error:', error)
    return c.json({ error: 'Failed to connect call' }, 500)
  }
})

callsRouter.post('/end', zValidator('json', endCallSchema), async (c) => {
  const user = c.get('user')
  const { sessionId } = c.req.valid('json')

  try {
    const session = await db
      .select()
      .from(callSessions)
      .where(
        and(
          eq(callSessions.sessionId, sessionId),
          or(
            eq(callSessions.initiatorUid, user.userUid),
            eq(callSessions.receiverUid, user.userUid),
          ),
        ),
      )
      .limit(1)

    if (session.length === 0) {
      return c.json({ error: 'Session not found or unauthorized' }, 404)
    }

    if (session[0].status === 'ended') {
      return c.json({
        success: true,
        session: session[0],
        message: 'Call already ended',
      })
    }

    const endedAt = new Date()
    const startedAt = session[0].startedAt
    let duration = null

    if (startedAt) {
      duration = Math.floor((endedAt.getTime() - startedAt.getTime()) / 1000)
    }

    const updatedSession = await db
      .update(callSessions)
      .set({
        status: 'ended',
        endedAt,
        duration,
      })
      .where(eq(callSessions.sessionId, sessionId))
      .returning()

    console.log(`Call session ${sessionId} ended. Duration: ${duration}s`)

    return c.json({
      success: true,
      session: updatedSession[0],
      message: 'Call ended successfully',
    })
  } catch (error) {
    console.error('End call error:', error)
    return c.json({ error: 'Failed to end call' }, 500)
  }
})

callsRouter.get('/history', async (c) => {
  const user = c.get('user')

  try {
    const history = await db
      .select()
      .from(callSessions)
      .where(
        or(eq(callSessions.initiatorUid, user.userUid), eq(callSessions.receiverUid, user.userUid)),
      )
      .orderBy(callSessions.createdAt)

    return c.json({ success: true, history })
  } catch (error) {
    console.error('Get history error:', error)
    return c.json({ error: 'Failed to fetch call history' }, 500)
  }
})

export default callsRouter
