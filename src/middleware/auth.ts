import { Context, Next } from 'hono'
import { verifyToken } from '@/utils/jwt'
import type { Env, Variables } from '@/types'

export const authMiddleware = async (
  c: Context<{ Bindings: Env; Variables: Variables }>,
  next: Next,
) => {
  const authHeader = c.req.header('Authorization')

  if (!authHeader?.startsWith('Bearer ')) {
    return c.json(
      { error: 'Unauthorized', message: 'Missing or invalid authorization header' },
      401,
    )
  }

  const token = authHeader.substring(7)

  try {
    const secret = c.env.JWT_SECRET || process.env.JWT_SECRET
    if (!secret) {
      throw new Error('JWT_SECRET not configured')
    }

    const payload = await verifyToken(token, secret)
    c.set('user', payload)
    await next()
  } catch (error) {
    return c.json({ error: 'Unauthorized', message: 'Invalid or expired token' }, 401)
  }
}
