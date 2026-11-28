import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { installFakeBackend } from '@/test/fake-backend'
import { renderSignedIn } from '@/test/render-app'

beforeEach(() => {
  installFakeBackend()
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => vi.unstubAllGlobals())

it('an unknown console URL says the page wasn’t found instead of redirecting', async () => {
  const user = userEvent.setup()
  renderSignedIn('/bookingz/42')
  expect(await screen.findByRole('heading', { name: 'Page not found' }, { timeout: 4000 })).toBeInTheDocument()
  expect(screen.getByText('/bookingz/42')).toBeInTheDocument()
  expect(window.location.pathname).toBe('/bookingz/42')

  await user.click(screen.getByRole('link', { name: 'Go to Overview' }))
  expect(window.location.pathname).toBe('/overview')
})

it('the root still lands on Overview', async () => {
  renderSignedIn('/')
  await vi.waitFor(() => expect(window.location.pathname).toBe('/overview'), { timeout: 4000 })
  expect(screen.queryByRole('heading', { name: 'Page not found' })).not.toBeInTheDocument()
})
