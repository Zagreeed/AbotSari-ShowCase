import {
  QR_PH_ENABLED,
  buildQrPh,
  crc16,
  normalisePhMobile,
} from '@/features/booking/qrph';

describe('QR Ph payload', () => {
  it('normalises every accepted Philippine mobile spelling to +63', () => {
    expect(normalisePhMobile('09171234567')).toBe('+639171234567');
    expect(normalisePhMobile('+639171234567')).toBe('+639171234567');
    expect(normalisePhMobile('639171234567')).toBe('+639171234567');
    expect(normalisePhMobile('0917 123 4567')).toBe('+639171234567');
  });

  it('refuses to encode anything it cannot confidently normalise', () => {
    // A wrong payload sends money to the wrong account, so "unsure" must mean "no QR".
    expect(normalisePhMobile('0817 123 4567')).toBeNull(); // not a 9xx mobile prefix
    expect(normalisePhMobile('091712345')).toBeNull(); // too short
    expect(normalisePhMobile('091712345678')).toBeNull(); // too long
    expect(normalisePhMobile('')).toBeNull();
    expect(buildQrPh('not-a-number', 'Aling Nena Store', 'Cebu')).toBeNull();
  });

  it('computes CRC-16/CCITT-FALSE against the published check value', () => {
    // "123456789" -> 0x29B1 is the standard check vector for this CRC variant.
    expect(crc16('123456789')).toBe('29B1');
  });

  it('assembles tag-length-value segments the reader expects', () => {
    const payload = buildQrPh('09171234567', 'Aling Nena Store', 'Cebu City');
    expect(payload).not.toBeNull();
    const value = payload as string;
    expect(value.startsWith('000201')).toBe(true); // payload format indicator
    expect(value).toContain('010211'); // static QR
    expect(value).toContain('0014PH.INSTAPAY.ME');
    expect(value).toContain('0106MSISDN');
    expect(value).toContain('0212639171234567'); // proxy, no leading +
    expect(value).toContain('5303608'); // PHP
    expect(value).toContain('5802PH');
    expect(value).toContain('5916Aling Nena Store');
    expect(value).toContain('6009Cebu City');
  });

  it('closes with a checksum computed over the 6304 prefix itself', () => {
    const value = buildQrPh('09171234567', 'Aling Nena Store', 'Cebu City')!;
    expect(value.slice(-8, -4)).toBe('6304');
    expect(value.slice(-4)).toBe(crc16(value.slice(0, -4)));
  });

  it('truncates over-long merchant fields instead of emitting a bad length', () => {
    const value = buildQrPh(
      '09171234567',
      'A Store Name That Runs Well Past The Limit',
      'A City Name Past The Limit',
    )!;
    expect(value).toContain('5925A Store Name That Runs We');
    expect(value).toContain('6015A City Name Pas');
  });

  it('stays gated off until the payload is scanned by a real wallet', () => {
    // Flip this with the flag, in the same commit as the device-test evidence.
    expect(QR_PH_ENABLED).toBe(false);
  });
});
