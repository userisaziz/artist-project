import { quantityOf, serviceDuration, servicePrice } from '@/lib/format'

it('prices a package flat and a per-unit service per unit, with its minimum', () => {
  expect(servicePrice({ price_paise: 550000, pricing_unit: 'package', quantity_unit: null, min_quantity: 1 })).toBe('₹5,500')
  expect(servicePrice({ price_paise: 50000, pricing_unit: 'per_unit', quantity_unit: 'piece', min_quantity: 10 })).toBe('₹500 / piece · min 10')
  expect(servicePrice({ price_paise: 30000, pricing_unit: 'per_unit', quantity_unit: 'person', min_quantity: 1 })).toBe('₹300 / person')
  expect(servicePrice({ price_paise: 30000, pricing_unit: 'per_unit', quantity_unit: null, min_quantity: 1 })).toBe('₹300 / unit')
})

it('times a per-unit service per unit only when its duration is for each unit', () => {
  expect(serviceDuration({ duration_minutes: 40, pricing_unit: 'per_unit', quantity_unit: 'person', duration_per_unit: true })).toBe('40 min per person')
  expect(serviceDuration({ duration_minutes: 40, pricing_unit: 'per_unit', quantity_unit: 'box', duration_per_unit: false })).toBe('40 min')
  expect(serviceDuration({ duration_minutes: 180, pricing_unit: 'package', quantity_unit: null, duration_per_unit: false })).toBe('3 hr')
  expect(serviceDuration({ duration_minutes: 90, quantity_unit: null })).toBe('1 hr 30 min') // a row from before pricing units
})

it('reads a quantity in its unit', () => {
  expect(quantityOf(1, 'person')).toBe('1 person')
  expect(quantityOf(12, 'box')).toBe('12 boxes')
  expect(quantityOf(3, null)).toBe('3')
})
