import {
  codFunding,
  expected,
  onlyCashOwed,
  owedBesides,
  requestedAdvance,
  splitPayments,
  toggleLayout,
  wallets,
} from '@/features/store-owner/owner-bookings';
import type { OwnerBooking } from '@/features/store-owner/scan/scan-api';

const b = (over: Partial<OwnerBooking>) =>
  ({
    service_fee_payment_method: 'gcash',
    open_payment_references: [],
    parcels: [],
    payment_breakdown: { parcels: [], totals: { digital_due: '50.00' } },
    ...over,
  }) as unknown as OwnerBooking;
const ref = (status: string, method: string, expected_amount: string) =>
  ({ status, payment_method: method, expected_amount }) as never;

it('puts a booking with a submitted receipt in Ready and the rest in Waiting', () => {
  const ready = b({
    id: 1,
    open_payment_references: [ref('submitted', 'gcash', '25.00')],
  });
  const cash = b({
    id: 2,
    open_payment_references: [ref('cash_due', 'cash', '25.00')],
  });
  const waiting = b({ id: 3 });
  expect(splitPayments([ready, cash, waiting])).toEqual({
    ready: [ready],
    waiting: [cash, waiting],
  });
});

it('adds receipts in centavos, else everything the server says is still owed', () => {
  expect(
    expected(
      b({
        open_payment_references: [
          ref('submitted', 'gcash', '0.10'),
          ref('submitted', 'maya', '0.20'),
        ],
      }),
    ),
  ).toBe('0.30');
  const owed = [
    { payment_method: 'cash', amount: '25.00' },
    { payment_method: 'gcash', amount: '0.10' },
  ];
  expect(expected(b({ payment_outstanding: owed }))).toBe('25.10');
  expect(expected(b({}))).toBeNull();
});

it('names each method once, and calls a row cash only when no wallet is owed', () => {
  const owed = [
    { payment_method: 'maya', amount: '1.00' },
    { payment_method: 'cash', amount: '1.00' },
  ];
  expect(wallets(b({ payment_outstanding: owed }))).toEqual(['maya', 'cash']);
  expect(onlyCashOwed(b({ payment_outstanding: owed }))).toBe(false);
  expect(onlyCashOwed(b({ payment_outstanding: [owed[1]!] }))).toBe(true);
  expect(onlyCashOwed(b({}))).toBe(false);
});

it('lists what a ready booking owes beyond the receipts in hand', () => {
  const ready = b({
    open_payment_references: [ref('submitted', 'gcash', '650.00')],
    payment_outstanding: [
      { payment_method: 'gcash', amount: '650.00' },
      { payment_method: 'cash', amount: '25.00' },
    ],
  });
  expect(wallets(ready)).toEqual(['gcash']);
  expect(owedBesides(ready)).toEqual([
    { payment_method: 'cash', amount: '25.00' },
  ]);
});

it('totals the requested advance and the prefunded COD', () => {
  const booking = b({
    parcels: [
      { deferred_cod: { cod_amount: '400.00' } },
      { deferred_cod: { cod_amount: '250.00' } },
      {},
    ] as never,
    payment_breakdown: {
      parcels: [{ digital_cod_amount: '650.00' }, { digital_cod_amount: null }],
      totals: {},
    } as never,
  });
  expect(requestedAdvance(booking)).toBe('650.00');
  expect(codFunding(booking)).toBe('650.00');
});

it('keeps the toggle icons on the owner phone and stacks the tabs only at 200%', () => {
  expect(toggleLayout(360, 1)).toBe('icons');
  expect(toggleLayout(393, 1.15)).toBe('icons');
  expect(toggleLayout(320, 1)).toBe('plain');
  expect(toggleLayout(360, 1.3)).toBe('plain');
  expect(toggleLayout(360, 2)).toBe('stacked');
});
