export const ENV = {
  DATABASE_URL: process.env.DATABASE_URL,
  JWT_SECRET: process.env.JWT_SECRET,
}

export const getEnv = (c: any, key: string): string => {
  return c.env?.[key] || process.env[key] || ''
}

export const requireEnv = (c: any, key: string): string => {
  const value = getEnv(c, key)
  if (!value) {
    throw new Error(`Environment variable ${key} is required but not set`)
  }
  return value
}
