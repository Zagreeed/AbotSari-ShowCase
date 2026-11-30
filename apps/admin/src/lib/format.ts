/** Dates, money and counts for the Philippines (en-PH, Asia/Manila). No date library (TECH-STACK). */
const TZ = 'Asia/Manila';

const count = new Intl.NumberFormat('en-PH');
const peso = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 0,
});
const time = new Intl.DateTimeFormat('en-PH', {
  timeZone: TZ,
  hour: 'numeric',
  minute: '2-digit',
});
// Day before month, as the board writes it ("24 Oct"); en-PH puts the month first.
const dayMonth = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  day: 'numeric',
  month: 'short',
});
const ymd = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** en-GB writes September "Sept"; the board writes every month in three letters. */
const sep = (text: string) => text.replace('Sept', 'Sep');

export const formatCount = (n: number) => count.format(n);
/** Whole pesos, as the board shows them ("₱21,400"). `amount` is the API's decimal string. */
export const formatPeso = (amount: string | number) =>
  peso.format(Math.round(Number(amount)));
const pesoExact = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
/** Pesos and centavos ("₱35.00"), for prices and fee rules where the centavos are the point. */
export const formatPesoExact = (amount: string | number) =>
  pesoExact.format(Number(amount));
export const formatTime = (at: string | number | Date) =>
  time.format(new Date(at));
/** "24 Oct" for a Manila calendar date "2026-10-24". */
export const formatDay = (date: string) =>
  sep(dayMonth.format(new Date(`${date}T12:00:00+08:00`)));

/** Today's calendar date in Manila, "2026-10-31". */
export const manilaToday = (now = new Date()) => ymd.format(now);

export function addDays(date: string, days: number): string {
  const at = new Date(`${date}T12:00:00+08:00`);
  at.setUTCDate(at.getUTCDate() + days);
  return ymd.format(at);
}

/** Every calendar date from `from` to `to`, inclusive. */
export function eachDay(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to && days.length < 400; day = addDays(day, 1))
    days.push(day);
  return days;
}

/** "2 d 2 h", "5 h", "12 min": how long something has waited. */
export function formatAge(since: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(since)) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const rest = hours % 24;
  return rest
    ? `${Math.floor(hours / 24)} d ${rest} h`
    : `${Math.floor(hours / 24)} d`;
}

/** Percent change from `previous` to `current`, or null when there is nothing to compare with. */
export function percentChange(
  current: number,
  previous: number,
): number | null {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100);
}

const dayTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
const fullDay = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** "29 Oct, 7:40 am" as the board writes it ("29 Oct, 7:40 AM"). */
export const formatDayTime = (at: string) =>
  sep(dayTime.format(new Date(at))).replace(/\b(am|pm)\b/, (m) =>
    m.toUpperCase(),
  );

/** "31 Dec 2026" for a Manila calendar date. */
export const formatDate = (date: string) =>
  sep(fullDay.format(new Date(`${date}T12:00:00+08:00`)));

/** "2 Sep 2026" for an API timestamp, on its Manila calendar day. */
export const formatJoined = (at: string) => sep(fullDay.format(new Date(at)));

/** "1 store", "3 stores". */
export const plural = (n: number, one: string, many = `${one}s`) =>
  `${formatCount(n)} ${n === 1 ? one : many}`;
