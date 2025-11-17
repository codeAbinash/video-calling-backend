import authRouter from '@/routes/auth'
import callsRouter from '@/routes/calls'
import { signalingRouter } from '@/websocket/signaling'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { trimTrailingSlash } from 'hono/trailing-slash'

const app = new Hono()
  .use('*', cors())
  .use('*', trimTrailingSlash())
  .route('/auth', authRouter)
  .route('/calls', callsRouter)
  .route('/ws', signalingRouter)
  .notFound((c) => {
    return c.json({ error: 'Not Found' }, 404)
  })
  .onError((err, c) => {
    console.error('Unhandled Error:', err)
    return c.json(
      {
        error: 'Internal Server Error',
        message: err.message,
      },
      500,
    )
  })

export type AppType = typeof app
export default app
