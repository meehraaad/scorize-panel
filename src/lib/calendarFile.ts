/**
 * Saves an event as a calendar file (.ics) that phones and calendar apps open: «افزودن به
 * تقویم». Times in UTC; the title is the only text in it.
 */
export function saveCalendarFile({
  title,
  start,
  minutes,
}: {
  title: string;
  start: string;
  minutes: number;
}) {
  const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const from = new Date(start);
  const to = new Date(from.getTime() + minutes * 60_000);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Scorize//Panel//FA',
    'BEGIN:VEVENT',
    `UID:${stamp(from)}@scorize.com`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(from)}`,
    `DTEND:${stamp(to)}`,
    `SUMMARY:${title.replace(/[\n,;\\]/g, ' ')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'scorize.ics';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
