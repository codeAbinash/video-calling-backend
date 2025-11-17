import { pgTable, uuid, varchar, timestamp, integer } from 'drizzle-orm/pg-core'
import { deals } from './deals'
import { users } from './users'

export const callSessions = pgTable('call_sessions', {
  sessionId: uuid('session_id').primaryKey().defaultRandom(),
  dealUid: uuid('deal_uid')
    .references(() => deals.dealUid)
    .notNull(),
  initiatorUid: uuid('initiator_uid')
    .references(() => users.userUid)
    .notNull(),
  receiverUid: uuid('receiver_uid')
    .references(() => users.userUid)
    .notNull(),
  status: varchar('status', { length: 50 }).default('initiated').notNull(),
  startedAt: timestamp('started_at'),
  endedAt: timestamp('ended_at'),
  duration: integer('duration'), // in seconds
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export type CallSession = typeof callSessions.$inferSelect
export type NewCallSession = typeof callSessions.$inferInsert
