import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "game_participants" ADD COLUMN "phone_shared" boolean DEFAULT false;
  ALTER TABLE "game_waitlist" ADD COLUMN "phone_shared" boolean DEFAULT false;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "game_participants" DROP COLUMN "phone_shared";
  ALTER TABLE "game_waitlist" DROP COLUMN "phone_shared";`)
}
