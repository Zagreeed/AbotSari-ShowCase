// QR Ph (EMVCo merchant-presented) payload for a store's GCash/Maya number.
//
// ponytail: the tag layout below is assembled from public QR Ph write-ups, not from a BSP
// specification we hold, and published sources disagree on the merchant-account tag
// (26 + "PH.INSTAPAY.ME" vs 28 + "com.p2pqrpay"). It has NOT been scanned by a real GCash
// app. That is why `QR_PH_ENABLED` is false: the account number and its copy action are the
// shipping payment path, and this only ever becomes an accelerator on top of them.
// Upgrade path, in preference order:
//   1. Owner-uploaded QR. `payment_receiver_snapshots.private_qr_file_id` and
//      GET /bookings/{id}/payment-qr/{provider} already exist, and the mobile side already
//      renders that stream. Only AcceptBooking::snapshotReceivers()'s hardcoded
//      `'private_qr_file_id' => null` and a missing owner-settings upload are in the way.
//      That QR is the owner's real one, so it cannot be wrong.
//   2. Failing that, scan the payload below with GCash once and flip the flag.
export const QR_PH_ENABLED = false;

const AID = 'PH.INSTAPAY.ME';
const PROXY_MSISDN = 'MSISDN';
const CURRENCY_PHP = '608';
const COUNTRY_PH = 'PH';

/** EMVCo TLV: two-digit tag, two-digit length, value. Length counts characters. */
const tlv = (tag: string, value: string) =>
  `${tag}${String(value.length).padStart(2, '0')}${value}`;

/**
 * CRC-16/CCITT-FALSE: poly 0x1021, init 0xFFFF, no reflection, no final xor.
 * Computed over the whole payload INCLUDING the "6304" tag-and-length prefix.
 */
export const crc16 = (input: string) => {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
};

/**
 * `09171234567` / `+639171234567` / `639171234567` -> `+639171234567`.
 * Returns null for anything that is not a Philippine mobile number, because a QR built from
 * a number we could not confidently normalise would send money to the wrong place.
 */
export const normalisePhMobile = (raw: string) => {
  const digits = raw.replace(/[^\d]/g, '');
  const local = digits.startsWith('63')
    ? digits.slice(2)
    : digits.startsWith('0')
      ? digits.slice(1)
      : digits;
  return /^9\d{9}$/.test(local) ? `+63${local}` : null;
};

/**
 * Builds the payload string to render as a QR, or null when it cannot be built safely.
 * `merchantName` is what the payer's wallet shows as the recipient; the backend has no
 * account-holder-name field, so callers pass the store name.
 */
export const buildQrPh = (
  accountIdentifier: string,
  merchantName: string,
  merchantCity: string,
) => {
  const proxy = normalisePhMobile(accountIdentifier);
  if (!proxy) return null;
  const body =
    tlv('00', '01') +
    tlv('01', '11') +
    tlv(
      '26',
      tlv('00', AID) + tlv('01', PROXY_MSISDN) + tlv('02', proxy.slice(1)),
    ) +
    tlv('53', CURRENCY_PHP) +
    tlv('58', COUNTRY_PH) +
    tlv('59', (merchantName || 'STORE').slice(0, 25)) +
    tlv('60', (merchantCity || 'PH').slice(0, 15));
  const unchecked = `${body}6304`;
  return `${unchecked}${crc16(unchecked)}`;
};
