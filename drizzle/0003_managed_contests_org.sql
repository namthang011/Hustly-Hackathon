CREATE TABLE IF NOT EXISTS "managed_contests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"tagline" text NOT NULL,
	"description" text NOT NULL,
	"deadline" text NOT NULL,
	"team_size" text NOT NULL,
	"restrictions" jsonb NOT NULL,
	"status" text DEFAULT 'Đang mở' NOT NULL,
	"created_by" uuid NOT NULL,
	"launch_trace" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "organizer_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"department" text DEFAULT 'Ban tổ chức' NOT NULL,
	"role_label" text DEFAULT 'BTC Member' NOT NULL,
	"contest_slug" text,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"added_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "managed_contests_slug_unique" ON "managed_contests" USING btree ("slug");
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "managed_contests" ADD CONSTRAINT "managed_contests_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "organizer_members" ADD CONSTRAINT "organizer_members_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "organizer_members_contest_idx" ON "organizer_members" ("contest_slug", "created_at");
