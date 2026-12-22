/** Places across all time zones: at any moment it is four in the afternoon in at least one of them. */
const PLACES: [string, string][] = [
  ['Honolulu', 'Pacific/Honolulu'], ['Gambier', 'Pacific/Gambier'], ['Pitcairn', 'Pacific/Pitcairn'], ['Phoenix', 'America/Phoenix'], ['Anchorage', 'America/Anchorage'], ['Los Angeles', 'America/Los_Angeles'], ['Vancouver', 'America/Vancouver'],
  ['Denver', 'America/Denver'], ['Chicago', 'America/Chicago'], ['Guatemala', 'America/Guatemala'], ['New York', 'America/New_York'],
  ['Lima', 'America/Lima'], ['Caracas', 'America/Caracas'], ['Santiago', 'America/Santiago'], ['Buenos Aires', 'America/Argentina/Buenos_Aires'],
  ['São Paulo', 'America/Sao_Paulo'], ['South Georgia', 'Atlantic/South_Georgia'], ['Azores', 'Atlantic/Azores'], ['Cabo Verde', 'Atlantic/Cape_Verde'],
  ['Reykjavík', 'Atlantic/Reykjavik'], ['London', 'Europe/London'], ['Berlin', 'Europe/Berlin'], ['Lagos', 'Africa/Lagos'],
  ['Cape Town', 'Africa/Johannesburg'], ['Athens', 'Europe/Athens'], ['Istanbul', 'Europe/Istanbul'], ['Nairobi', 'Africa/Nairobi'],
  ['Dubai', 'Asia/Dubai'], ['Tbilisi', 'Asia/Tbilisi'], ['Karachi', 'Asia/Karachi'], ['Tashkent', 'Asia/Tashkent'],
  ['Dhaka', 'Asia/Dhaka'], ['Bangkok', 'Asia/Bangkok'], ['Jakarta', 'Asia/Jakarta'], ['Manila', 'Asia/Manila'], ['Perth', 'Australia/Perth'],
  ['Tokyo', 'Asia/Tokyo'], ['Seoul', 'Asia/Seoul'], ['Brisbane', 'Australia/Brisbane'], ['Sydney', 'Australia/Sydney'],
  ['Nouméa', 'Pacific/Noumea'], ['Auckland', 'Pacific/Auckland'], ['Fiji', 'Pacific/Fiji'], ['Samoa', 'Pacific/Apia'], ['Niue', 'Pacific/Niue'],
];

const clock = PLACES.map(([city, timeZone]) => ({ city, format: new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) }));

/** A place where it is between 16:00 and 17:00 right now; `pick` (0 to 1) chooses among several. */
export function fourOClock(now: Date, pick: number): { city: string; time: string } | undefined {
  const there = clock.map((c) => ({ city: c.city, time: c.format.format(now) })).filter((c) => c.time.startsWith('16:'));
  return there[Math.floor(pick * there.length)];
}
