/** An event's .ics file (src/lib/ics.ts): UTC times, escaping, DTSTAMP and UID, folding, CRLF. Plain Node: npm test. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { foldLine, icsEscape, icsFile, icsTime } from '../src/lib/ics';

const session = { uid: 'ses_abc@example', start: '2026-12-01T09:30:00.000Z', minutes: 60, title: 'Session with Sam', stamp: '2026-11-30T12:00:05.123Z' };
const linesOf = (file: string) => file.replace(/\r\n /g, '').split('\r\n');

test('times are UTC, to the second, with no punctuation', () => {
  assert.equal(icsTime('2026-12-01T09:30:00.000Z'), '20261201T093000Z');
  assert.equal(icsTime(new Date('2026-06-15T10:00:00+02:00')), '20260615T080000Z', 'a local time comes out in UTC');
  assert.throws(() => icsTime('not a date'));
});

test('text escapes backslashes, semicolons, commas and new lines', () => {
  assert.equal(icsEscape('a\\b; c, d\ne\r\nf'), 'a\\\\b\\; c\\, d\\ne\\nf');
});

test('the file has one event: UID, DTSTAMP, start and end, title, CRLF line ends', () => {
  const file = icsFile(session);
  assert.ok(file.endsWith('\r\n'));
  assert.ok(!/[^\r]\n/.test(file), 'every line ends with CRLF');
  const lines = linesOf(file);
  assert.equal(lines[0], 'BEGIN:VCALENDAR');
  assert.ok(lines.includes('VERSION:2.0'));
  assert.ok(lines.includes('UID:ses_abc@example'));
  assert.ok(lines.includes('DTSTAMP:20261130T120005Z'));
  assert.ok(lines.includes('DTSTART:20261201T093000Z'));
  assert.ok(lines.includes('DTEND:20261201T103000Z'), 'an hour later');
  assert.ok(lines.includes('SUMMARY:Session with Sam'));
  assert.ok(lines.includes('STATUS:CONFIRMED'));
  assert.equal(lines.filter((l) => l === 'BEGIN:VEVENT').length, 1);
  assert.ok(!lines.some((l) => l.startsWith('URL:')), 'no link, no URL');
});

test('the video link goes in as the URL, the location and the description; a cancelled event says so', () => {
  const lines = linesOf(icsFile({ ...session, url: 'https://meet.google.com/abc-defg-hij', description: 'Booked in the app.', cancelled: true }));
  assert.ok(lines.includes('URL:https://meet.google.com/abc-defg-hij'));
  assert.ok(lines.includes('LOCATION:https://meet.google.com/abc-defg-hij'));
  assert.ok(lines.includes('DESCRIPTION:Booked in the app.\\nhttps://meet.google.com/abc-defg-hij'));
  assert.ok(lines.includes('STATUS:CANCELLED'));
});

test('a title with commas and semicolons is escaped in the file', () => {
  const lines = linesOf(icsFile({ ...session, title: 'Session with Ana, María; level 2' }));
  assert.ok(lines.includes('SUMMARY:Session with Ana\\, María\\; level 2'));
});

test('long lines fold at 75 octets without splitting a character', () => {
  const long = `SUMMARY:${'ñ'.repeat(100)}`;
  const folded = foldLine(long);
  const parts = folded.split('\r\n');
  assert.ok(parts.length > 1);
  for (const p of parts) assert.ok(Buffer.byteLength(p) <= 75, `${Buffer.byteLength(p)} octets`);
  assert.ok(parts.slice(1).every((p) => p.startsWith(' ')));
  assert.equal(parts.map((p, i) => (i ? p.slice(1) : p)).join(''), long, 'unfolds to the same line');
  assert.equal(foldLine('SHORT:line'), 'SHORT:line');
});

test('the file names the app that made it, and a plain name without one', () => {
  assert.ok(linesOf(icsFile({ ...session, product: 'Example' })).includes('PRODID:-//Example//Events//EN'));
  assert.ok(linesOf(icsFile(session)).includes('PRODID:-//App//Events//EN'));
});
