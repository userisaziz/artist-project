import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { ExpoRoot } from 'expo-router';
import { getMockContext } from 'expo-router/build/testing-library/mock-config';
import { ThemeProvider } from '../../core/theme/theme-provider';
import * as CustomerTabs from '../../../app/customer/(tabs)/_layout';

jest.mock('expo-linking', () => ({
  ...jest.requireActual('expo-linking'),
  createURL: (path: string) => `artcircle://${path}`,
  resolveScheme: () => 'artcircle',
  addEventListener: () => ({ remove() {} }),
}));
let mockUnread: { data?: number; isError?: boolean };
jest.mock('../../hooks/notifications/notifications', () => ({ useUnreadCount: () => mockUnread }));

const Screen = () => <Text>tab</Text>;
const renderTabs = () => {
  process.env.EXPO_ROUTER_IMPORT_MODE = 'sync';
  const routes = Object.fromEntries(['home', 'explore', 'feed', 'shop', 'profile', 'bookings'].map((n) => [`customer/(tabs)/${n}`, Screen]));
  return render(
    <ThemeProvider>
      <ExpoRoot context={getMockContext({ ...routes, 'customer/(tabs)/_layout': CustomerTabs })} location="/customer/home" />
    </ThemeProvider>,
  );
};

it('badges the Profile tab with the unread notification count', async () => {
  mockUnread = { data: 3 };
  await renderTabs();
  expect(await screen.findByLabelText('Profile tab, 3 new')).toBeTruthy();
  expect(screen.getByText('3')).toBeTruthy();
});

it('shows no badge when the count is zero or could not be loaded', async () => {
  mockUnread = { data: undefined, isError: true };
  await renderTabs();
  expect(await screen.findByLabelText('Profile tab')).toBeTruthy();
  expect(screen.queryByLabelText(/Profile tab, \d+ new/)).toBeNull();
});
