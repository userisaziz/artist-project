import { parseQuery, withQuery } from '../../core/api/query-string';

it('builds a query, skipping empty values and encoding the rest', () => {
  expect(withQuery('/artists', { city: 'New Delhi', q: '', limit: 20, cursor: null, sort: undefined })).toBe('/artists?city=New%20Delhi&limit=20');
  expect(withQuery('/artists', {})).toBe('/artists');
});

it('repeats the key for an array, in order, skipping its empty entries', () => {
  const path = withQuery('/artists/a1/availability', { date: '2030-01-01', service_id: ['s1', '', 's2'] });
  expect(path).toBe('/artists/a1/availability?date=2030-01-01&service_id=s1&service_id=s2');
  expect(withQuery('/x', { ids: [] })).toBe('/x');
});

it('parses a query back, keeping every value of a repeated key', () => {
  const { path, query, all } = parseQuery('/artists/a1/availability?date=2030-01-01&service_id=s1&service_id=s2');
  expect(path).toBe('/artists/a1/availability');
  expect(query).toEqual({ date: '2030-01-01', service_id: 's2' });
  expect(all.service_id).toEqual(['s1', 's2']);
});
