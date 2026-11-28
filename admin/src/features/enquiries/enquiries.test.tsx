import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { calls, db, installFakeBackend, json } from '@/test/fake-backend'
import { renderSignedIn } from '@/test/render-app'
import type { Enquiry, EnquirySummary } from './types'

// Mirrors backend app/chat/schemas.py.
const held: Enquiry = {
  id: 'm-1', conversation_id: 'c-1', sender: 'customer', text: 'Call me on 98450 67890', flag: 'contact_info', status: 'held',
  created_at: '2026-10-19T08:00:00Z', moderated_at: null, customer: { id: 'u-9', name: 'Priya Rao' }, artist: { id: 'a-1', name: 'Ayesha Mehendi Art' },
}
const summary: EnquirySummary = { counts: { held: 1, allowed: 0, hidden: 0 }, messages_7d: 40, flagged_7d: 2 }

beforeEach(() => {
  installFakeBackend()
  db.overrides['/admin/enquiries/summary'] = () => json(200, summary)
  db.overrides['/admin/enquiries?status=held&limit=20'] = () => json(200, { items: [held], next_cursor: null })
})
afterEach(() => vi.unstubAllGlobals())

it('lists held messages with KPIs and allows one', async () => {
  db.overrides['/admin/enquiries/m-1/allow'] = () => json(200, { ...held, status: 'allowed', moderated_at: '2026-10-19T09:00:00Z' })
  const user = userEvent.setup()
  renderSignedIn('/enquiries')

  expect(await screen.findByText('“Call me on 98450 67890”', undefined, { timeout: 4000 })).toBeInTheDocument() // first render compiles the lazy page
  expect(screen.getByText('Contact details shared')).toBeInTheDocument()
  expect(within(screen.getByRole('group', { name: 'Flagged · 7d' })).getByText('5.0% of enquiries')).toBeInTheDocument()
  expect(within(screen.getByRole('link', { name: /^Enquiries/ })).getByText('1')).toBeInTheDocument() // sidebar count

  await user.click(screen.getByRole('button', { name: 'Allow message from Priya Rao' }))
  // Allowing releases the contact details, so the dialog says so and nothing is sent until confirmed.
  const confirm = await screen.findByRole('alertdialog', { name: 'Allow this message?' })
  expect(confirm).toHaveTextContent(/phone number, email or link in it is released/)
  expect(calls.some((c) => c.path.endsWith('/allow'))).toBe(false)
  await user.click(within(confirm).getByRole('button', { name: 'Allow and deliver' }))
  await waitFor(() => expect(calls).toContainEqual({ method: 'POST', path: '/admin/enquiries/m-1/allow', body: undefined }))
  expect(await screen.findByText('Marked safe and delivered')).toBeInTheDocument()
})

it('hiding asks first', async () => {
  db.overrides['/admin/enquiries/m-1/hide'] = () => json(200, { ...held, status: 'hidden' })
  const user = userEvent.setup()
  renderSignedIn('/enquiries')

  await user.click(await screen.findByRole('button', { name: 'Hide message from Priya Rao' }, { timeout: 4000 }))
  const dialog = await screen.findByRole('alertdialog')
  expect(calls.some((c) => c.path.endsWith('/hide'))).toBe(false)
  await user.click(within(dialog).getByRole('button', { name: 'Hide' }))
  await waitFor(() => expect(calls).toContainEqual({ method: 'POST', path: '/admin/enquiries/m-1/hide', body: undefined }))
})

it('keeps the confirm button disabled while the decision is in flight, so a double click sends it once', async () => {
  let answer: (r: Response) => void = () => {}
  db.overrides['/admin/enquiries/m-1/hide'] = () => new Promise<Response>((resolve) => { answer = resolve })
  const user = userEvent.setup()
  renderSignedIn('/enquiries')

  await user.click(await screen.findByRole('button', { name: 'Hide message from Priya Rao' }, { timeout: 4000 }))
  const dialog = await screen.findByRole('alertdialog')
  await user.click(within(dialog).getByRole('button', { name: 'Hide' }))
  const saving = await within(dialog).findByRole('button', { name: 'Saving…' })
  expect(saving).toBeDisabled()
  await user.click(saving)
  expect(calls.filter((c) => c.path.endsWith('/hide'))).toHaveLength(1)
  answer(json(200, { ...held, status: 'hidden' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
})

it('holds only the message being decided: the other rows stay workable', async () => {
  const other: Enquiry = { ...held, id: 'm-2', text: 'Email me', customer: { id: 'u-8', name: 'Kiran Shah' } }
  db.overrides['/admin/enquiries?status=held&limit=20'] = () => json(200, { items: [held, other], next_cursor: null })
  let answer: (r: Response) => void = () => {}
  db.overrides['/admin/enquiries/m-1/hide'] = () => new Promise<Response>((resolve) => { answer = resolve })
  const user = userEvent.setup()
  renderSignedIn('/enquiries')

  await user.click(await screen.findByRole('button', { name: 'Hide message from Priya Rao' }, { timeout: 4000 }))
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Hide' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Hide message from Priya Rao', hidden: true })).toBeDisabled())
  expect(screen.getByRole('button', { name: 'Hide message from Kiran Shah', hidden: true })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Allow message from Kiran Shah', hidden: true })).toBeEnabled()
  answer(json(200, { ...held, status: 'hidden' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
})

it('says why a decision failed and keeps the dialog for another try', async () => {
  db.overrides['/admin/enquiries/m-1/allow'] = () => json(409, { code: 'conflict', message: 'Already decided' })
  const user = userEvent.setup()
  renderSignedIn('/enquiries')

  await user.click(await screen.findByRole('button', { name: 'Allow message from Priya Rao' }, { timeout: 4000 }))
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Allow and deliver' }))
  expect(await screen.findByText('Already decided')).toBeInTheDocument()
  expect(screen.getByRole('alertdialog')).toBeInTheDocument()
})

it('shows an error when enquiries can’t load', async () => {
  db.overrides['/admin/enquiries?status=held&limit=20'] = () => json(403, { code: 'forbidden', message: 'Admins only' })
  renderSignedIn('/enquiries')
  expect(await screen.findByRole('alert', undefined, { timeout: 4000 })).toHaveTextContent('Couldn’t load enquiries.')
})
