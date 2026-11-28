import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { BackHeader } from '../../components/common/BackHeader';
import { roleHome } from '../../utils/common/role-home';

const mockRouter = { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
let mockPathname = '/artist/booking/b-1';
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, usePathname: () => mockPathname }));

const pressBack = async () => {
  await render(<ThemeProvider><BackHeader title="Booking" /></ThemeProvider>);
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
};

beforeEach(() => {
  jest.clearAllMocks();
  mockRouter.canGoBack.mockReturnValue(true);
});

it('goes back when there is a screen behind', async () => {
  await pressBack();
  expect(mockRouter.back).toHaveBeenCalled();
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

it('opened cold on an artist screen, lands on the artist’s home', async () => {
  mockRouter.canGoBack.mockReturnValue(false);
  mockPathname = '/artist/booking/b-1';
  await pressBack();
  expect(mockRouter.back).not.toHaveBeenCalled();
  expect(mockRouter.replace).toHaveBeenCalledWith('/artist/home');
});

it('opened cold anywhere else, lands on the customer’s home', async () => {
  mockRouter.canGoBack.mockReturnValue(false);
  mockPathname = '/customer/booking/b-1';
  await pressBack();
  expect(mockRouter.replace).toHaveBeenCalledWith('/customer/home');
});

it('tells artist paths from customer ones that only start alike', () => {
  expect(roleHome('/artist')).toBe('/artist/home');
  expect(roleHome('/artists-near-me')).toBe('/customer/home');
});
