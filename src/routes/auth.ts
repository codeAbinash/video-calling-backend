import { db } from '@/db/db'
import { users } from '@/db/schema'
import type { Env, Variables } from '@/types'
import { requireEnv } from '@/utils/env'
import { generateRefreshToken, generateToken } from '@/utils/jwt'
import { zValidator } from '@hono/zod-validator'
import { compare, hash } from 'bcryptjs'
import { eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1),
})

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
})

const authRouter = new Hono<{ Bindings: Env; Variables: Variables }>()

authRouter.post('/register', zValidator('json', registerSchema), async (c) => {
  const { email, password, name } = c.req.valid('json')

  try {
    const existingUser = await db.select().from(users).where(eq(users.email, email)).limit(1)

    if (existingUser.length > 0) {
      return c.json({ error: 'User already exists' }, 400)
    }

    const passwordHash = await hash(password, 10)

    const newUser = await db
      .insert(users)
      .values({
        email,
        passwordHash,
        name,
      })
      .returning()

    const secret = requireEnv(c, 'JWT_SECRET')
    const token = await generateToken(
      { userUid: newUser[0].userUid, email: newUser[0].email },
      secret,
    )
    const refreshToken = await generateRefreshToken(
      { userUid: newUser[0].userUid, email: newUser[0].email },
      secret,
    )

    if (c.env.KV) {
      await c.env.KV.put(
        `refresh:${refreshToken}`,
        JSON.stringify({ userUid: newUser[0].userUid, email: newUser[0].email }),
        {
          expirationTtl: 60 * 60 * 24 * 7, // 7 days
        },
      )
    }

    return c.json({
      success: true,
      user: {
        userUid: newUser[0].userUid,
        email: newUser[0].email,
        name: newUser[0].name,
      },
      token,
      refreshToken,
    })
  } catch (error) {
    console.error('Registration error:', error)
    return c.json({ error: 'Registration failed' }, 500)
  }
})

authRouter.post('/login', zValidator('json', loginSchema), async (c) => {
  const { email, password } = c.req.valid('json')

  try {
    const user = await db.select().from(users).where(eq(users.email, email)).limit(1)

    if (user.length === 0) {
      return c.json({ error: 'Invalid credentials' }, 401)
    }

    const isValid = await compare(password, user[0].passwordHash)

    if (!isValid) {
      return c.json({ error: 'Invalid credentials' }, 401)
    }

    const secret = requireEnv(c, 'JWT_SECRET')
    const token = await generateToken({ userUid: user[0].userUid, email: user[0].email }, secret)
    const refreshToken = await generateRefreshToken(
      { userUid: user[0].userUid, email: user[0].email },
      secret,
    )

    if (c.env.KV) {
      await c.env.KV.put(
        `refresh:${refreshToken}`,
        JSON.stringify({ userUid: user[0].userUid, email: user[0].email }),
        {
          expirationTtl: 60 * 60 * 24 * 7, // 7 days
        },
      )
    }

    return c.json({
      success: true,
      user: {
        userUid: user[0].userUid,
        email: user[0].email,
        name: user[0].name,
      },
      token,
      refreshToken,
    })
  } catch (error) {
    console.error('Login error:', error)
    return c.json({ error: 'Login failed' }, 500)
  }
})

authRouter.post('/refresh', async (c) => {
  const { refreshToken } = await c.req.json()

  if (!refreshToken) {
    return c.json({ error: 'Refresh token required' }, 400)
  }

  try {
    const secret = requireEnv(c, 'JWT_SECRET')

    if (c.env.KV) {
      const stored = await c.env.KV.get(`refresh:${refreshToken}`)
      if (!stored) {
        return c.json({ error: 'Invalid refresh token' }, 401)
      }

      const userData = JSON.parse(stored)
      const newToken = await generateToken(userData, secret)

      return c.json({ success: true, token: newToken })
    } else {
      return c.json({ error: 'KV not available' }, 500)
    }
  } catch (error) {
    console.error('Refresh token error:', error)
    return c.json({ error: 'Token refresh failed' }, 500)
  }
})

export default authRouter
