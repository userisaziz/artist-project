import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { DetailFieldsForm } from '../../components/catalog/DetailFieldsForm';
import type { FieldDef } from '../../types/catalog/catalog';
import type { FieldValues } from '../../utils/catalog/fields';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const base = { scope: 'booking' as const, min: null, max: null, unit: null, help: null };
const OCCASION: FieldDef = { ...base, key: 'occasion', label: 'Occasion', type: 'select', required: true, options: ['Wedding', 'Engagement', 'Haldi', 'Reception'] };
const VENUE: FieldDef = { ...base, key: 'indoor', label: 'Indoor venue', type: 'boolean', required: false, options: [] };
const DAYS: FieldDef = { ...base, key: 'days', label: 'Functions', type: 'multi_select', required: false, options: ['Haldi', 'Mehendi', 'Sangeet'] };

const onChange = jest.fn();
function Form({ fields }: { fields: FieldDef[] }) {
  const [values, setValues] = useState<FieldValues>({});
  return <ThemeProvider><DetailFieldsForm fields={fields} values={values} onChange={(v) => { setValues(v); onChange(v); }} /></ThemeProvider>;
}
beforeEach(() => onChange.mockReset());

it('shows a choice question as a select field, not a row of chips, and picks from a sheet', async () => {
  await render(<Form fields={[OCCASION]} />);
  expect(screen.queryByRole('checkbox', { name: 'Wedding' })).toBeNull(); // no chip wall
  await fireEvent.press(screen.getByRole('button', { name: 'Occasion, not chosen' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Haldi' }));

  expect(onChange).toHaveBeenLastCalledWith({ occasion: 'Haldi' });
  expect(screen.getByRole('button', { name: 'Occasion, Haldi' })).toBeTruthy();
  expect(screen.queryByText('Not specified')).toBeNull(); // a required question can't be cleared
});

it('answers Yes or No, and an optional answer can be cleared again', async () => {
  await render(<Form fields={[VENUE]} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Indoor venue (optional), not chosen' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Yes' }));
  expect(onChange).toHaveBeenLastCalledWith({ indoor: true });

  await fireEvent.press(screen.getByRole('button', { name: 'Indoor venue (optional), Yes' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Not specified' }));
  expect(onChange).toHaveBeenLastCalledWith({ indoor: undefined });
});

it('ticks several answers in a sheet and shows them joined in the field', async () => {
  await render(<Form fields={[DAYS]} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Functions (optional), not chosen' }));
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Haldi' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Sangeet' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));

  expect(onChange).toHaveBeenLastCalledWith({ days: ['Haldi', 'Sangeet'] });
  expect(screen.getByRole('button', { name: 'Functions (optional), Haldi, Sangeet' })).toBeTruthy();
});
