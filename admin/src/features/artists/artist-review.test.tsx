import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '@/App'
import { createQueryClient } from '@/lib/query-client'
import { KYC, PACKAGE, artist, calls, category, db, installFakeBackend, json, photo } from '@/test/fake-backend'
import { renderSignedIn } from '@/test/render-app'

beforeEach(() => {
  installFakeBackend()
  localStorage.clear()
  sessionStorage.clear()
  window.history.pushState({}, '', '/')
})
afterEach(() => vi.unstubAllGlobals())

it('lists a pending artist and approves them', async () => {
  const user = userEvent.setup()
  renderSignedIn('/artists')
  await user.click(await screen.findByText('Ayesha Mehendi Art'))
  await user.click(await screen.findByRole('tab', { name: 'Services (1)' }))
  expect(await screen.findByText('Bridal Classic')).toBeInTheDocument()
  expect(screen.getByText('₹5,500')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Approve & publish' }))
  // Publishing is confirmed first: nothing is sent until the admin says yes.
  const confirm = await screen.findByRole('alertdialog', { name: 'Approve and publish Ayesha Mehendi Art?' })
  expect(calls.some((c) => c.path.endsWith('/approve'))).toBe(false)
  await user.click(within(confirm).getByRole('button', { name: 'Approve & publish' }))
  expect(await screen.findByText('Approved')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Approve & publish' })).not.toBeInTheDocument()
})

it('cancelling the approve confirmation publishes nothing', async () => {
  const user = userEvent.setup()
  renderSignedIn('/artists/a-1')
  await user.click(await screen.findByRole('button', { name: 'Approve & publish' }))
  const confirm = await screen.findByRole('alertdialog')
  await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  expect(calls.some((c) => c.path.endsWith('/approve'))).toBe(false)
})

it('reinstating a suspended artist is confirmed first', async () => {
  db.artist = artist({ status: 'suspended' })
  db.overrides['/admin/artists/a-1/reinstate'] = () => {
    db.artist = { ...db.artist, status: 'approved' }
    return json(200, { status: 'approved' })
  }
  const user = userEvent.setup()
  renderSignedIn('/artists/a-1')
  await user.click(await screen.findByRole('button', { name: 'Reinstate' }))
  const confirm = await screen.findByRole('alertdialog', { name: 'Reinstate Ayesha Mehendi Art?' })
  expect(calls.some((c) => c.path.endsWith('/reinstate'))).toBe(false)
  await user.click(within(confirm).getByRole('button', { name: 'Reinstate' }))
  await waitFor(() => expect(calls).toContainEqual({ method: 'POST', path: '/admin/artists/a-1/reinstate', body: undefined }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
})

it('rejecting needs a reason, then shows it', async () => {
  const user = userEvent.setup()
  renderSignedIn('/artists/a-1')
  await user.click(await screen.findByRole('button', { name: 'Reject' }))
  const dialog = await screen.findByRole('dialog')
  await user.click(within(dialog).getByRole('button', { name: 'Reject' }))
  expect(within(dialog).getByText('Tell the artist what to fix.')).toBeInTheDocument()
  expect(calls.some((c) => c.path.endsWith('/reject'))).toBe(false)

  await user.type(within(dialog).getByLabelText('What needs fixing'), 'Photos are blurry')
  await user.click(within(dialog).getByRole('button', { name: 'Reject' }))
  expect(await screen.findByText('Photos are blurry')).toBeInTheDocument()
  expect(calls).toContainEqual({ method: 'POST', path: '/admin/artists/a-1/reject', body: { reason: 'Photos are blurry' } })
})

it('opens on the masked Aadhaar tab, and both card photos open full size', async () => {
  const user = userEvent.setup()
  renderSignedIn('/artists/a-1')
  expect(await screen.findByText('•••• •••• 2346')).toBeInTheDocument()
  expect(screen.getByText('Reveals are logged.')).toBeInTheDocument()
  expect(screen.getByRole('tab', { name: 'Aadhaar' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByRole('tab', { name: 'Services (1)' })).toHaveAttribute('aria-selected', 'false')
  expect(screen.getByAltText('Aadhaar front')).toHaveAttribute('src', KYC.front_url)
  expect(screen.getByAltText('Aadhaar back')).toHaveAttribute('src', KYC.back_url)

  await user.click(screen.getByRole('button', { name: 'Open Aadhaar back' }))
  const dialog = await screen.findByRole('dialog')
  expect(dialog.querySelector('img')).toHaveAttribute('src', KYC.back_url)
})

it('Reveal POSTs to the reveal endpoint and shows the full number without caching it', async () => {
  const user = userEvent.setup()
  const queryClient = createQueryClient()
  db.refreshCookie = 'refresh-1'
  window.history.pushState({}, '', '/artists/a-1')
  render(<App queryClient={queryClient} />)

  await user.click(await screen.findByRole('button', { name: 'Reveal' }))
  expect(await screen.findByText('2341 2341 2346')).toBeInTheDocument()
  expect(screen.queryByText('•••• •••• 2346')).not.toBeInTheDocument()
  expect(calls).toContainEqual({ method: 'POST', path: '/admin/artists/a-1/kyc/reveal', body: undefined })
  const cached = [...queryClient.getQueryCache().getAll(), ...queryClient.getMutationCache().getAll()].map((entry) => entry.state.data)
  expect(JSON.stringify(cached)).not.toContain('234123412346')
})

it('says "No Aadhaar on file" when there is none, and the approve dialog warns and blocks approval', async () => {
  db.artist = artist({ kyc: null })
  const user = userEvent.setup()
  renderSignedIn('/artists/a-1')
  expect(await screen.findByText('No Aadhaar on file')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Reveal' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Approve & publish' }))
  const confirm = await screen.findByRole('alertdialog')
  expect(confirm).toHaveTextContent('No Aadhaar on file. An artist can’t be approved without identity proof')
  expect(within(confirm).getByRole('button', { name: 'Approve & publish' })).toBeDisabled()
  expect(calls.some((c) => c.path.endsWith('/approve'))).toBe(false)
})

it('refetches the detail once when the card links have expired', async () => {
  const detailGets = () => calls.filter((c) => c.method === 'GET' && c.path === '/admin/artists/a-1').length
  renderSignedIn('/artists/a-1')
  await screen.findByAltText('Aadhaar front')
  expect(detailGets()).toBe(1)

  const fresh = { ...KYC, front_url: KYC.front_url.replace('expires_at=1', 'expires_at=2'), back_url: KYC.back_url.replace('expires_at=1', 'expires_at=2') }
  db.artist = artist({ kyc: fresh })
  fireEvent.error(screen.getByAltText('Aadhaar front'))
  fireEvent.error(screen.getByAltText('Aadhaar back')) // both expire together: still one refetch
  await waitFor(() => expect(screen.getByAltText('Aadhaar front')).toHaveAttribute('src', fresh.front_url))
  expect(screen.getByAltText('Aadhaar back')).toHaveAttribute('src', fresh.back_url)

  fireEvent.error(screen.getByAltText('Aadhaar front')) // broken again: no second refetch, no loop
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(detailGets()).toBe(2)
})

it('the review page shows Category › Subcategory and marks custom and pending services', async () => {
  db.categories = [category({ id: 1, name: 'Mehendi' }), category({ id: 2, name: 'Bridal', parent_id: 1 })]
  db.artist = artist({
    status: 'approved',
    services: [
      { id: 's-1', category_id: 2, subcategory_id: 2, template_id: 100, name: 'Bridal Classic', price_paise: 550000, duration_minutes: 180, ...PACKAGE, description: null, status: 'approved', rejection_reason: null },
      { id: 's-2', category_id: 2, subcategory_id: 2, template_id: null, name: 'Glitter mehendi', price_paise: 150000, duration_minutes: 60, ...PACKAGE, description: null, status: 'pending', rejection_reason: null },
      { id: 's-3', category_id: 1, subcategory_id: 1, template_id: null, name: 'Old custom', price_paise: 100000, duration_minutes: 30, ...PACKAGE, description: null, status: 'approved', rejection_reason: null },
    ],
  })
  const user = userEvent.setup()
  renderSignedIn('/artists/a-1')
  const row = (name: string) => screen.getByText(name).closest('tr') as HTMLElement
  await user.click(await screen.findByRole('tab', { name: 'Services (3)' }))
  await screen.findByText('Glitter mehendi')
  expect(within(row('Bridal Classic')).getByText('Mehendi › Bridal')).toBeInTheDocument()
  expect(within(row('Bridal Classic')).queryByText('Custom')).not.toBeInTheDocument()
  expect(within(row('Glitter mehendi')).getByText('Custom')).toBeInTheDocument()
  expect(within(row('Glitter mehendi')).getByText('Pending review')).toBeInTheDocument()
  expect(within(row('Old custom')).getByText('Mehendi')).toBeInTheDocument() // older rows point at the top-level category
})

it('the services list times a per-person service per person, and the rest by their duration', async () => {
  db.artist = artist({
    services: [
      { id: 's-1', category_id: 1, subcategory_id: 1, template_id: 100, name: 'Bridal Classic', price_paise: 550000, duration_minutes: 180, ...PACKAGE, description: null, status: 'approved', rejection_reason: null },
      {
        id: 's-2', category_id: 1, subcategory_id: 1, template_id: 101, name: 'Party makeup', price_paise: 150000, duration_minutes: 40,
        pricing_unit: 'per_unit', quantity_unit: 'person', min_quantity: 1, duration_per_unit: true, description: null, status: 'approved', rejection_reason: null,
      },
      {
        id: 's-3', category_id: 1, subcategory_id: 1, template_id: 102, name: 'Return gifts', price_paise: 30000, duration_minutes: 90,
        pricing_unit: 'per_unit', quantity_unit: 'box', min_quantity: 25, duration_per_unit: false, description: null, status: 'approved', rejection_reason: null,
      },
    ],
  })
  const user = userEvent.setup()
  renderSignedIn('/artists/a-1')
  const row = (name: string) => screen.getByText(name).closest('tr') as HTMLElement
  await user.click(await screen.findByRole('tab', { name: 'Services (3)' }))
  await screen.findByText('Party makeup')
  expect(within(row('Party makeup')).getByText('40 min per person')).toBeInTheDocument()
  expect(within(row('Return gifts')).getByText('1 hr 30 min')).toBeInTheDocument() // made in one go, whatever the count
  expect(within(row('Bridal Classic')).getByText('3 hr')).toBeInTheDocument()
})

const checklist = () => screen.getByRole('region', { name: 'KYC checklist' })
const requiredItem = (label: string) => within(within(checklist()).getByRole('list', { name: 'Required' })).getByText(label).closest('li') as HTMLElement

it('the checklist requires categories, a location and Aadhaar, and counts the optional extras neutrally', async () => {
  db.artist = artist({ photos: [], services: [], photo_url: null })
  renderSignedIn('/artists/a-1')
  await screen.findByRole('region', { name: 'KYC checklist' })
  expect(requiredItem('Location')).toHaveTextContent('Indiranagar · 560038')
  expect(requiredItem('Location')).toHaveTextContent('done')
  expect(requiredItem('Aadhaar on file')).toHaveTextContent('done')
  expect(requiredItem('Categories')).toHaveTextContent('Mehendi')
  expect(within(checklist()).queryByText('Phone verified')).not.toBeInTheDocument() // no such field in the API
  expect(within(checklist()).getAllByText('none yet')).toHaveLength(4) // photo, services, portfolio, about: optional, never failing
  expect(within(checklist()).queryAllByText('missing')).toHaveLength(0)
})

it('the checklist flags a missing location and missing Aadhaar', async () => {
  db.artist = artist({ area_id: null, locality: null, pincode: null, kyc: null })
  renderSignedIn('/artists/a-1')
  await screen.findByRole('region', { name: 'KYC checklist' })
  expect(requiredItem('Location')).toHaveTextContent('missing')
  expect(requiredItem('Aadhaar on file')).toHaveTextContent('missing')
})

it('shows where the artist works, their experience and languages, with a map link for the pin', async () => {
  db.artist = artist({ address_line: '12 CMH Road', latitude: 12.97839, longitude: 77.64083, experience_years: 6, languages: ['Kannada', 'English'] })
  renderSignedIn('/artists/a-1')
  const profile = await screen.findByLabelText('Location and profile')
  const value = (term: string) => within(profile).getByText(term).nextElementSibling as HTMLElement
  expect(value('Locality')).toHaveTextContent('Indiranagar')
  expect(value('Pincode')).toHaveTextContent('560038')
  expect(value('Address')).toHaveTextContent('12 CMH Road')
  expect(value('Experience')).toHaveTextContent('6 years')
  expect(value('Languages')).toHaveTextContent('Kannada, English')
  expect(within(profile).getByRole('link', { name: /12\.97839, 77\.64083/ })).toHaveAttribute('href', 'https://www.openstreetmap.org/?mlat=12.97839&mlon=77.64083#map=17/12.97839/77.64083')
})

it('the approve dialog warns when the location is missing', async () => {
  db.artist = artist({ area_id: null, pincode: null, locality: null })
  const user = userEvent.setup()
  renderSignedIn('/artists/a-1')
  await user.click(await screen.findByRole('button', { name: 'Approve & publish' }))
  expect(await screen.findByRole('alertdialog')).toHaveTextContent('Their location (area and pincode) is missing')
  expect(within(screen.getByLabelText('Location and profile')).getByText('Pincode').nextElementSibling).toHaveTextContent('—')
})

it('removes a portfolio photo with an optional reason, after confirming', async () => {
  db.artist = artist({ status: 'approved', photos: [photo('p-1'), photo('p-2')] })
  const user = userEvent.setup()
  renderSignedIn('/artists/a-1')
  await user.click(await screen.findByRole('tab', { name: 'Portfolio (2)' }))
  await user.click(screen.getByRole('button', { name: 'Remove photo 2' }))
  const dialog = await screen.findByRole('dialog', { name: /Remove this photo/ })
  expect(calls.some((c) => c.method === 'DELETE')).toBe(false) // nothing is sent until confirmed
  await user.type(within(dialog).getByLabelText('Reason (optional)'), 'Shows another artist’s work')
  await user.click(within(dialog).getByRole('button', { name: 'Remove photo' }))
  expect(await screen.findByRole('tab', { name: 'Portfolio (1)' })).toBeInTheDocument()
  expect(calls).toContainEqual({ method: 'DELETE', path: '/admin/artists/a-1/photos/p-2', body: { reason: 'Shows another artist’s work' } })
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

it('keeps the photo and the dialog open when removing fails', async () => {
  db.artist = artist({ photos: [photo('p-1')] })
  db.overrides['/admin/artists/a-1/photos/p-1'] = () => json(409, { code: 'conflict', message: 'Photo is in use' })
  const user = userEvent.setup()
  renderSignedIn('/artists/a-1')
  await user.click(await screen.findByRole('tab', { name: 'Portfolio (1)' }))
  await user.click(screen.getByRole('button', { name: 'Remove photo 1' }))
  const dialog = await screen.findByRole('dialog', { name: /Remove this photo/ })
  await user.click(within(dialog).getByRole('button', { name: 'Remove photo' }))
  await waitFor(() => expect(calls).toContainEqual({ method: 'DELETE', path: '/admin/artists/a-1/photos/p-1', body: { reason: null } }))
  expect(await screen.findByText('Photo is in use')).toBeInTheDocument()
  expect(screen.getByRole('dialog', { name: /Remove this photo/ })).toBeInTheDocument()
  expect(screen.getByRole('tab', { name: 'Portfolio (1)', hidden: true })).toBeInTheDocument() // behind the open dialog
})
