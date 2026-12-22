// SPDX-License-Identifier: GPL-3.0-or-later
// Writes down what goes wrong over days, for the developer menu. Only on this device, and only while switched on.
// The same message counts up instead of filling the list. No imports: it has to be in place before everything else.

export type Kind = 'error' | 'warning' | 'network';
export interface Entry {
  kind: Kind;
  text: string;
  /** Where in the code, as far as known. */
  stack?: string;
  /** The page that was open the last time. */
  page: string;
  count: number;
  first: number;
  last: number;
}
export interface ErrorLog {
  /** Since when it has been collecting (ms), and how often the app started since then. */
  since: number;
  starts: number;
  entries: Entry[];
}

const ON = 'errorLogOn';
const LOG = 'errorLog';
/** Both stay out of the backup. */
export const LOG_KEYS = [ON, LOG];
/** How many different messages are kept; the one not seen for longest goes. */
const MOST = 200;

/** Without what must not be passed on when the log is copied: keys, invitations, and what follows an address. */
export const redact = (text: string) =>
  text
    .replace(/nsec1\w+/gi, 'nsec1…')
    .replace(/\b([0-9a-f]{8})[0-9a-f]{24,}/gi, '$1…')
    .replace(/((?:https?|wss?):\/\/[^\s?#"')]+)[?#][^\s"')]*/gi, '$1')
    .replace(/\/(add|friend)\/[^\s/"')]+/g, '/$1/…');

/** Numbers and addresses inside differ each time, the message is the same. */
const same = (e: Pick<Entry, 'kind' | 'text'>) => `${e.kind} ${e.text.replace(/[0-9a-f]{8}…/g, '#').replace(/\d+/g, '#')}`;

/** The list with these added. */
export function merge(entries: Entry[], more: Entry[]): Entry[] {
  const all = new Map(entries.map((e) => [same(e), e]));
  for (const e of more) {
    const before = all.get(same(e));
    all.set(same(e), before ? { ...e, count: before.count + e.count, first: before.first } : e);
  }
  return [...all.values()].sort((a, b) => b.last - a.last).slice(0, MOST);
}

const plain = (value: unknown): string => {
  if (typeof value === 'string') return value;
  const e = value as { name?: string; message?: string; constructor?: { name?: string } } | null;
  if (e && typeof e === 'object' && typeof e.message === 'string') return `${e.name ?? e.constructor?.name ?? 'Error'}: ${e.message}`;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
};
/** What console.error and the like were given, as one text. */
export function describe(args: unknown[]) {
  const rest = [...args];
  const text = typeof rest[0] === 'string' ? (rest.shift() as string).replace(/%[sdifoOc]/g, (hole) => (!rest.length ? hole : hole === '%c' ? (rest.shift(), '') : plain(rest.shift()))) : '';
  return [text, ...rest.map(plain)].filter(Boolean).join(' ');
}

function read(): ErrorLog {
  try {
    const log = JSON.parse(localStorage.getItem(LOG) ?? 'null') as ErrorLog | null;
    if (log && Array.isArray(log.entries)) return log;
  } catch {}
  return { since: Date.now(), starts: 1, entries: [] };
}

let on = false;
let waiting: Entry[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
/** Written a moment later and in one go, onto what another tab may have written. */
function flush() {
  clearTimeout(timer);
  timer = undefined;
  if (!waiting.length) return;
  const log = read();
  const more = waiting;
  waiting = [];
  try {
    localStorage.setItem(LOG, JSON.stringify({ ...log, entries: merge(log.entries, more) }));
  } catch {
    // No room left on this device: nothing to be done about it here.
  }
}

/** Notes something, if the log is on. */
export function note(kind: Kind, text: string, stack?: string) {
  if (!on) return;
  const at = Date.now();
  waiting = merge(waiting, [{
    kind,
    text: redact(text).slice(0, 600),
    ...(stack && { stack: redact(stack).split('\n').slice(0, 8).join('\n').slice(0, 1000) }),
    page: redact(location.pathname),
    count: 1,
    first: at,
    last: at,
  }]);
  timer ??= setTimeout(flush, 1000);
}

/** For a connection to a relay that ended without a goodbye. */
export function noteSocket(url: string, code: number, opened: boolean) {
  note('network', `WebSocket ${url} ${opened ? `hung up (${code})` : 'could not connect'}${typeof navigator !== 'undefined' && navigator.onLine === false ? ', offline' : ''}`);
}

let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  for (const [level, kind] of [['error', 'error'], ['warn', 'warning']] as const) {
    const usual = console[level];
    console[level] = (...args: unknown[]) => {
      note(kind, describe(args), args.find((a): a is Error => a instanceof Error)?.stack);
      usual.apply(console, args);
    };
  }
  window.addEventListener('error', (e) => {
    const el = e.target as (HTMLElement & { src?: string; href?: string }) | null;
    // Files that do not arrive are only seen on the way down, and have no text.
    if (el && el !== (window as unknown) && el.tagName) note('network', `${el.tagName.toLowerCase()} did not load: ${/^(data|blob):/.test(el.src ?? '') ? 'picture of its own' : (el.src || el.href || '')}`);
    else note('error', e.error ? plain(e.error) : e.message, e.error?.stack);
  }, true);
  window.addEventListener('unhandledrejection', (e) => note('error', `Unhandled: ${plain(e.reason)}`, (e.reason as Error | undefined)?.stack));
  document.addEventListener('securitypolicyviolation', (e) => note('error', `Blocked by ${e.effectiveDirective}: ${e.blockedURI}`));
  if (typeof ReportingObserver !== 'undefined')
    new ReportingObserver((reports) => reports.forEach((r) => note('warning', `${r.type}: ${(r.body as { message?: string } | null)?.message ?? ''}`)), { types: ['deprecation', 'intervention'], buffered: true }).observe();
  // The browser writes failed requests into the console itself, where no script sees them.
  const usual = window.fetch;
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const what = `${(init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()} ${input instanceof Request ? input.url : String(input)}`;
    try {
      const answer = await usual.call(window, input as RequestInfo, init);
      if (answer.status >= 400) note('network', `${what} → ${answer.status}`);
      return answer;
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') note('network', `${what} → ${plain(e)}${navigator.onLine ? '' : ', offline'}`);
      throw e;
    }
  };
  // A phone may never come back to a page it put aside.
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => document.hidden && flush());
}

export const isLogging = () => on;
/** What was written down so far. */
export function errorLog(): ErrorLog | undefined {
  flush();
  return localStorage.getItem(LOG) ? read() : undefined;
}
export function setLogging(next: boolean) {
  if (!next) flush();
  on = next;
  if (!next) return localStorage.removeItem(ON);
  localStorage.setItem(ON, '1');
  localStorage.setItem(LOG, JSON.stringify(read()));
  listen();
}
/** Starts from nothing; goes on collecting if it did. */
export function clearLog() {
  waiting = [];
  localStorage.removeItem(LOG);
  if (on) localStorage.setItem(LOG, JSON.stringify(read()));
}

/** As text, to be passed on. */
export function logText({ since, starts, entries }: ErrorLog) {
  const at = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  const version = [...document.scripts].map((s) => /entry-(\w{8})/.exec(s.src)?.[1]).find(Boolean) ?? '–';
  return [
    `DurstRadar ${version} · ${navigator.userAgent}`,
    `${at(since)} – ${at(Date.now())} UTC · ${starts} starts`,
    ...entries.map((e) => `\n[${e.kind}] ${e.count}× ${e.text}\n  ${at(e.first)} – ${at(e.last)} · ${e.page}${e.stack ? `\n  ${e.stack.replace(/\n/g, '\n  ')}` : ''}`),
  ].join('\n');
}

if (typeof window !== 'undefined' && typeof localStorage !== 'undefined' && localStorage.getItem(ON)) {
  on = true;
  listen();
  const log = read();
  try {
    localStorage.setItem(LOG, JSON.stringify({ ...log, starts: log.starts + 1 }));
    // Left by the page itself (public/index.html) when it had to load again.
    const tries = Number(sessionStorage.getItem('startTries')) || 0;
    if (tries) note('network', `A file of the app did not arrive at the start, loaded again: ${tries}×`);
  } catch {}
}
