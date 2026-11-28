import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ExpoRoot } from 'expo-router';
// The context builder only: expo-router/testing-library's entry also swaps Reanimated for a mock without
// useReducedMotion, which every AppButton reads.
import { getMockContext } from 'expo-router/build/testing-library/mock-config';
import type { ComponentType } from 'react';
import { ThemeProvider } from '../../core/theme/theme-provider';
import * as AuthLayout from '../../../app/(auth)/_layout';
import * as ArtistOnboardingLayout from '../../../app/artist/onboarding/_layout';

jest.mock('expo-linking', () => ({
  ...jest.requireActual('expo-linking'),
  createURL: (path: string) => `artcircle://${path}`,
  resolveScheme: () => 'artcircle',
  addEventListener: () => ({ remove() {} }),
}));

type Routes = Record<string, ComponentType | Record<string, unknown>>;
/** The real router over an in-memory app/ folder, so each layout's ErrorBoundary export is wired as in the app. */
const renderApp = (routes: Routes, initialUrl: string) => {
  process.env.EXPO_ROUTER_IMPORT_MODE = 'sync';
  return render(<ThemeProvider><ExpoRoot context={getMockContext(routes)} location={initialUrl} /></ThemeProvider>);
};

let failing = true;
function Flaky() {
  if (failing) throw new Error('screen blew up');
  return <Text>Back to normal</Text>;
}
const Home = () => <Text>Home screen</Text>;

beforeEach(() => {
  failing = true;
  jest.spyOn(console, 'error').mockImplementation(() => {}); // React logs the caught render error
});
afterEach(() => { jest.restoreAllMocks(); });

it('a crash inside the (auth) group shows that group’s boundary, and Try again re-renders it', async () => {
  await renderApp({ index: Home, '(auth)/_layout': AuthLayout, '(auth)/welcome': Flaky }, '/welcome');

  expect(await screen.findByText('Something went wrong')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Go home' })).toBeTruthy();

  failing = false;
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Back to normal')).toBeTruthy();
});

it('Go home leaves the broken area for the start', async () => {
  await renderApp({ index: Home, 'artist/onboarding/_layout': ArtistOnboardingLayout, 'artist/onboarding/identity': Flaky }, '/artist/onboarding/identity');
  expect(await screen.findByText('Something went wrong')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Go home' }));

  expect(await screen.findByText('Home screen')).toBeTruthy();
  expect(screen.queryByText('Something went wrong')).toBeNull();
});
