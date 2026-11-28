import { useState } from 'react'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Panel } from '@/components/console/panel'
import { GridMessage } from '@/components/console/grid-message'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { dateTime } from '@/lib/format'
import { toastError } from '@/lib/notify'
import { TicketStatusPill } from './TicketStatusPill'
import { useTicket, useTicketAction } from './queries'
import { SETTABLE_STATUSES, type Ticket, type TicketStatus } from './types'

const REPLY_MAX = 2000
const SELECT = 'h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50'
const STATUS_DONE: Record<Exclude<TicketStatus, 'new' | 'resolved'>, string> = { open: 'Marked open', waiting_on_user: 'Marked waiting on user' }

/** Design support drawer, shown beside the queue: requester, conversation, reply, and Close / Assign to me. */
export function TicketPanel({ ticketId, onClose }: { ticketId: string; onClose: () => void }) {
  const ticket = useTicket(ticketId)
  return (
    <Panel className="flex max-h-[calc(100vh-160px)] flex-col overflow-hidden">
      <div className="flex items-start gap-3 border-b border-line p-4">
        <div className="min-w-0 flex-1">
          {ticket.data ? <TicketHeading ticket={ticket.data} /> : <span className="text-sm text-muted-foreground">Ticket</span>}
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Close ticket panel" onClick={onClose}><X aria-hidden /></Button>
      </div>
      {ticket.isPending && <GridMessage state="loading" />}
      {ticket.isError && <GridMessage state="error" onRetry={() => { void ticket.refetch() }}>Couldn’t load this ticket. {ticket.error.message}</GridMessage>}
      {/* Keyed by id: a reply draft belongs to one ticket and must not follow the admin to the next. */}
      {ticket.data && <TicketBody key={ticket.data.id} ticket={ticket.data} />}
    </Panel>
  )
}

function TicketHeading({ ticket: t }: { ticket: Ticket }) {
  return (
    <>
      <div className="text-[11.5px] font-bold tracking-[0.08em] text-muted-foreground uppercase">{t.code} · {t.requester.side}</div>
      <h2 className="truncate text-[17px] font-bold">{t.subject}</h2>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-muted-foreground">
        <TicketStatusPill ticket={t} />
        <span>{t.requester.name} · {t.requester.phone}</span>
        {t.booking && <span>· {t.booking.code} · {t.booking.artist_name}</span>}
      </div>
    </>
  )
}

function TicketBody({ ticket: t }: { ticket: Ticket }) {
  const action = useTicketAction(t.id)
  const [reply, setReply] = useState('')
  const [confirmingClose, setConfirmingClose] = useState(false)
  const run = (a: Parameters<typeof action.mutate>[0], done: string, after?: () => void) =>
    action.mutate(a, { onSuccess: () => { toast.success(done); after?.() }, onError: (e) => toastError(e) })
  const setStatus = (status: TicketStatus) => {
    if (status === 'resolved') setConfirmingClose(true)
    else if (status !== 'new') run({ kind: 'status', status }, STATUS_DONE[status])
  }
  const sendReply = () =>
    action.mutate({ kind: 'reply', text: reply.trim() }, {
      onSuccess: () => { setReply(''); toast.success('Reply sent') },
      onError: (e) => toastError(e),
    })

  return (
    <>
      <ol aria-label="Conversation" className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
        {t.messages.length === 0 && <li className="text-[13px] text-muted-foreground">No message yet: the requester only picked the issue.</li>}
        {t.messages.map((m) => (
          <li key={m.id} className={m.author === 'support' ? 'self-end rounded-xl bg-accent px-3 py-2' : 'self-start rounded-xl border border-line px-3 py-2'}>
            <div className="text-[11.5px] font-bold text-muted-foreground">{m.author_name} · {dateTime(m.created_at)}</div>
            <p className="text-[13px] whitespace-pre-wrap">{m.text}</p>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-2 border-t border-line p-4">
        <label htmlFor="ticket-reply" className="text-[12.5px] font-bold">Reply</label>
        <Textarea id="ticket-reply" value={reply} onChange={(e) => setReply(e.target.value)} maxLength={REPLY_MAX} placeholder="Write to the requester…" rows={3} />
        <div className="flex flex-wrap gap-2">
          {t.status === 'resolved' ? (
            <Button variant="outline" size="page" disabled={action.isPending} onClick={() => run({ kind: 'status', status: 'open' }, 'Ticket reopened')}>Reopen</Button>
          ) : (
            <>
              <select aria-label="Status" className={SELECT} value={t.status} disabled={action.isPending} onChange={(e) => setStatus(e.target.value as TicketStatus)}>
                {t.status === 'new' && <option value="new" disabled>New</option>}
                {SETTABLE_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
              <Button variant="outline" size="page" disabled={action.isPending} onClick={() => setConfirmingClose(true)}>Close</Button>
            </>
          )}
          {!t.assignee && <Button variant="outline" size="page" disabled={action.isPending} onClick={() => run({ kind: 'assign' }, 'Assigned to you')}>Assign to me</Button>}
          {t.priority !== 'urgent' && t.status !== 'resolved' && (
            <Button variant="outline" size="page" disabled={action.isPending} onClick={() => run({ kind: 'priority', priority: 'urgent' }, 'Marked urgent')}>Mark urgent</Button>
          )}
          <span className="flex-1" />
          <Button size="page" disabled={!reply.trim() || action.isPending} onClick={sendReply}>Send reply</Button>
        </div>
      </div>
      <ConfirmDialog
        open={confirmingClose}
        title={`Close ${t.code}?`}
        action={{ label: 'Close ticket', pending: action.isPending, onConfirm: () => run({ kind: 'close' }, 'Ticket closed', () => setConfirmingClose(false)) }}
        onClose={() => setConfirmingClose(false)}
      >
        It moves to Resolved. If {t.requester.name} writes again, it reopens on its own.
      </ConfirmDialog>
    </>
  )
}
