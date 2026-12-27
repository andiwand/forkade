// The files of the web app: small ones for whoever can read them, and nothing outside of the folder.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { HttpError, asset } from '../server/http.ts';

const dir = mkdtempSync(join(tmpdir(), 'forkade-http-'));
const web = join(dir, 'web');
const server = createServer((req, res) =>
  asset(res, web, req.url!, String(req.headers['accept-encoding'] ?? '')).catch((e: HttpError) => res.writeHead(e.status).end()),
);
beforeAll(async () => {
  mkdirSync(join(web, 'assets'), { recursive: true });
  writeFileSync(join(web, 'index.html'), '<p>home');
  writeFileSync(join(web, 'assets/a.js'), 'let a = 1;');
  writeFileSync(join(web, 'assets/a.js.gz'), gzipSync('let a = 1;'));
  writeFileSync(join(dir, 'secret'), 'no');
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
});
afterAll(() => {
  server.close();
  rmSync(dir, { recursive: true, force: true });
});
const get = (path: string, accept = '') =>
  new Promise<{ status: number; type: string; packed: string; body: Buffer }>((done) =>
    request({ port: (server.address() as AddressInfo).port, path, headers: accept ? { 'accept-encoding': accept } : {} }, (r) => {
      const parts: Buffer[] = [];
      r.on('data', (d: Buffer) => parts.push(d)).on('end', () =>
        done({ status: r.statusCode!, type: r.headers['content-type'] ?? '', packed: r.headers['content-encoding'] ?? '', body: Buffer.concat(parts) }),
      );
    }).end(),
  );

test('a packed file goes only to who takes it', async () => {
  const small = await get('/assets/a.js', 'br, gzip;q=0.5');
  expect([small.status, small.type, small.packed]).toEqual([200, 'text/javascript', 'gzip']);
  expect(gunzipSync(small.body).toString()).toBe('let a = 1;');
  for (const accept of ['', 'identity', 'gzip;q=0'])
    expect(await get('/assets/a.js', accept)).toMatchObject({ packed: '', type: 'text/javascript', body: Buffer.from('let a = 1;') });
});

test('an unknown path is the app, and nothing is outside of it', async () => {
  expect((await get('/some/where', 'gzip')).body.toString()).toBe('<p>home');
  expect((await get('/assets/b.js')).status).toBe(404);
  expect((await get('/..%2fsecret')).body.toString()).not.toBe('no');
  expect((await get('/%2e%2e/secret')).body.toString()).not.toBe('no');
});
