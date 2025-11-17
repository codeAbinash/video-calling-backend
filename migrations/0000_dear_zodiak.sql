CREATE TABLE "call_sessions" (
	"session_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"deal_uid" uuid NOT NULL,
	"initiator_uid" uuid NOT NULL,
	"receiver_uid" uuid NOT NULL,
	"status" varchar(50) DEFAULT 'initiated' NOT NULL,
	"started_at" timestamp,
	"ended_at" timestamp,
	"duration" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "deals" (
	"deal_uid" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_a_uid" uuid NOT NULL,
	"user_b_uid" uuid NOT NULL,
	"status" varchar(50) DEFAULT 'active' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"user_uid" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" varchar(255) NOT NULL,
	"name" varchar(255) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "call_sessions" ADD CONSTRAINT "call_sessions_deal_uid_deals_deal_uid_fk" FOREIGN KEY ("deal_uid") REFERENCES "public"."deals"("deal_uid") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_sessions" ADD CONSTRAINT "call_sessions_initiator_uid_users_user_uid_fk" FOREIGN KEY ("initiator_uid") REFERENCES "public"."users"("user_uid") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_sessions" ADD CONSTRAINT "call_sessions_receiver_uid_users_user_uid_fk" FOREIGN KEY ("receiver_uid") REFERENCES "public"."users"("user_uid") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deals" ADD CONSTRAINT "deals_user_a_uid_users_user_uid_fk" FOREIGN KEY ("user_a_uid") REFERENCES "public"."users"("user_uid") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deals" ADD CONSTRAINT "deals_user_b_uid_users_user_uid_fk" FOREIGN KEY ("user_b_uid") REFERENCES "public"."users"("user_uid") ON DELETE no action ON UPDATE no action;