import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { LocationCard } from '../../components/directory/LocationCard';

jest.mock('../../core/location/location', () => ({ ...jest.requireActual('../../core/location/location'), openLocationSettings: jest.fn() }));

const phone = { locating: false, locate: jest.fn(), error: null, blocked: false };

// On a narrow phone the two buttons beside the pin badge overflowed the card: their row must wrap.
it('lets the two location buttons wrap instead of overflowing the card', async () => {
  await render(<ThemeProvider><LocationCard phone={phone} onSearch={jest.fn()} /></ThemeProvider>);
  const row = screen.getByRole('button', { name: 'Search your area' }).parent;
  expect(StyleSheet.flatten(row?.props.style)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
  expect(screen.getByRole('button', { name: 'Use my location' })).toBeTruthy();
});
