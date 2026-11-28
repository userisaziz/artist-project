import { useState } from 'react'
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { dateTime } from '@/lib/format'
import type { AdminPost } from './types'

export type Takedown = 'hide' | 'remove'

const NOTE_MAX = 500 // backend MODERATION_NOTE_MAX
const COPY: Record<Takedown, { title: string; body: string; label: string }> = {
  hide: { title: 'Hide this post?', body: 'It leaves the Feed. The artist still sees it, marked as taken down.', label: 'Hide' },
  remove: { title: 'Remove this post?', body: 'It disappears from the Feed for good. This can’t be undone.', label: 'Remove' },
}

interface Props {
  post: AdminPost | null
  decision: Takedown
  pending: boolean
  onClose: () => void
  onConfirm: (note: string | null) => void
}

/** Hide or remove, after a look at the post itself and with an optional note kept for the team (backend ModerateIn.note). */
export function ModeratePostDialog({ post, decision, pending, onClose, onConfirm }: Props) {
  const copy = COPY[decision]
  return (
    <AlertDialog open={post !== null} onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.title}</AlertDialogTitle>
          <AlertDialogDescription>{copy.body}</AlertDialogDescription>
        </AlertDialogHeader>
        {/* Unmounts when closed, so each opening starts with a blank note. */}
        {post && <ModerateForm key={post.id} post={post} label={copy.label} pending={pending} onConfirm={onConfirm} />}
      </AlertDialogContent>
    </AlertDialog>
  )
}

function ModerateForm({ post: p, label, pending, onConfirm }: { post: AdminPost; label: string; pending: boolean; onConfirm: (note: string | null) => void }) {
  const [note, setNote] = useState('')
  const image = p.cover_url ?? p.photos[0]?.url
  const extraPhotos = Math.max(0, p.photos.length - 1)
  return (
    <>
      <figure aria-label="Post preview" className="flex gap-3 rounded-xl border border-line p-3">
        {image && <img src={image} alt="" className="size-20 shrink-0 rounded-lg object-cover" />}
        <figcaption className="min-w-0 text-[13px]">
          {p.title && <div className="font-bold">{p.title}</div>}
          {(p.text ?? p.excerpt) && <p className="line-clamp-4 whitespace-pre-wrap">{p.text ?? p.excerpt}</p>}
          <div className="mt-1 text-[11.5px] text-muted-foreground">
            {p.artist.business_name} · {dateTime(p.created_at)}{extraPhotos > 0 ? ` · +${extraPhotos} photo${extraPhotos === 1 ? '' : 's'}` : ''}
            {p.report_count > 0 ? ` · ${p.report_count} open report${p.report_count === 1 ? '' : 's'}` : ''}
          </div>
        </figcaption>
      </figure>
      <Field>
        <FieldLabel htmlFor="moderation-note">Reason (optional)</FieldLabel>
        <Textarea id="moderation-note" rows={2} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Kept with the post for the team" />
      </Field>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
        <Button variant="destructive" disabled={pending} onClick={() => onConfirm(note.trim() || null)}>{pending ? 'Saving…' : label}</Button>
      </AlertDialogFooter>
    </>
  )
}
