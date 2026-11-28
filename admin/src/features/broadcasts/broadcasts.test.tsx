import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { calls, db, installFakeBackend, json } from '@/test/fake-backend'
import { renderSignedIn } from '@/test/render-app'
import type { AdminBroadcast } from './types'

// Mirrors backend BroadcastOut (models.py notification_broadcast).
const sentRow: AdminBroadcast = {
  id: 'bc-1', title: 'Festive slots open', body: 'Book early for November.', link: '/customer/discover',
  segment: 'all_users', filters: { city: 'Bangalore' }, recipient_count: 2, push_count: 1, created_at: '2026-10-31T09:00:00Z',
}

beforeEach(() => installFakeBackend())
afterEach(() => vi.unstubAllGlobals())

it('lists past sends with their audience and reach', async () => {
  db.broadcasts = [sentRow]
  renderSignedIn('/broadcasts')

  const row = (await screen.findByText('Festive slots open', {}, { timeout: 4000 })).closest('tr')
  expect(row).not.toBeNull()
  // "Everyone" also labels the audience picker, so read the table row itself.
  expect(within(row as HTMLElement).getByText('Everyone')).toBeInTheDocument()
  expect(within(row as HTMLElement).getByText('2 people · 1 with push')).toBeInTheDocument()
})

it('previews the audience, confirms, and sends', async () => {
  const user = userEvent.setup()
  renderSignedIn('/broadcasts')

  await user.type(await screen.findByLabelText('Title', {}, { timeout: 4000 }), 'Festive slots open')
  await user.type(screen.getByLabelText('Message'), 'Book early for November.')

  expect(await screen.findByText('This will reach 2 people, 1 with push.', {}, { timeout: 4000 })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Send broadcast' }))
  await user.click(await screen.findByRole('button', { name: 'Send now' }))

  await waitFor(() =>
    expect(calls).toContainEqual({
      method: 'POST',
      path: '/admin/broadcasts',
      body: expect.objectContaining({ segment: 'all_users', title: 'Festive slots open', body: 'Book early for November.' }),
    }),
  )
  // The admin hears what happened, and the composer is empty for the next announcement.
  expect(await screen.findByText('Sent to 2 people')).toBeInTheDocument()
  expect(screen.getByLabelText('Title')).toHaveValue('')
  expect(screen.getByLabelText('Message')).toHaveValue('')
})

it('refuses to send to an empty audience', async () => {
  const user = userEvent.setup()
  renderSignedIn('/broadcasts')

  await user.click(await screen.findByLabelText('Audience', {}, { timeout: 4000 }))
  await user.click(await screen.findByRole('option', { name: 'All customers' }))
  await user.type(await screen.findByLabelText('Title'), 'Hello')
  await user.type(screen.getByLabelText('Message'), 'Nobody here')

  expect(await screen.findByText('No one matches this audience yet.', {}, { timeout: 4000 })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Send broadcast' })).toBeDisabled()
})

it('blocks an invalid deep link', async () => {
  const user = userEvent.setup()
  renderSignedIn('/broadcasts')

  await user.type(await screen.findByLabelText('Title', {}, { timeout: 4000 }), 'Hi')
  await user.type(screen.getByLabelText('Message'), 'There')
  await user.type(screen.getByLabelText('Link (optional)'), 'https://example.com')

  expect(await screen.findByText('Link must be an in-app path starting with /')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Send broadcast' })).toBeDisabled()
})

it('refuses a signup range that ends before it starts, and never counts it', async () => {
  const user = userEvent.setup()
  renderSignedIn('/broadcasts')

  await user.type(await screen.findByLabelText('Title', {}, { timeout: 4000 }), 'Hi')
  await user.type(screen.getByLabelText('Message'), 'There')
  expect(await screen.findByText('This will reach 2 people, 1 with push.', {}, { timeout: 4000 })).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Signed up from'), { target: { value: '2026-10-20' } })
  fireEvent.change(screen.getByLabelText('Signed up until'), { target: { value: '2026-10-01' } })

  expect(await screen.findByText(/Pick a date on or after/)).toBeInTheDocument()
  expect(screen.getByText('Fix the signup dates to see who this reaches.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Send broadcast' })).toBeDisabled()
  await new Promise((r) => setTimeout(r, 400)) // past the preview's settle delay
  expect(calls.some((c) => c.path === '/admin/broadcasts/preview' && JSON.stringify(c.body).includes('2026-10-01'))).toBe(false)

  fireEvent.change(screen.getByLabelText('Signed up until'), { target: { value: '2026-10-30' } })
  await waitFor(() => expect(screen.queryByText(/Pick a date on or after/)).not.toBeInTheDocument())
  await waitFor(() => expect(calls.some((c) => c.path === '/admin/broadcasts/preview' && JSON.stringify(c.body).includes('2026-10-30'))).toBe(true))
})

it('says when the audience can’t be counted, and retries', async () => {
  let down = true
  db.overrides['/admin/broadcasts/preview'] = () => (down ? json(403, { code: 'forbidden', message: 'Not allowed' }) : json(200, { recipients: 3, with_push: 2 }))
  const user = userEvent.setup()
  renderSignedIn('/broadcasts')

  expect(await screen.findByText(/Couldn’t count this audience\. Not allowed/, {}, { timeout: 4000 })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Send broadcast' })).toBeDisabled()
  down = false
  await user.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByText('This will reach 3 people, 2 with push.')).toBeInTheDocument()
})

it('keeps the confirm dialog open until the send settles, and after a failure', async () => {
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  db.overrides['/admin/broadcasts'] = async () => { await held; return json(422, { code: 'validation_error', message: 'This audience has no recipients' }) }
  const user = userEvent.setup()
  renderSignedIn('/broadcasts')

  await user.type(await screen.findByLabelText('Title', {}, { timeout: 4000 }), 'Festive slots open')
  await user.type(screen.getByLabelText('Message'), 'Book early.')
  expect(await screen.findByText('This will reach 2 people, 1 with push.', {}, { timeout: 4000 })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Send broadcast' }))
  const dialog = await screen.findByRole('dialog')
  await user.click(within(dialog).getByRole('button', { name: 'Send now' }))
  expect(await within(dialog).findByRole('button', { name: 'Sending…' })).toBeDisabled()
  release()
  expect(await screen.findByText('This audience has no recipients')).toBeInTheDocument()
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  expect(screen.getByLabelText('Title')).toHaveValue('Festive slots open')
})
