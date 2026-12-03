/**
 * An .ics file for one event (RFC 5545), for "Add to my calendar" on a
 * session, a booking or a date to remember (from Aulo). Plain TypeScript
 * with no imports, shared by the API and the app and tested in Node
 * (tests/ics.test.ts): times in UTC, text escaped, lines
 * folded at 75 octets and ended with CRLF, as every calendar app expects.
 */

export interface IcsEvent {
  /** Stable across downloads, so a second download updates the event instead of adding another. */
  uid: string;
  start: string | Date;
  minutes: number;
  title: string;
  description?: string;
  /** The event's video call or page. */
  url?: string | null;
  /** When the file was made (DTSTAMP). */
  stamp: string | Date;
  cancelled?: boolean;
  /** Who made the file, for PRODID: the app's name (APP.name, or APP_NAME on the server). */
  product?: string;
}

/** A date as an iCalendar UTC time: 20261201T093000Z. */
export function icsTime(at: string | Date): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) throw new Error('Not a time');
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Text as an iCalendar value: backslashes, semicolons, commas and new lines escaped. */
export const icsEscape = (text: string): string =>
  text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');

/** A content line folded at 75 octets: each further line starts with a space, and no character is split. */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = new TextEncoder().encode(ch).length;
    const limit = parts.length ? 74 : 75; // the leading space counts on a continuation
    if (bytes + size > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/** The whole file for one event. */
export function icsFile(e: IcsEvent): string {
  const start = new Date(e.start);
  const end = new Date(start.getTime() + e.minutes * 60_000);
  const description = [e.description, e.url].filter(Boolean).join('\n');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${(e.product || 'App').replace(/\/\//g, '/')}//Events//EN`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${icsEscape(e.uid)}`,
    `DTSTAMP:${icsTime(e.stamp)}`,
    `DTSTART:${icsTime(start)}`,
    `DTEND:${icsTime(end)}`,
    `SUMMARY:${icsEscape(e.title)}`,
    ...(description ? [`DESCRIPTION:${icsEscape(description)}`] : []),
    ...(e.url ? [`URL:${e.url}`, `LOCATION:${icsEscape(e.url)}`] : []),
    `STATUS:${e.cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
