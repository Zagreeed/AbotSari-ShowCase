import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  Keyboard,
  type ScrollView,
  type ScrollViewProps,
  type TextInput,
  type View,
} from 'react-native';
import { theme } from '@/theme/tokens';

export type ParcelControl =
  | 'codAmount'
  | 'courier'
  | 'tracking'
  | 'description'
  | 'notes'
  | 'category'
  | 'expectedFrom'
  | 'expectedUntil'
  | 'size'
  | 'isCod';
const inputOrder: ParcelControl[] = [
  'codAmount',
  'courier',
  'tracking',
  'description',
  'notes',
];

// Geometry belongs to the active editor, not to global screen/keyboard settings.
export function useParcelKeyboard(pageKey: string, enabled: boolean) {
  const scrollRef = useRef<ScrollView>(null);
  const inputs = useRef<Partial<Record<ParcelControl, TextInput | null>>>({});
  const controls = useRef<Partial<Record<ParcelControl, View | null>>>({});
  const targets = useRef<Partial<Record<ParcelControl, View | null>>>({});
  const active = useRef<ParcelControl | null>(null);
  const offset = useRef(0);
  const generation = useRef(0);
  const frame = useRef<number | null>(null);
  const [focused, setFocused] = useState<{
    page: string;
    field: ParcelControl;
  } | null>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  const reveal = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    const version = ++generation.current;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      // With the keyboard up, AppScreen's keyboard-aware scroll owns the position: it also keeps
      // the field clear of the footer riding on the keyboard, which this measure cannot see.
      if (Keyboard.isVisible()) return;
      const field = active.current;
      const scroll = scrollRef.current;
      const control = field ? controls.current[field] : null;
      if (!control || !scroll || generation.current !== version) return;
      scroll
        .getNativeScrollRef()
        ?.measureInWindow((_x, top, _width, height) => {
          control.measureInWindow((_cx, y, _cw, fieldHeight) => {
            if (
              generation.current !== version ||
              active.current !== field ||
              height <= 0
            )
              return;
            const bottom =
              Math.min(top + height, Keyboard.metrics()?.screenY ?? Infinity) -
              theme.space[4];
            const visibleTop = top + theme.space[4];
            const delta =
              y < visibleTop || fieldHeight > bottom - visibleTop
                ? y - visibleTop
                : Math.max(0, y + fieldHeight - bottom);
            if (Math.abs(delta) > 1) {
              // No animation: focus stays stable with reduced motion and keyboard resize.
              const next = Math.max(0, offset.current + delta);
              offset.current = next;
              scroll.scrollTo({ y: next, animated: false });
            }
          });
        });
    });
  }, []);

  useLayoutEffect(() => {
    generation.current += 1;
    active.current = null;
    offset.current = 0;
    if (enabled) Keyboard.dismiss();
    return () => {
      generation.current += 1;
      active.current = null;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [pageKey, enabled]);

  useEffect(() => {
    if (!enabled) return;
    const shown = Keyboard.addListener('keyboardDidShow', () =>
      setKeyboardVisible(true),
    );
    const hidden = Keyboard.addListener('keyboardDidHide', () =>
      setKeyboardVisible(false),
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [enabled]);

  const focus = (field: ParcelControl) => {
    active.current = field;
    setFocused({ page: pageKey, field });
    const input = inputs.current[field];
    if (input) input.focus();
    else {
      Keyboard.dismiss();
      const node = targets.current[field] ?? controls.current[field];
      const handle = node ? findNodeHandle(node) : null;
      if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    }
    reveal();
  };
  const nextInput = (field: ParcelControl) => {
    const next = inputOrder
      .slice(inputOrder.indexOf(field) + 1)
      .find((key) => inputs.current[key]);
    if (next) focus(next);
    else {
      inputs.current[field]?.blur();
      active.current = null;
      setFocused(null);
      Keyboard.dismiss();
    }
  };
  const onScroll: ScrollViewProps['onScroll'] = (event) => {
    offset.current = event.nativeEvent.contentOffset.y;
  };
  return {
    scrollRef,
    onScroll,
    reveal,
    focus,
    nextInput,
    showAmountNext:
      enabled &&
      keyboardVisible &&
      focused?.page === pageKey &&
      focused.field === 'codAmount',
    registerTarget: (field: ParcelControl, node: View | null) => {
      targets.current[field] = node;
    },
    registerControl: (field: ParcelControl, node: View | null) => {
      controls.current[field] = node;
    },
    registerInput: (field: ParcelControl, node: TextInput | null) => {
      inputs.current[field] = node;
    },
    onFocus: (field: ParcelControl) => {
      active.current = field;
      setFocused({ page: pageKey, field });
      reveal();
    },
    onBlur: (field: ParcelControl) => {
      if (active.current === field) {
        active.current = null;
        setFocused(null);
      }
    },
  };
}
export type ParcelKeyboard = ReturnType<typeof useParcelKeyboard>;
