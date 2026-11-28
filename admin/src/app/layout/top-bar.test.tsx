import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { booking, calls, db, installFakeBackend, json } from '@/test/fake-backend'
import { renderSignedIn } from '@/test/render-app'

const SEARCH = 'Search bookings, artists and customers'
const artistRow = { id: 'a-7', business_name: 'Priya Bridal Studio', photo_url: null, category: 'Makeup', city: 'Mumbai', status: 'approved' }
const customerRow = { id: 'c-1', name: 'Priya Rao', phone: '+919845022222', email: null, city: 'Bangalore', bookings: 2, last_booking_at: null, joined_at: '2026-09-01T00:00:00Z', status: 'active' }

beforeEach(() => {
  installFakeBackend()
  localStorage.clear()
  sessionStorage.clear()
  window.history.pushState({}, '', '/')
})
afterEach(() => vi.unstubAllGlobals())

it('the top bar search opens Bookings filtered by the query', async () => {
  db.bookings = [booking()]
  const user = userEvent.setup()
  renderSignedIn('/overview')
  await user.type(await screen.findByRole('combobox', { name: SEARCH }), 'BK-7F3K2Q{Enter}')
  expect(await screen.findByRole('heading', { name: 'Bookings' })).toBeInTheDocument()
  expect(window.location.search).toBe('?q=BK-7F3K2Q')
  expect(screen.getByRole('searchbox', { name: 'Filter bookings' })).toHaveValue('BK-7F3K2Q')
})

it('shows bookings, artists and customers grouped, and opens one from the keyboard', async () => {
  db.bookings = [booking({ artist: { id: 'a-1', business_name: 'Priya Mehendi', photo_url: null, city: 'Bangalore' } })]
  db.overrides['/admin/artists/directory'] = () => json(200, { items: [artistRow], next_cursor: null })
  db.overrides['/admin/customers'] = () => json(200, { items: [customerRow], next_cursor: null })
  const user = userEvent.setup()
  renderSignedIn('/overview')

  const box = await screen.findByRole('combobox', { name: SEARCH })
  await user.type(box, 'priya')
  const results = await screen.findByRole('listbox', { name: 'Search results' })
  expect(await within(within(results).getByRole('group', { name: 'Bookings' })).findByRole('option', { name: /BK-7F3K2Q/ })).toBeInTheDocument()
  expect(await within(within(results).getByRole('group', { name: 'Artists' })).findByRole('option', { name: /Priya Bridal Studio/ })).toBeInTheDocument()
  expect(await within(within(results).getByRole('group', { name: 'Customers' })).findByRole('option', { name: /Priya Rao/ })).toBeInTheDocument()
  expect(calls.some((c) => c.path.startsWith('/admin/artists/directory?') && c.path.includes('q=priya'))).toBe(true)
  expect(calls.some((c) => c.path.startsWith('/admin/customers?') && c.path.includes('q=priya'))).toBe(true)

  const customer = within(within(results).getByRole('group', { name: 'Customers' })).getByRole('option', { name: /Priya Rao/ })
  await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
  expect(customer).toHaveAttribute('aria-selected', 'true')
  expect(box).toHaveAttribute('aria-activedescendant', customer.id)
  await user.keyboard('{Enter}')
  await waitFor(() => expect(window.location.pathname).toBe('/customers/c-1'))
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
})

it('says which group couldn’t be searched, and keeps the others', async () => {
  db.bookings = [booking()]
  db.overrides['/admin/artists/directory'] = () => json(403, { code: 'forbidden', message: 'No' })
  db.overrides['/admin/customers'] = () => json(200, { items: [], next_cursor: null })
  const user = userEvent.setup()
  renderSignedIn('/overview')

  await user.type(await screen.findByRole('combobox', { name: SEARCH }), 'BK-7F')
  const results = await screen.findByRole('listbox', { name: 'Search results' })
  expect(await within(results).findByText('Couldn’t search artists.')).toBeInTheDocument()
  expect(await within(results).findByRole('option', { name: /BK-7F3K2Q/ })).toBeInTheDocument()
  expect(within(within(results).getByRole('group', { name: 'Customers' })).getByText('No matches')).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
})
