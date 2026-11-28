import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { ChatHeader } from '../../components/chat/ChatHeader';
import { conversationFixture } from '../../mocks/chat/chat';

const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

const conversation = conversationFixture({ counterpart: { id: 'a1', name: 'Ayesha Mehendi Art', photo_url: null } });

beforeEach(() => {
  Object.values(mockRouter).forEach((fn) => fn.mockClear());
  mockRouter.canGoBack.mockReturnValue(true);
});

it('a customer opens the artist and the booking from the header', async () => {
  await render(<ThemeProvider><ChatHeader conversation={conversation} side="customer" /></ThemeProvider>);

  await fireEvent.press(screen.getByRole('button', { name: 'Ayesha Mehendi Art. Open their page' }));
  expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/customer/artist/[id]', params: { id: 'a1' } });
  await fireEvent.press(screen.getByRole('button', { name: /Open the booking$/ }));
  expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/customer/booking/[id]', params: { id: 'b1' } });
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(mockRouter.back).toHaveBeenCalled();
});

it('opened with nothing behind it (a push), Back goes home instead of nowhere', async () => {
  mockRouter.canGoBack.mockReturnValue(false);
  await render(<ThemeProvider><ChatHeader conversation={conversation} side="customer" /></ThemeProvider>);

  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(mockRouter.back).not.toHaveBeenCalled();
  expect(mockRouter.replace).toHaveBeenCalledWith('/customer/home');
});

it('while the conversation loads, the name is not a link', async () => {
  await render(<ThemeProvider><ChatHeader conversation={undefined} side="customer" /></ThemeProvider>);

  expect(screen.queryByRole('button', { name: /Open their page/ })).toBeNull();
});
