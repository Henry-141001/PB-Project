ALTER TABLE "tournaments" ADD COLUMN "team_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- CR-03 backfill (added by hand): give every existing tournament its real team count
UPDATE "tournaments" t SET "team_count" = (SELECT count(*) FROM "teams" WHERE "teams"."tournament_id" = t."id");
