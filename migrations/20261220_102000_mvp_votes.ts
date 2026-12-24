import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "mvp_votes" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"game_id" integer,
  	"voter_id" integer,
  	"candidate_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "mvp_votes_id" integer;
  ALTER TABLE "mvp_votes" ADD CONSTRAINT "mvp_votes_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "mvp_votes" ADD CONSTRAINT "mvp_votes_voter_id_users_id_fk" FOREIGN KEY ("voter_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "mvp_votes" ADD CONSTRAINT "mvp_votes_candidate_id_users_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "mvp_votes_game_idx" ON "mvp_votes" USING btree ("game_id");
  CREATE INDEX "mvp_votes_voter_idx" ON "mvp_votes" USING btree ("voter_id");
  CREATE INDEX "mvp_votes_candidate_idx" ON "mvp_votes" USING btree ("candidate_id");
  CREATE INDEX "mvp_votes_updated_at_idx" ON "mvp_votes" USING btree ("updated_at");
  CREATE INDEX "mvp_votes_created_at_idx" ON "mvp_votes" USING btree ("created_at");
  CREATE UNIQUE INDEX "game_voter_idx" ON "mvp_votes" USING btree ("game_id","voter_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_mvp_votes_fk" FOREIGN KEY ("mvp_votes_id") REFERENCES "public"."mvp_votes"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_mvp_votes_id_idx" ON "payload_locked_documents_rels" USING btree ("mvp_votes_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "mvp_votes" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "mvp_votes" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_mvp_votes_fk";
  
  DROP INDEX "payload_locked_documents_rels_mvp_votes_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "mvp_votes_id";`)
}
