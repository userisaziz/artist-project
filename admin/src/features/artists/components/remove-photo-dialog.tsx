import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import type { Photo } from '@/lib/types'

interface RemovePhotoDialogProps {
  /** The photo being removed; null keeps the dialog closed. */
  photo: Photo | null
  name: string
  pending: boolean
  onClose: () => void
  onConfirm: (reason: string | null) => void
}

/** Confirms taking a portfolio photo down, with an optional note the artist sees. */
export function RemovePhotoDialog({ photo, name, pending, onClose, onConfirm }: RemovePhotoDialogProps) {
  return (
    <Dialog open={photo !== null} onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remove this photo from {name}’s portfolio?</DialogTitle>
          <DialogDescription>It disappears from their public profile straight away. The artist can upload a new one.</DialogDescription>
        </DialogHeader>
        {/* The content unmounts when closed, so each opening starts with a blank reason. */}
        {photo && <RemovePhotoForm photo={photo} pending={pending} onClose={onClose} onConfirm={onConfirm} />}
      </DialogContent>
    </Dialog>
  )
}

interface RemovePhotoFormProps {
  photo: Photo
  pending: boolean
  onClose: () => void
  onConfirm: (reason: string | null) => void
}

function RemovePhotoForm({ photo, pending, onClose, onConfirm }: RemovePhotoFormProps) {
  const [reason, setReason] = useState('')
  return (
    <>
      <img src={photo.thumb_url} alt="The photo being removed" className="h-28 w-24 rounded-lg object-cover" />
      <Field>
        <FieldLabel htmlFor="remove-photo-reason">Reason (optional)</FieldLabel>
        <Textarea
          id="remove-photo-reason"
          rows={3}
          maxLength={500}
          placeholder="e.g. This photo shows another artist’s work."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <FieldDescription>Shown to the artist with the removal.</FieldDescription>
      </Field>
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={pending}>Cancel</Button>
        <Button variant="destructive" onClick={() => onConfirm(reason.trim() || null)} disabled={pending}>
          {pending ? 'Removing…' : 'Remove photo'}
        </Button>
      </DialogFooter>
    </>
  )
}
