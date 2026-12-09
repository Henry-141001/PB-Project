ALTER TABLE "matches" ADD COLUMN "court" integer;--> statement-breakpoint
ALTER TABLE "tournaments" ADD COLUMN "courts" integer DEFAULT 1 NOT NULL;