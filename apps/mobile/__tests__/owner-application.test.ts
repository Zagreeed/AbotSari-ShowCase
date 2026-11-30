import { longestWord, resolve } from '../scripts/measure-text';
import {
  codSummary,
  creditNoun,
  docsPerRow,
  documentLabel,
  homeStateFor,
  needsSetup,
  nextStep,
  paperStates,
  paySummary,
  progress,
  requiredTypes,
  setupValues,
  stampTime,
  weekLine,
  WIDEST_LABEL_WORD,
  type Application,
  type Settings,
} from '@/features/store-owner/application';

const app = (over: Partial<Application> = {}) =>
  ({
    status: 'draft',
    required_document_types: [
      'business_permit',
      'government_id',
      'barangay_clearance',
      'store_photo',
    ],
    missing_document_types: ['business_permit', 'barangay_clearance'],
    allowed_actions: ['update', 'upload_document', 'delete_document', 'submit'],
    ...over,
  }) as Application;

it('maps each application status to its Home, and a 404 to the pitch', () => {
  expect(homeStateFor(null)).toBe('unregistered');
  expect(homeStateFor(app())).toBe('draft');
  expect(homeStateFor(app({ status: 'pending_review' }))).toBe('under-review');
  expect(homeStateFor(app({ status: 'changes_requested' }))).toBe('correction');
  expect(homeStateFor(app({ status: 'rejected' }))).toBe('not-approved');
  expect(homeStateFor(app({ status: 'approved' }))).toBe('approved');
  // No design exists for these: nothing is guessed about them, and each is reported.
  const warned = jest.spyOn(console, 'warn').mockImplementation(() => {});
  expect(homeStateFor(app({ status: 'inactive' }))).toBe('unknown');
  expect(homeStateFor(app({ status: 'something_new' }))).toBe('unknown');
  expect(warned).toHaveBeenCalledTimes(2);
  warned.mockRestore();
});

it('counts documents from the server lists and continues at the first gap', () => {
  expect(progress(app())).toEqual({ added: 2, total: 4 });
  expect(nextStep(app())).toBe('documents');
  expect(nextStep(app({ missing_document_types: [] }))).toBe('review');
});

it('lists documents in the order the owner gathers them, two review tiles a row only where the labels fit', () => {
  const types = requiredTypes(
    app({
      required_document_types: [
        'business_permit',
        'tax_certificate',
        'government_id',
        'barangay_clearance',
        'store_photo',
      ],
    }),
  );
  expect(types).toEqual([
    'government_id',
    'store_photo',
    'barangay_clearance',
    'business_permit',
    'tax_certificate',
  ]);
  const [size, weight] = resolve('font-jakarta-semibold text-metadata');
  const widest = Math.max(
    ...types.map((type) => longestWord(documentLabel(type), size, weight)),
  );
  expect(widest).toBeLessThanOrEqual(WIDEST_LABEL_WORD);
  expect(docsPerRow(360, 1)).toBe(2);
  expect(docsPerRow(393, 1.15)).toBe(2); // the owner's phone at Large text
  expect(docsPerRow(360, 1.15)).toBe(1);
  expect(docsPerRow(393, 1.3)).toBe(1);
});

it('names one credit in the singular', () => {
  expect(creditNoun(1)).toBe('free parcel credit');
  expect(creditNoun(12)).toBe('free parcel credits');
  expect(creditNoun(5, true)).toBe('welcome parcel credits');
});

it('stamps a time on the Philippine clock', () => {
  expect(stampTime('2026-09-28T02:30:00Z')).toBe('28 Sep, 10:30 AM');
});

const settings = (over: Partial<Settings> = {}) =>
  ({
    operating_hours: [],
    max_parcel_capacity: 20,
    small_parcel_fee: '20.00',
    medium_parcel_fee: '30.00',
    payment_methods: [
      { method: 'cash', is_enabled: true },
      { method: 'gcash', is_enabled: false },
      { method: 'maya', is_enabled: true },
    ],
    ...over,
  }) as unknown as Settings;

it('shows saved setup values and says Not set for hours never saved', () => {
  expect(setupValues(settings())).toEqual({
    hours: 'Not set',
    capacity: '20 total spaces',
    payments: 'Cash, Maya',
    fees: 'Small ₱20.00, Medium ₱30.00',
    cod: 'Off',
  });
  expect(
    setupValues(
      settings({
        deferred_cod_enabled: true,
        digital_cod_prefunding_enabled: true,
      }),
    ).cod,
  ).toBe('Deferred COD, Prepay online');
  expect(needsSetup(settings())).toBe(true);
  const day = (weekday: number, closed = false) => ({
    weekday,
    is_closed: closed,
    opens_at: closed ? null : '08:00',
    closes_at: closed ? null : '20:00',
  });
  const week = [1, 2, 3, 4, 5, 6].map((d) => day(d)).concat(day(7, true));
  expect(setupValues(settings({ operating_hours: week })).hours).toBe(
    '8 AM to 8 PM',
  );
  // Saved hours alone do not finish setup: only opening the store does.
  expect(needsSetup(settings({ operating_hours: week }))).toBe(true);
  expect(
    needsSetup(settings({ setup_completed_at: '2026-10-13T09:00:00+08:00' })),
  ).toBe(false);
  expect(
    setupValues(
      settings({
        operating_hours: [day(1), { ...day(2), closes_at: '18:00' }],
      }),
    ).hours,
  ).toBe('Varies by day');
});

it('pegs a paper only once the server has it, red when rejected, faded while it uploads', () => {
  const doc = (type: string, review_status = 'pending') =>
    ({ document_type: type, review_status }) as never;
  const a = app({
    documents: [doc('government_id'), doc('barangay_clearance', 'rejected')],
  });
  // Gathering order: ID, storefront, clearance, permit.
  expect(paperStates(a)).toEqual(['ok', 'gone', 'bad', 'gone']);
  expect(paperStates(a, { business_permit: true })).toEqual([
    'ok',
    'gone',
    'bad',
    'up',
  ]);
});

it('sums up the week, the ways to pay and the COD services in words', () => {
  const week = (open: number[]) =>
    [0, 1, 2, 3, 4, 5, 6].map((i) => open.includes(i));
  expect(weekLine(week([0, 1, 2, 3, 4, 5]))).toEqual({
    lead: 'Open ',
    em: '6 days',
    after: ' a week',
    sub: 'Closed Sunday',
  });
  expect(weekLine(week([0, 1, 2, 3]))).toMatchObject({ sub: 'Closed 3 days' });
  expect(weekLine(week([0, 1, 2, 3, 4]))).toMatchObject({
    sub: 'Closed Saturday and Sunday',
  });
  expect(weekLine(week([]))).toMatchObject({ lead: 'Closed every day' });
  expect(weekLine(week([0, 1, 2, 3, 4, 5, 6]))).toMatchObject({
    lead: 'Open every day',
  });
  expect(paySummary(['Cash', 'GCash'])).toMatchObject({
    em: '2 ways',
    sub: 'Cash and GCash',
  });
  expect(paySummary([])).toMatchObject({ lead: 'No way to pay yet' });
  expect(codSummary(true, true)).toMatchObject({ em: 'both' });
  expect(codSummary(false, true)).toMatchObject({
    em: '1',
    sub: 'Prepay online',
  });
  expect(codSummary(false, false)).toMatchObject({ em: 'off' });
});
