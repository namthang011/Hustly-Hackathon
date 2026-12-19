CREATE TABLE IF NOT EXISTS "ai_knowledge_cache" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contest_slug" text,
	"question_pattern" text NOT NULL,
	"normalized_question" text NOT NULL,
	"keywords" jsonb NOT NULL,
	"answer" text NOT NULL,
	"source_case_id" uuid,
	"approved_by_id" uuid NOT NULL,
	"approved_by_name" text NOT NULL,
	"hit_count" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "discord_channels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"category" text DEFAULT 'Thông báo' NOT NULL,
	"description" text NOT NULL,
	"invite_url" text NOT NULL,
	"webhook_url" text,
	"auto_announce" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"last_status" text,
	"last_sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "ai_knowledge_cache" ADD CONSTRAINT "ai_knowledge_cache_source_case_id_cases_id_fk" FOREIGN KEY ("source_case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "ai_knowledge_cache" ADD CONSTRAINT "ai_knowledge_cache_approved_by_id_users_id_fk" FOREIGN KEY ("approved_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_knowledge_cache_active_idx" ON "ai_knowledge_cache" ("active", "updated_at");
