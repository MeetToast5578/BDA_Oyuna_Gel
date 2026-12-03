import { NextResponse } from 'next/server'

import { getPayloadClient } from '@/lib/game-queries'
import { sendAttendanceReminders, sendReminders } from '@/lib/reminders'

/** Plenty of time to message every game in the window; the platform's default is shorter. */
export const maxDuration = 60

/**
 * "Oyununuz 2 saata başlayır", and after the game "Oyun bitdi: kimin gəldiyini qeyd edin" to the host. Needs a call every 15 minutes, which Vercel's free plan can't schedule
 * (its cron runs daily), so an outside scheduler such as cron-job.org calls it with
 * `Authorization: Bearer $CRON_SECRET`, like `/api/cron/cleanup`. Without the secret it refuses everyone.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new NextResponse('Unauthorized', { status: 401 })
  }
  try {
    const payload = await getPayloadClient()
    const reminded = await sendReminders(payload)
    // Same run: hosts of games that ended get asked to mark who came.
    const attendanceReminded = await sendAttendanceReminders(payload)
    return NextResponse.json({ ok: true, reminded, attendanceReminded })
  } catch (error) {
    // Games not reached yet are still unmarked, so the next call (15 minutes on) picks them up.
    console.error('reminders', error)
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
