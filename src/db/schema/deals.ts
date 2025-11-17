import { pgTable, uuid, varchar, timestamp } from 'drizzle-orm/pg-core'
import { users } from './users'

export const deals = pgTable('deals', {
  dealUid: uuid('deal_uid').primaryKey().defaultRandom(),
  userAUid: uuid('user_a_uid')
    .references(() => users.userUid)
    .notNull(),
  userBUid: uuid('user_b_uid')
    .references(() => users.userUid)
    .notNull(),
  status: varchar('status', { length: 50 }).default('active').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export type Deal = typeof deals.$inferSelect
export type NewDeal = typeof deals.$inferInsert
