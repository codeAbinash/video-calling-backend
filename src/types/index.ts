import type { JWTPayload } from '@/utils/jwt'

export interface Env {
  KV: KVNamespace
  DATABASE_URL: string
  JWT_SECRET: string
}

export type Variables = {
  user: JWTPayload
}

export type { JWTPayload }

declare global {
  interface KVNamespace {
    get(key: string): Promise<string | null>
    put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>
    delete(key: string): Promise<void>
  }
}
