import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { CustomServiceSheet } from '../../components/artist-services/CustomServiceSheet';
import type { CatalogCategory } from '../../types/catalog/catalog';
import { ApiError } from '../../core/api/types';
import { customServiceFixture } from '../../mocks/artist-onboarding/artist-onboarding';

const tree: CatalogCategory[] = [
  { id: 1, slug: 'mehendi', name: 'Mehendi', subcategories: [{ id: 101, slug: 'mehendi-bridal', name: 'Bridal', services: [], fulfilment: 'appointment' as const, default_unit: null, fields: [] }], fulfilment: 'appointment' as const, default_unit: null, fields: [] },
  { id: 2, slug: 'photography', name: 'Photography', subcategories: [], fulfilment: 'appointment' as const, default_unit: null, fields: [] },
];

const METRICS = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

async function renderSheet(onSubmit: jest.Mock = jest.fn(async () => {})) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider><CustomServiceSheet categories={tree} onClose={jest.fn()} onSubmit={onSubmit} /></ThemeProvider>
    </SafeAreaProvider>,
  );
  return onSubmit;
}

async function fillService() {
  await fireEvent.changeText(screen.getByLabelText('Service name'), 'Couple portrait session');
  await fireEvent.changeText(screen.getByLabelText('Price (₹)'), '4000');
  await fireEvent.changeText(screen.getByLabelText('Duration (minutes)'), '120');
}

it('suggests a new subcategory under the picked category instead of an existing one', async () => {
  const onSubmit = await renderSheet();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Mehendi' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: '+ Suggest a new one' }));
  expect(screen.getByText(/Only you see it until we add it to the catalog/)).toBeTruthy();

  await fillService();
  await fireEvent.press(screen.getByRole('button', { name: 'Send for review' }));
  expect(await screen.findByText('Name the subcategory you’d like us to add.')).toBeTruthy();
  expect(onSubmit).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByLabelText('New subcategory'), ' Couple portrait ');
  await fireEvent.press(screen.getByRole('button', { name: 'Send for review' }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
    suggested_subcategory: { parent_id: 1, name: 'Couple portrait' },
    name: 'Couple portrait session', price_paise: 400000, duration_minutes: 120, description: null,
    pricing_unit: 'package', quantity_unit: null, min_quantity: 1, duration_per_unit: false,
    included_items: [], addons: [],
  }));
});

it('prices per person and times it per person by default; a box is made in one go', async () => {
  const onSubmit = await renderSheet();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Mehendi' }));
  await fillService();
  expect(screen.queryByRole('switch', { name: /Takes this long for each/ })).toBeNull(); // a package is timed once

  await fireEvent.press(screen.getByRole('tab', { name: 'Per unit' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Box' }));
  expect(screen.getByRole('switch', { name: 'Takes this long for each box' }).props.value).toBe(false);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Person' }));
  expect(screen.getByRole('switch', { name: 'Takes this long for each person' }).props.value).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Send for review' }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
    subcategory_id: 101, pricing_unit: 'per_unit', quantity_unit: 'person', min_quantity: 1, duration_per_unit: true,
  })));
});

it('editing starts from the service’s own timing and sends the change', async () => {
  const onSubmit = jest.fn(async () => {});
  const service = { ...customServiceFixture, subcategory_id: 101, pricing_unit: 'per_unit' as const, quantity_unit: 'person' as const, min_quantity: 2, duration_per_unit: false };
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider><CustomServiceSheet categories={tree} service={service} onClose={jest.fn()} onSubmit={onSubmit} /></ThemeProvider>
    </SafeAreaProvider>,
  );
  const toggle = screen.getByRole('switch', { name: 'Takes this long for each person' });
  expect(toggle.props.value).toBe(false); // not the default for a person: the service's own setting
  await fireEvent(toggle, 'valueChange', true);
  await fireEvent.press(screen.getByRole('button', { name: 'Send for review' }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ pricing_unit: 'per_unit', min_quantity: 2, duration_per_unit: true })));
});

it('shows the server’s refusal and keeps the sheet', async () => {
  const onSubmit = jest.fn(async () => { throw new ApiError('validation_error', 'Duration is too long for one person', 422); });
  await renderSheet(onSubmit);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Mehendi' }));
  await fillService();
  await fireEvent.press(screen.getByRole('button', { name: 'Send for review' }));
  expect(await screen.findByText('Duration is too long for one person')).toBeTruthy();
});

it('a category with no subcategories yet goes straight to suggesting one', async () => {
  await renderSheet();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Photography' }));
  expect(screen.getByLabelText('New subcategory')).toBeTruthy();
});
