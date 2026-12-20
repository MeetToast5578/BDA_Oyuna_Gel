'use client'

import { useState } from 'react'

import { buttonClass } from '@/components/ui/button'
import form from '@/components/ui/form.module.css'
import { ApiError, apiFetch } from '@/lib/api-client'
import styles from './PlayerCard.module.css'

/** "Şikayət et" under a public player card: the reason, then one request; an admin reviews it. */
export function ReportCard({ userId }: { userId: string }) {
  const [reason, setReason] = useState('name')
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState(false)

  async function send() {
    setPending(true)
    try {
      await apiFetch(`/api/v1/users/${userId}/report`, { method: 'POST', body: JSON.stringify({ reason }) })
      setStatus('Şikayətiniz göndərildi. Təşəkkür edirik.')
    } catch (error) {
      setStatus(error instanceof ApiError && error.status === 401 ? 'Şikayət etmək üçün daxil olun.' : error instanceof ApiError ? error.message : 'Göndərmək alınmadı.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className={styles.report}>
      <select className={`${form.input} ${form.inputCompact}`} style={{ width: 'auto' }} value={reason} onChange={(event) => setReason(event.target.value)} aria-label="Şikayətin səbəbi">
        <option value="name">Uyğun olmayan ad</option>
        <option value="photo">Uyğun olmayan şəkil</option>
        <option value="other">Digər</option>
      </select>
      <button type="button" className={buttonClass('outlinePrimary', 'sm')} onClick={send} disabled={pending}>
        Şikayət et
      </button>
      <span className={styles.hint} aria-live="polite">
        {status}
      </span>
    </div>
  )
}
