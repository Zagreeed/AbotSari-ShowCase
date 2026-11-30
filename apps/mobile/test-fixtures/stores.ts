import type { Coordinate, StorePreview } from '@/features/discovery/types';

/** Test-only listings shaped like `storePreview()` output. The app ships no fixed stores. */
export const FIXTURE_CENTER: Coordinate = [121.062, 14.616];

const cod = (maxDeferred: number): NonNullable<StorePreview['cod']> => ({
  digital_prefunding_enabled: true,
  supported_digital_providers: ['gcash', 'maya'],
  effective_conversion_rate: '2.00',
  max_digital_cod_amount: '100000.00',
  mixed_funding_enabled: true,
  deferred_cod_enabled: true,
  max_deferred_cod_amount: maxDeferred.toFixed(2),
  deferred_cod_premium_rate: '3.00',
});

const week = (opens: string, closes: string) =>
  [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
    weekday,
    is_closed: false,
    opens_at: opens,
    closes_at: closes,
  }));

export const fixtureStores: readonly StorePreview[] = [
  {
    id: 'aling-nena',
    name: 'Aling Nena’s Sari-Sari Store',
    shortName: 'Aling Nena’s Store',
    coordinate: [121.0631, 14.6164],
    availability: 'Available',
    address: '123 Mabini St., Brgy. San Roque, Quezon City',
    rating: 4.8,
    reviews: 124,
    fee: 25,
    mediumFee: 35,
    hours: '6:00 AM–10:00 PM',
    operatingHours: week('06:00:00', '22:00:00'),
    area: 'Quezon City',
    bookingTypes: ['walk_in', 'pre_scheduled', 'on_demand'],
    hasPhoto: false,
    deferredCod: 1500,
    paymentMethods: ['cash', 'gcash', 'maya'],
    cod: cod(1500),
  },
  {
    id: 'mang-jo',
    name: 'Mang Jo’s Sari-Sari Store',
    shortName: 'Mang Jo’s Store',
    coordinate: [121.0597, 14.6138],
    availability: 'Available',
    address: '45 15th Avenue, Quezon City',
    rating: 4.6,
    reviews: 82,
    fee: 25,
    mediumFee: 35,
    hours: '7:00 AM–9:00 PM',
    operatingHours: week('07:00:00', '21:00:00'),
    area: 'Quezon City',
    bookingTypes: ['walk_in', 'pre_scheduled', 'on_demand'],
    hasPhoto: false,
    deferredCod: 1000,
    paymentMethods: ['cash', 'gcash', 'maya'],
    cod: cod(1000),
  },
  {
    id: 'tita-rosa',
    name: 'Tita Rosa’s Sari-Sari Store',
    shortName: 'Tita Rosa’s Store',
    coordinate: [121.0643, 14.6188],
    availability: 'Unavailable',
    address: '18 P. Tuazon Boulevard, Quezon City',
    rating: 4.7,
    reviews: 63,
    fee: 30,
    mediumFee: 40,
    hours: '6:00 AM–8:00 PM',
    operatingHours: week('06:00:00', '20:00:00'),
    area: 'Quezon City',
    bookingTypes: ['walk_in', 'pre_scheduled', 'on_demand'],
    hasPhoto: false,
    deferredCod: 1000,
    paymentMethods: ['cash', 'gcash', 'maya'],
    cod: cod(1000),
  },
];
