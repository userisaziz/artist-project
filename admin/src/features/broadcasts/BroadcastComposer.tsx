import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { RotateCw } from 'lucide-react'
import { toast } from 'sonner'
import { Panel } from '@/components/console/panel'
import { PanelFooter } from '@/components/console/panel-footer'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { FilterSelect, type FilterOption } from '@/components/ui/filter-select'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { toastError } from '@/lib/notify'
import { EMPTY_COMPOSER, MESSAGE_MAX, TITLE_MAX, audienceOf, composerSchema, rangeIsValid, type ArtistStatus, type ComposerValues } from './composer-schema'
import { useBroadcastPreview, useCategoryOptions, useCities, useSendBroadcast } from './queries'
import { SendBroadcastDialog } from './SendBroadcastDialog'
import type { BroadcastSegment } from './types'

const SEGMENT_OPTIONS: FilterOption<BroadcastSegment>[] = [
  { value: 'all_users', label: 'Everyone' },
  { value: 'all_artists', label: 'All artists' },
  { value: 'all_customers', label: 'All customers' },
]

const STATUS_OPTIONS: FilterOption<ArtistStatus>[] = [
  { value: 'approved', label: 'Approved' },
  { value: 'pending', label: 'Pending' },
  { value: 'draft', label: 'Draft' },
]

const SETTLE_MS = 300

