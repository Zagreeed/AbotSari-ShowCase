import type { Icon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';

import { cx } from '@/lib/cx';

import { ThemeSwitch } from './ThemeSwitch';

/** Role tones: o owner, t shopper, a amber, r danger, n neutral, i ink. */
export type Tone = 'o' | 't' | 'a' | 'r' | 'n' | 'i';

/** A rounded square tinted by role, holding a duotone glyph. */
export function IconTile({
  icon: Glyph,
  tone = 'o',
  size,
}: {
  icon: Icon;
  tone?: Tone;
  size?: 'sm' | 'lg';
}) {
  const px = size === 'sm' ? 17 : size === 'lg' ? 27 : 21;
  return (
    <span className={cx('itl', `itl-${tone}`, size)} aria-hidden="true">
      <Glyph size={px} weight="duotone" />
    </span>
  );
}

export type TagKind = 'ok' | 'wait' | 'own' | 'bad' | 'neu';

/** Status is a notched price tag: a glyph and a word, never colour alone. */
export function PriceTag({
  kind,
  icon: Glyph,
  children,
}: {
  kind: TagKind;
  icon?: Icon;
  children: ReactNode;
}) {
  return (
    <span className={`pill p-${kind}`}>
      {Glyph && <Glyph size={14} weight="bold" aria-hidden="true" />}
      {children}
    </span>
  );
}

export function Sticker({
  tone = 'o',
  children,
  label,
}: {
  tone?: 'o' | 'r' | 'n';
  children: ReactNode;
  label?: string;
}) {
  return (
    <span
      className={cx('stk', tone !== 'o' && `stk-${tone}`)}
      aria-label={label}
    >
      {children}
    </span>
  );
}

/** A decision ink stamp: uppercase word, double rule, tilted -3deg. `ink` lands it once, as it is decided. */
export function Stamp({
  word,
  sub,
  tone = 'ok',
  ink,
}: {
  word: string;
  sub?: string;
  tone?: 'ok' | 'hold' | 'bad';
  ink?: boolean;
}) {
  return (
    <span
      className={cx('stamp', tone !== 'ok' && tone, ink && 'ink')}
      role="status"
    >
      {word}
      {sub && <small>{sub}</small>}
    </span>
  );
}

export function Skeleton({
  width = '100%',
  height = 14,
  radius,
}: {
  width?: string;
  height?: number;
  radius?: number;
}) {
  return (
    <span
      className="sk"
      style={{ width, height, borderRadius: radius }}
      aria-hidden="true"
    />
  );
}

/** The AbotSari mark plus "abotsari / Head office", with the theme switch set apart on the right. */
export function Brand() {
  return (
    <div className="brand">
      <img src="/abotsari-mark.png" alt="AbotSari" />
      <div>
        <b>
          abot<em>sari</em>
        </b>
        <small>Head office</small>
      </div>
      <ThemeSwitch />
    </div>
  );
}
