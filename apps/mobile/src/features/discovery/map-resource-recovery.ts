import { LogManager } from '@maplibre/maplibre-react-native';

type LogHandler = Parameters<typeof LogManager.onLog>[0];
const listeners = new Set<() => void>();

const handleLog: LogHandler = ({ level, tag, message }) => {
  // A pan, a zoom or leaving the screen cancels glyph, sprite and tile requests the map no longer
  // needs. Nothing failed, so it is neither an error to show nor a reason to reload the map.
  if (
    /^Mbgl(?:-|$)/i.test(tag) &&
    /stream was reset:\s*CANCEL|\bcancell?ed\b/i.test(message)
  )
    return true;
  // Native font downloads can fail without onDidFailLoadingMap firing. Handle
  // only transport failures; authentication, style and other errors keep their
  // normal logging. Do not copy native resource URLs/API keys into UI notices.
  const isGlyphTransportFailure =
    level === 'error' &&
    /^Mbgl(?:-|$)/i.test(tag) &&
    /Failed to load glyph range \d+-\d+ for font stack .+:\s*\(?\s*(?:connection (?:reset|timed out|refused)|timed out|timeout|network (?:is unreachable|connection was lost)|unable to resolve host|could not resolve host|failed to connect|the internet connection appears to be offline)/i.test(
      message,
    );
  if (!isGlyphTransportFailure || listeners.size === 0) return false;
  for (const listener of listeners) listener();
  // The owning map now exposes retry/failure UI for this handled resource error.
  return true;
};

// Installed once, when the lazily loaded native map first imports this module.
LogManager.onLog(handleLog);

export function subscribeToGlyphFailures(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
