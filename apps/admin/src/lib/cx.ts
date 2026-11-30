/**
 * Joins class names, skipping falsy ones. Conditional classes go through this rather than a
 * template string: prettier-plugin-tailwindcss trims the leading space inside `${x ? ' on' : ''}`.
 */
export const cx = (...names: (string | false | null | undefined)[]) =>
  names.filter(Boolean).join(' ');