/** Compose an announcement, see its exact audience, confirm, and send it to in-app inboxes and push. */
export function BroadcastComposer() {
  const form = useForm<ComposerValues>({ resolver: zodResolver(composerSchema), defaultValues: EMPTY_COMPOSER, mode: 'onChange' })
  const { errors } = form.formState
  const [segment, city, status, categoryId, joinedFrom, joinedTo, title, message] = useWatch({
    control: form.control,
    name: ['segment', 'city', 'status', 'categoryId', 'joinedFrom', 'joinedTo', 'title', 'message'],
  })
  const [confirming, setConfirming] = useState(false)
  const { data: cities = [] } = useCities()
  const { data: categories = [] } = useCategoryOptions()
  const send = useSendBroadcast()

  const artistFiltersVisible = segment !== 'all_customers'
  const rangeValid = rangeIsValid(joinedFrom, joinedTo)
  // Memoised so the debounce below only restarts when the audience actually changes, not on every render.
  const audience = useMemo(
    () => audienceOf({ segment, city, status, categoryId, joinedFrom, joinedTo }),
    [segment, city, status, categoryId, joinedFrom, joinedTo],
  )
  // The audience query runs on the settled state, so edits debounce instead of firing per keystroke.
  const [settled, setSettled] = useState(audience)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(audience), SETTLE_MS)
    return () => clearTimeout(timer)
  }, [audience])
  // A from-after-to range is refused by the API, so it is never counted (or sent).
  const preview = useBroadcastPreview(settled.segment, settled.filters, rangeValid)
  const counts = rangeValid ? preview.data : undefined
  const canSend = form.formState.isValid && (counts?.recipients ?? 0) > 0 && !preview.isError

  const cityOptions: FilterOption<string>[] = [{ value: '', label: 'Any city' }, ...cities.map((c) => ({ value: c, label: c }))]
  const categoryOptions = useMemo<FilterOption<string>[]>(() => {
    const nameOf = new Map(categories.map((c) => [c.id, c.name]))
    return [
      { value: '', label: 'Any category' },
      ...categories.map((c) => ({ value: String(c.id), label: c.parent_id ? `${nameOf.get(c.parent_id)} › ${c.name}` : c.name })),
    ]
  }, [categories])

  const pick = (name: 'segment' | 'city' | 'status' | 'categoryId', value: string) => form.setValue(name, value, { shouldValidate: true })
  const sendNow = async () => {
    const v = form.getValues()
    try {
      // Send the audience the admin actually saw counted, never a filter edit the preview hasn't caught up with.
      const sent = await send.mutateAsync({ ...settled, title: v.title.trim(), body: v.message.trim(), link: v.link.trim() || null })
      toast.success(`Sent to ${sent.recipients} ${sent.recipients === 1 ? 'person' : 'people'}`)
      form.reset({ ...v, title: '', message: '', link: '' })
      setConfirming(false)
    } catch (e) {
      toastError(e, 'Could not send the broadcast')
    }
  }

  return (
    <Panel className="flex flex-col">
      <div className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <FilterSelect label="Audience" value={segment} options={SEGMENT_OPTIONS} onValueChange={(next) => {
            pick('segment', next)
            if (next === 'all_customers') { pick('city', ''); pick('status', 'approved'); pick('categoryId', '') }
          }} />
          {artistFiltersVisible && <FilterSelect<ArtistStatus> label="Status" value={status} options={STATUS_OPTIONS} onValueChange={(next) => pick('status', next)} />}
          {artistFiltersVisible && <FilterSelect label="City" value={city} options={cityOptions} onValueChange={(next) => pick('city', next)} />}
          {artistFiltersVisible && <FilterSelect label="Category" value={categoryId} options={categoryOptions} onValueChange={(next) => pick('categoryId', next)} />}
        </div>
        <div className="flex flex-wrap items-start gap-3">
          <Field className="w-44">
            <FieldLabel htmlFor="broadcast-joined-from">Signed up from</FieldLabel>
            <Input id="broadcast-joined-from" type="date" {...form.register('joinedFrom', { deps: ['joinedTo'] })} />
          </Field>
          <Field className="w-44" data-invalid={!!errors.joinedTo}>
            <FieldLabel htmlFor="broadcast-joined-to">Signed up until</FieldLabel>
            <Input id="broadcast-joined-to" type="date" aria-invalid={!!errors.joinedTo} {...form.register('joinedTo')} />
            <FieldError errors={[errors.joinedTo]} />
          </Field>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="broadcast-title">Title</FieldLabel>
            <Input id="broadcast-title" maxLength={TITLE_MAX} {...form.register('title')} />
            <span className="text-[11px] text-muted-foreground">{title.length}/{TITLE_MAX}</span>
          </Field>
          <Field data-invalid={!!errors.link}>
            <FieldLabel htmlFor="broadcast-link">Link (optional)</FieldLabel>
            <Input id="broadcast-link" placeholder="/customer/discover" maxLength={200} aria-invalid={!!errors.link} {...form.register('link')} />
            <FieldError errors={[errors.link]} />
          </Field>
          <Field className="md:col-span-2">
            <FieldLabel htmlFor="broadcast-message">Message</FieldLabel>
            <Textarea id="broadcast-message" rows={3} maxLength={MESSAGE_MAX} {...form.register('message')} />
            <span className="text-[11px] text-muted-foreground">{message.length}/{MESSAGE_MAX}</span>
          </Field>
        </div>
      </div>
      <PanelFooter end={<Button size="sm" onClick={() => setConfirming(true)} disabled={!canSend}>Send broadcast</Button>}>
        <ReachLine rangeValid={rangeValid} preview={preview} />
      </PanelFooter>

      <SendBroadcastDialog
        open={confirming}
        counts={counts}
        announcement={{ title: title.trim(), message: message.trim() }}
        pending={send.isPending}
        onClose={() => setConfirming(false)}
        onSend={() => { void sendNow() }}
      />
    </Panel>
  )
}

function ReachLine({ rangeValid, preview }: { rangeValid: boolean; preview: ReturnType<typeof useBroadcastPreview> }) {
  if (!rangeValid) return <>Fix the signup dates to see who this reaches.</>
  if (preview.isError) {
    return (
      <span role="alert" className="inline-flex items-center gap-2 text-destructive">
        Couldn’t count this audience. {preview.error.message}
        <Button variant="link" size="xs" onClick={() => { void preview.refetch() }}><RotateCw aria-hidden /> Retry</Button>
      </span>
    )
  }
  if (preview.isFetching) return <>Counting…</>
  const counts = preview.data
  if (!counts) return <>Pick an audience to see its size.</>
  if (counts.recipients === 0) return <>No one matches this audience yet.</>
  return <>This will reach {counts.recipients} people, {counts.with_push} with push.</>
}
