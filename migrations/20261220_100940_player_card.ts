import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_users_card_position" AS ENUM('gk', 'def', 'mid', 'fwd');
  CREATE TYPE "public"."enum_card_reports_reason" AS ENUM('name', 'photo', 'other');
  CREATE TYPE "public"."enum_card_reports_status" AS ENUM('pending', 'handled');
  CREATE TABLE "card_reports" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"reported_user_id" integer,
  	"reporter_id" integer,
  	"reason" "enum_card_reports_reason" NOT NULL,
  	"status" "enum_card_reports_status" DEFAULT 'pending' NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "users" ADD COLUMN "card_enabled" boolean DEFAULT false;
  ALTER TABLE "users" ADD COLUMN "card_position" "enum_users_card_position";
  ALTER TABLE "users" ADD COLUMN "card_number" numeric;
  ALTER TABLE "users" ADD COLUMN "card_arena_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "card_reports_id" integer;
  ALTER TABLE "card_reports" ADD CONSTRAINT "card_reports_reported_user_id_users_id_fk" FOREIGN KEY ("reported_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "card_reports" ADD CONSTRAINT "card_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "card_reports_reported_user_idx" ON "card_reports" USING btree ("reported_user_id");
  CREATE INDEX "card_reports_reporter_idx" ON "card_reports" USING btree ("reporter_id");
  CREATE INDEX "card_reports_updated_at_idx" ON "card_reports" USING btree ("updated_at");
  CREATE INDEX "card_reports_created_at_idx" ON "card_reports" USING btree ("created_at");
  CREATE UNIQUE INDEX "reportedUser_reporter_idx" ON "card_reports" USING btree ("reported_user_id","reporter_id");
  ALTER TABLE "users" ADD CONSTRAINT "users_card_arena_id_arenas_id_fk" FOREIGN KEY ("card_arena_id") REFERENCES "public"."arenas"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_card_reports_fk" FOREIGN KEY ("card_reports_id") REFERENCES "public"."card_reports"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "users_card_arena_idx" ON "users" USING btree ("card_arena_id");
  CREATE INDEX "payload_locked_documents_rels_card_reports_id_idx" ON "payload_locked_documents_rels" USING btree ("card_reports_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "card_reports" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "card_reports" CASCADE;
  ALTER TABLE "users" DROP CONSTRAINT "users_card_arena_id_arenas_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_card_reports_fk";
  
  DROP INDEX "users_card_arena_idx";
  DROP INDEX "payload_locked_documents_rels_card_reports_id_idx";
  ALTER TABLE "users" DROP COLUMN "card_enabled";
  ALTER TABLE "users" DROP COLUMN "card_position";
  ALTER TABLE "users" DROP COLUMN "card_number";
  ALTER TABLE "users" DROP COLUMN "card_arena_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "card_reports_id";
  DROP TYPE "public"."enum_users_card_position";
  DROP TYPE "public"."enum_card_reports_reason";
  DROP TYPE "public"."enum_card_reports_status";`)
}
