// The little HTTP that the server needs: JSON answers, cookies and the files of the web app.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pipeline } from 'node:stream/promises';
import { extname, join, normalize, sep } from 'node:path';

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.ico': 'image/x-icon',
};

/** Where somebody comes from, to count wrong tries: a whole home has the first half of an IPv6 address for itself. */
export function origin(address: string): string {
  const v4 = /^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  if (v4 || !address.includes(':')) return v4 ?? address;
  const [head, tail] = address.toLowerCase().split('::');
  const first = head ? head.split(':') : [];
  const last = tail ? tail.split(':') : [];
  const gap = tail === undefined ? [] : Array<string>(Math.max(0, 8 - first.length - last.length)).fill('0');
  return [...first, ...gap, ...last]
    .slice(0, 4)
    .map((x) => x.replace(/^0+(?=.)/, ''))
    .join(':');
}

export function cookie(req: IncomingMessage, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

export async function body(req: IncomingMessage, max = 600_000): Promise<Record<string, unknown>> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const p of req) {
    size += (p as Buffer).length;
    if (size > max) throw new HttpError(413, 'Too much');
    parts.push(p as Buffer);
  }
  if (!size) return {};
  try {
    const v = JSON.parse(Buffer.concat(parts).toString('utf8')) as unknown;
    if (typeof v === 'object' && v && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch {
    // below
  }
  throw new HttpError(400, 'Expected a JSON object');
}

/** A field of a request, cut to a sensible length. */
export const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function json(res: ServerResponse, status: number, v: unknown) {
  const text = JSON.stringify(v);
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(text) });
  res.end(text);
}

/** A file of the web app; every unknown path is the app itself. */
export async function asset(res: ServerResponse, root: string, path: string, takes = '') {
  let p: string;
  try {
    p = normalize(join(root, decodeURIComponent(path)));
  } catch {
    throw new HttpError(400, 'Bad path');
  }
  if (p !== root && !p.startsWith(root + sep)) throw new HttpError(404, 'Not found');
  let s = await stat(p).catch(() => null);
  if (!s?.isFile()) {
    if (extname(p)) throw new HttpError(404, 'Not found');
    p = join(root, 'index.html');
    s = await stat(p).catch(() => null);
    if (!s) throw new HttpError(503, 'The web app is not built. Run: npm run build');
  }
  const type = TYPES[extname(p)] ?? 'application/octet-stream';
  // The build puts a small one next to each file that gets smaller.
  let packed = '';
  for (const [name, end] of [
    ['br', '.br'],
    ['gzip', '.gz'],
  ] as const) {
    const small = !packed && new RegExp('\\b' + name + '\\b(?!\\s*;\\s*q=0(\\.0*)?\\s*(,|$))').test(takes) && (await stat(p + end).catch(() => null));
    if (!small) continue;
    [p, s, packed] = [p + end, small, name];
  }
  res.writeHead(200, {
    'content-type': type,
    'content-length': s.size,
    vary: 'accept-encoding',
    ...(packed ? { 'content-encoding': packed } : {}),
    'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  // It closes the file also when the browser has gone in the middle of it.
  await pipeline(createReadStream(p), res).catch(() => undefined);
}
