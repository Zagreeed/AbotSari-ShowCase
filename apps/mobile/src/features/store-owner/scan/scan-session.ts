import { create } from 'zustand';
import type { Verification } from './scan-api';

/**
 * What one scanning session has to carry between screens, in memory only and never persisted.
 *
 * - The raw booking QR: accept and decline both have to send it again, and it is a credential, so
 *   it never goes into a route param, a log or AsyncStorage. A restarted app has lost it, and the
 *   screen asks for a fresh scan.
 * - Each verification the server returned. There is no endpoint to read one back, and it lives two
 *   minutes, so a lost one is simply scanned again.
 * - The parcels released in this session, per booking: "spaces freed" counts these and nothing else.
 */
type ScanSession = {
  bookingQr: Record<number, string>;
  verifications: Record<number, Verification>;
  released: Record<number, number[]>;
  keepBookingQr: (booking: number, qr: string) => void;
  /** Once the code is used up — accepted, declined or refused as spent — nothing should hold it. */
  forgetBookingQr: (booking: number) => void;
  keepVerification: (verification: Verification) => void;
  markReleased: (booking: number, parcel: number) => void;
};

export const useScanSession = create<ScanSession>((set) => ({
  bookingQr: {},
  verifications: {},
  released: {},
  keepBookingQr: (booking, qr) =>
    set((s) => ({ bookingQr: { ...s.bookingQr, [booking]: qr } })),
  forgetBookingQr: (booking) =>
    set((s) => {
      const { [booking]: _spent, ...rest } = s.bookingQr;
      return { bookingQr: rest };
    }),
  keepVerification: (verification) =>
    set((s) => ({
      verifications: { ...s.verifications, [verification.id]: verification },
    })),
  markReleased: (booking, parcel) =>
    set((s) => {
      const done = s.released[booking] ?? [];
      return done.includes(parcel)
        ? s
        : { released: { ...s.released, [booking]: [...done, parcel] } };
    }),
}));
