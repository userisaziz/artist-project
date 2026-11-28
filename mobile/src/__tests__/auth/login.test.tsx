import { Text } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { transport } from '../../core/api/client';
import { FormScreen } from '../../components/common/FormScreen';
import LoginScreen from '../../../app/(auth)/login';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, canGoBack: () => true, back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const send = jest.spyOn(transport, 'request');
let client: QueryClient;
const wrap = () => render(<QueryClientProvider client={client}><ThemeProvider><LoginScreen /></ThemeProvider></QueryClientProvider>);
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  send.mockReset();
  mockPush.mockReset();
});
afterEach(() => client.clear());
afterAll(() => send.mockRestore());

it('claims no step count, since a returning number skips the sign-up screens', async () => {
  await wrap();
  expect(screen.queryByLabelText(/^Step \d of \d$/)).toBeNull();
});

it('a form with a known length still shows its progress', async () => {
  await render(<ThemeProvider><FormScreen step={2} steps={4}><Text>Body</Text></FormScreen></ThemeProvider>);
  expect(screen.getByLabelText('Step 2 of 4')).toBeTruthy();
});

it('sends the code and opens Verify', async () => {
  send.mockResolvedValue({ status: 204, json: null });
  await wrap();
  await fireEvent.changeText(screen.getByPlaceholderText('98450 67890'), '9845067890');
  await fireEvent.press(screen.getByRole('button', { name: 'Send code' }));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: '/otp', params: { phone: '+919845067890' } }));
});

it('explains a rate-limited request', async () => {
  send.mockResolvedValue({ status: 429, json: { code: 'rate_limited', message: 'Too many requests' } });
  await wrap();
  await fireEvent.changeText(screen.getByPlaceholderText('98450 67890'), '9845067890');
  await fireEvent.press(screen.getByRole('button', { name: 'Send code' }));
  expect(await screen.findByText('Please wait before requesting another code')).toBeTruthy();
});
