import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { BroadcastPreviewOut } from './types'

interface Props {
  open: boolean
  counts: BroadcastPreviewOut | undefined
  announcement: { title: string; message: string }
  pending: boolean
  onClose: () => void
  onSend: () => void
}

/** The last look before a send. It stays open (and can't be dismissed) until the send settles; the caller closes it on success. */
export function SendBroadcastDialog({ open, counts, announcement, pending, onClose, onSend }: Props) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Send this broadcast?</DialogTitle>
          <DialogDescription>{counts ? `This will reach ${counts.recipients} people, ${counts.with_push} with push.` : ''}</DialogDescription>
        </DialogHeader>
        <p className="text-label-lg font-semibold">{announcement.title}</p>
        <p className="text-[13px] text-muted-foreground">{announcement.message}</p>
        <DialogFooter>
          <Button variant="outline" size="sm" disabled={pending} onClick={onClose}>Cancel</Button>
          <Button size="sm" disabled={pending} onClick={onSend}>{pending ? 'Sending…' : 'Send now'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
