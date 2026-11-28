import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { ApiError } from '../../core/api/types';
import ProfileStep from '../../../app/artist/onboarding/profile';

jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), dismissTo: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../context/artist-onboarding/flow-context', () => ({ useArtistFlow: () => ({ editing: false, cancelEditing: jest.fn() }) }));
jest.mock('../../hooks/artist-onboarding/artist-onboarding', () => ({
  useArtistProfile: () => ({ data: undefined }),
  useSaveProfile: () => ({ isPending: false, mutateAsync: jest.fn() }),
  useReopenProfile: () => ({ isPending: false, mutateAsync: jest.fn() }),
  useUploadPhoto: () => ({ isPending: false, mutateAsync: jest.fn() }),
}));
type CatalogState = { data?: unknown; isPending: boolean; isError: boolean; error?: unknown; refetch?: () => void };
let mockCategories: CatalogState;
let mockCities: CatalogState;
jest.mock('../../hooks/catalog/catalog', () => ({ useCategories: () => mockCategories, useCities: () => mockCities }));

let client: QueryClient;
const wrap = () => render(<QueryClientProvider client={client}><ThemeProvider><ProfileStep /></ThemeProvider></QueryClientProvider>);
beforeEach(() => { client = new QueryClient(); });
afterEach(() => client.clear());

it('shows placeholders for the categories and cities while the catalog loads, then the chips', async () => {
  mockCategories = { isPending: true, isError: false };
  mockCities = { isPending: true, isError: false };
  const view = await wrap();
  expect(screen.getByLabelText('Loading categories')).toBeTruthy();
  expect(screen.getByLabelText('Loading cities')).toBeTruthy();

  mockCategories = { data: [{ id: 1, name: 'Bridal' }], isPending: false, isError: false };
  mockCities = { data: ['Mumbai'], isPending: false, isError: false };
  await view.rerender(<QueryClientProvider client={client}><ThemeProvider><ProfileStep /></ThemeProvider></QueryClientProvider>);
  expect(screen.queryByLabelText('Loading categories')).toBeNull();
  expect(screen.getByRole('checkbox', { name: 'Bridal' })).toBeTruthy();
});

it('a failed category list says why and retries', async () => {
  const refetch = jest.fn();
  mockCategories = { isPending: false, isError: true, error: new ApiError('network_error', 'Network unreachable. Check your connection.', 0), refetch };
  mockCities = { data: ['Mumbai'], isPending: false, isError: false };
  await wrap();

  expect(screen.getByText('Network unreachable. Check your connection.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(refetch).toHaveBeenCalled();
});
