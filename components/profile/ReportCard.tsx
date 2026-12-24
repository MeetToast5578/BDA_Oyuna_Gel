'use client'

import { useState } from 'react'

import { buttonClass } from '@/components/ui/button'
import form from '@/components/ui/form.module.css'
import { Modal } from '@/components/ui/Modal'
import { ApiError, apiFetch } from '@/lib/api-client'
import styles from './PlayerCard.module.css'

/** "Kartı şikayət et" under a public player card: a small link; the dialog takes the reason and sends one request, which an admin reviews. */
export function ReportCard({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false)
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
    <>
      <button
        type="button"
        className={styles.reportLink}
        aria-haspopup="dialog"
        onClick={() => {
          setStatus('')
          setOpen(true)
        }}
      >
        Kartı şikayət et
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Kartı şikayət et" subtitle="Administrator baxacaq.">
        <div className={styles.report}>
          <select className={form.input} value={reason} onChange={(event) => setReason(event.target.value)} aria-label="Şikayətin səbəbi" data-autofocus>
            <option value="name">Uyğun olmayan ad</option>
            <option value="photo">Uyğun olmayan şəkil</option>
            <option value="other">Digər</option>
          </select>
          <button type="button" className={buttonClass('primary', 'md')} onClick={send} disabled={pending}>
            Şikayət et
          </button>
          <span className={styles.hint} aria-live="polite">
            {status}
          </span>
        </div>
      </Modal>
    </>
  )
}
