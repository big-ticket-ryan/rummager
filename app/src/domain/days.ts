import type { RummageEvent, Sale } from './types';

/** Every date of the event, first to last. */
export function eventDates(event: RummageEvent): string[] {
  const dates: string[] = [];
  const day = new Date(`${event.startDate}T00:00:00Z`);
  for (; ; day.setUTCDate(day.getUTCDate() + 1)) {
    const date = day.toISOString().slice(0, 10);
    if (date > event.endDate) return dates;
    dates.push(date);
  }
}

/** Open that day as far as we know: a stated day, or the main day when the seller listed none. */
export function isOpenOn(sale: Sale, event: RummageEvent, date: string): boolean {
  if (sale.days.length === 0) return date === event.mainDate;
  return sale.days.some((d) => d.date === date);
}

export function weekday(date: string, style: 'short' | 'long' = 'short'): string {
  return new Intl.DateTimeFormat('en-US', { weekday: style, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}

export function clock(time: string): string {
  const [h = 0, m = 0] = time.split(':').map(Number);
  const hour = h % 12 || 12;
  return `${hour}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
}

/** One line per day for the sale screen, saying plainly what the seller didn't list. */
export function dayLines(sale: Sale, event: RummageEvent): string[] {
  if (sale.days.length === 0) return [`${weekday(event.mainDate, 'long')}, hours not listed`];
  return sale.days.map(({ date, opens, closes }) => {
    const day = weekday(date, 'long');
    if (opens && closes) return `${day}, ${clock(opens)} to ${clock(closes)}`;
    if (opens) return `${day}, from ${clock(opens)}`;
    return `${day}, hours not listed`;
  });
}

export function eventDateLabel(event: RummageEvent): string {
  const at = (d: string, o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-US', { ...o, timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
  const sameMonth = event.startDate.slice(0, 7) === event.endDate.slice(0, 7);
  const end = at(event.endDate, sameMonth ? { day: 'numeric' } : { month: 'long', day: 'numeric' });
  return `${at(event.startDate, { month: 'long', day: 'numeric' })} to ${end}, ${event.endDate.slice(0, 4)}`;
}
