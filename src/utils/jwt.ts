import { sign, verify } from 'hono/jwt'

export interface JWTPayload {
  userUid: string
  email: string
  exp: number
  iat: number
}

export const generateToken = async (
  payload: { userUid: string; email: string },
  secret: string,
) => {
  const now = Math.floor(Date.now() / 1000)
  return await sign(
    {
      ...payload,
      exp: now + 60 * 60 * 24, // 24 hours
      iat: now,
    },
    secret,
  )
}

export const verifyToken = async (token: string, secret: string): Promise<JWTPayload> => {
  const decoded = await verify(token, secret)
  return decoded as unknown as JWTPayload
}

export const generateRefreshToken = async (
  payload: { userUid: string; email: string },
  secret: string,
) => {
  const now = Math.floor(Date.now() / 1000)
  return await sign(
    {
      ...payload,
      exp: now + 60 * 60 * 24 * 7, // 7 days
      iat: now,
    },
    secret,
  )
}
