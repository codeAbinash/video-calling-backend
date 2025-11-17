interface All {
  readonly ENV: 'development' | 'production'
  readonly DATABASE_URL: string
  readonly JWT_SECRET: string
}

declare module 'bun' {
  interface Env extends All {}
}

declare global {
  namespace NodeJS {
    interface ProcessEnv extends All {}
  }
}

export {}
