import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "teams" ADD COLUMN "card_color" varchar;
  ALTER TABLE "teams" ADD COLUMN "card_accent" varchar;
  ALTER TABLE "teams" ADD COLUMN "card_logo_id" integer;
  ALTER TABLE "teams" ADD CONSTRAINT "teams_card_logo_id_media_id_fk" FOREIGN KEY ("card_logo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "teams_card_logo_idx" ON "teams" USING btree ("card_logo_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "teams" DROP CONSTRAINT "teams_card_logo_id_media_id_fk";
  
  DROP INDEX "teams_card_logo_idx";
  ALTER TABLE "teams" DROP COLUMN "card_color";
  ALTER TABLE "teams" DROP COLUMN "card_accent";
  ALTER TABLE "teams" DROP COLUMN "card_logo_id";`)
}
