import { render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import { DiscoveryScreen } from '@/features/discovery/discovery-screen';
import { foregroundLocation } from '@/features/discovery/location';
import { theme } from '@/theme/tokens';
import type { DiscoveryMapProps } from '@/features/discovery/map-types';

jest.mock('expo-router', () => ({
  useFocusEffect: require('react').useEffect,
  useLocalSearchParams: () => ({}),
  router: { push: jest.fn() },
}));
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({
    user: { name: 'Ana Santos', email: 'ana@example.com' },
    logout: jest.fn(),
  }),
}));
jest.mock('@/features/discovery/location', () => ({
  foregroundLocation: jest.fn(),
  lastKnownLocation: jest.fn().mockResolvedValue(null),
}));
jest.mock('@/features/discovery/geocoding', () => ({
  geocode: jest.fn().mockResolvedValue([]),
}));
jest.mock('@/features/discovery/map-boundary', () => ({
  MapBoundary: (_props: DiscoveryMapProps) => null,
}));
jest.mock('@/features/discovery/live-stores', () => {
  const data = {
    pages: [
      {
        data: require('../test-fixtures/stores').fixtureStores.map(
          (s: { availability: string }) => ({
            ...s,
            availability:
              s.availability === 'Unavailable' ? 'Unavailable' : 'Available',
          }),
        ),
      },
    ],
  };
  return {
    useLiveStores: () => ({ data, isPending: false, hasNextPage: false }),
    storePreview: (store: unknown) => store,
  };
});
jest.mock('@/features/booking/booking-api', () => ({
  bookingApi: {
    store: jest.fn(() => new Promise(() => {})),
    availability: jest.fn(),
  },
}));
jest.mock('@/features/discovery/store-ratings', () => ({
  StoreRatings: () => null,
}));

/** `type-*` utilities the real config actually emits, with the family each carries. */
const compiledRoles = new Map<string, string>();

beforeAll(async () => {
  // Compile the real config so this asserts what ships, not what the classNames claim.
  const config = require('../tailwind.config');
  const { css } = await postcss([tailwind(config)]).process(
    '@tailwind utilities;',
    { from: undefined },
  );
  for (const match of css.matchAll(/\.(type-[\w-]+)\s*\{([^}]*)\}/g)) {
    const [, name = '', body = ''] = match;
    compiledRoles.set(name, /font-family:\s*([^;]+)/.exec(body)?.[1] ?? '');
  }
});
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(foregroundLocation).mockResolvedValue({ status: 'denied' });
});

it('emits one type utility per token role, each carrying its family', () => {
  const families = new Set(
    Object.values(theme.type).map((role) => role.fontFamily),
  );
  expect(compiledRoles.size).toBeGreaterThanOrEqual(5);
  for (const [name, family] of compiledRoles)
    expect({ name, known: families.has(family) }).toEqual({
      name,
      known: true,
    });
});

it('renders every shopper home label in a defined type role', async () => {
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false, gcTime: Infinity } },
        })
      }
    >
      <GestureHandlerRootView>
        <DiscoveryScreen />
      </GestureHandlerRootView>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(foregroundLocation).toHaveBeenCalled());

  const labels: { text: string; problem: string }[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(walk);
    const { type, props, children } = node as {
      type?: string;
      props?: Record<string, unknown>;
      children?: unknown;
    };
    if (type === 'Text' && props) {
      const classes = String(props.className ?? '')
        .split(/\s+/)
        .filter(Boolean);
      const roles = classes.filter((name) => name.startsWith('type-'));
      const problem =
        props.allowFontScaling === false
          ? 'font scaling disabled'
          : roles.length !== 1
            ? `expected exactly one type-* role, found [${roles.join(', ')}]`
            : !compiledRoles.has(roles[0]!)
              ? `${roles[0]} is not a compiled utility`
              : classes.some((name) => name.startsWith('font-jakarta'))
                ? 'picks a font family beside its role'
                : '';
      if (problem)
        labels.push({
          text: String(children).replace(/\s+/g, ' ').slice(0, 40),
          problem,
        });
    }
    walk(children);
  };
  walk(screen.toJSON());
  expect(labels).toEqual([]);
});
