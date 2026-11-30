const plugin = require('tailwindcss/plugin');
const tokens = require('./src/theme/tokens.json');
const color = tokens.color;
/**
 * Utility suffix -> token role. Drives both `text-*` and `type-*`, and is exported so
 * `scripts/measure-text.js` resolves a class the same way this file generates it. A second
 * copy of this map is how a measurement and its rendering stop describing the same thing.
 */
const typeRoles = {
  display: 'display',
  'welcome-headline': 'welcomeHeadline',
  'welcome-headline-narrow': 'welcomeHeadlineNarrow',
  'screen-title': 'screenTitle',
  'auth-title': 'authTitle',
  'section-title': 'sectionTitle',
  'body-shopper': 'bodyShopper',
  'body-owner': 'bodyOwner',
  label: 'labelButton',
  caption: 'caption',
  metadata: 'metadata',
  'verification-code': 'verificationCode',
  'money-tabular': 'moneyTabular',
  'tally-count': 'tallyCount',
  'credit-count': 'creditCount',
  'tag-word': 'tagWord',
  'card-title': 'cardTitle',
};
const typeSize = (role) => [
  tokens.type[role].fontSize + 'px',
  { lineHeight: tokens.type[role].lineHeight + 'px' },
];
const px = (values) =>
  Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, value + 'px']),
  );
/** @type {import('tailwindcss').Config} */
module.exports = {
  typeRoles,
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        booking: tokens.booking.color,
        map: tokens.map.color,
        canvas: color.background.canvas,
        surface: color.surface.default,
        ink: {
          primary: color.text.primary,
          secondary: color.text.secondary,
          action: color.text.onAction,
          owner: color.text.ownerAccent,
          'on-owner-tint': color.text.onOwnerTint,
          'on-success-surface': color.text.onSuccessSurface,
        },
        border: color.border.hairline,
        'border-on-warning': color.border.onWarning,
        'border-danger-divider': color.border.dangerDivider,
        'border-add-edge': color.border.addEdge,
        'border-field': color.border.field,
        'photo-well': color.surface.photoWell,
        'pressed-row': color.surface.pressedRow,
        camera: color.surface.camera,
        'border-progress-idle': color.border.progressIdle,
        capacity: color.capacity,
        wallet: color.wallet,
        'sand-well': color.surface.sandWell,
        'sand-button': color.surface.sandButton,
        'border-sand-edge': color.border.sandEdge,
        action: color.action,
        sign: color.sign,
        decor: color.decor,
        brand: color.brand,
        accent: color.accent,
        ...color.status,
        ...color.state,
        'canvas-shopper': color.auth.shopperCanvas,
        'canvas-owner': color.auth.ownerCanvas,
        'panel-owner': color.surface.ownerPanel,
        'panel-shopper': color.auth.shopperPanel,
        'tint-owner': color.auth.ownerTint,
        'tint-shopper': color.auth.shopperTint,
      },
      spacing: {
        ...px(tokens.space),
        target: tokens.target.minimum + 'px',
        'multiline-min': tokens.layout.multilineMinHeight + 'px',
        'multiline-max': tokens.layout.multilineMaxHeight + 'px',
        prominent: tokens.target.prominent + 'px',
        logo: tokens.layout.logoMark + 'px',
        'logo-large': tokens.layout.logoMarkLarge + 'px',
        'map-header': tokens.layout.mapHeader + 'px',
        'map-header-compact': tokens.layout.mapHeaderCompact + 'px',
        'map-picker': tokens.layout.mapPicker + 'px',
        'handover-photo': tokens.layout.handoverPhoto + 'px',
      },
      maxWidth: {
        content: tokens.layout.contentMaxWidth + 'px',
        reading: tokens.layout.readingMaxWidth + 'px',
        'welcome-copy': tokens.layout.welcomeCopyMaxWidth + 'px',
      },
      borderRadius: {
        ...px(tokens.radius),
        'map-sheet': tokens.map.radius.sheet + 'px',
        'map-artwork': tokens.map.radius.artwork + 'px',
        'map-detail': tokens.map.radius.detail + 'px',
      },
      borderWidth: px(tokens.border),
      fontFamily: {
        jakarta: ['PlusJakartaSans_400Regular'],
        'jakarta-medium': ['PlusJakartaSans_500Medium'],
        'jakarta-semibold': ['PlusJakartaSans_600SemiBold'],
        'jakarta-bold': ['PlusJakartaSans_700Bold'],
        'jakarta-extrabold': ['PlusJakartaSans_800ExtraBold'],
      },
      fontSize: Object.fromEntries(
        Object.entries(typeRoles).map(([name, role]) => [name, typeSize(role)]),
      ),
    },
  },
  plugins: [
    // Tailwind's fontSize tuple has no fontFamily slot, so `text-metadata` alone
    // loses the weight its token defines and every call site re-picks one by hand.
    // `type-metadata` carries family, size and line height together.
    plugin(({ addUtilities }) =>
      addUtilities(
        Object.fromEntries(
          Object.entries(typeRoles).map(([name, role]) => [
            `.type-${name}`,
            {
              fontFamily: tokens.type[role].fontFamily,
              fontSize: tokens.type[role].fontSize + 'px',
              lineHeight: tokens.type[role].lineHeight + 'px',
            },
          ]),
        ),
      ),
    ),
  ],
};
