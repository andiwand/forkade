// What only an admin may do. Who asks is checked in main.ts before any of this runs.
import type { IncomingMessage } from 'node:http';
import type { Ai } from './ai.ts';
import { isRole, type Auth, type User } from './auth.ts';
import type { Db } from './db.ts';
import { HttpError, text } from './http.ts';
import type { Hub } from './hub.ts';
import type { Games } from './games.ts';
import type { Lobbies } from './lobbies.ts';
import { advised, type Resources } from './resources.ts';
import { tests } from './rooms.ts';
import type { Sync } from './sync.ts';

interface Parts {
  db: Db;
  auth: Auth;
  ai: Ai;
  hub: Hub;
  lobbies: Lobbies;
  resources: Resources;
  sync: Sync;
  games: Games;
  /** Whether the headers of a proxy count. */
  proxy: { on: boolean };
  sameSite: (req: IncomingMessage, trust?: boolean) => boolean;
}
type Body = Record<string, unknown>;

export function adminRoutes({ db, auth, ai, hub, lobbies, resources, sync, games, proxy, sameSite }: Parts) {
  const reads: Record<string, () => unknown> = {
    '': async () => ({
      users: db.all('SELECT id, name, role, kid, blocked, stars, created, lobbies FROM users ORDER BY created'),
      invites: db.all('SELECT code, role, kid, uses, expires, lobby FROM invites WHERE uses > 0 AND expires > ? ORDER BY expires', Date.now()),
      ai: { ...ai.settings(), models: ai.models, spent: ai.spent(), ready: ai.ready, source: ai.source },
      lobbies: lobbies.list().map((l) => {
        const w = hub.watch.link(l.id);
        return { ...l, watch: w ? { code: w.code, until: w.until, count: hub.watch.of(l.id).length } : null };
      }),
      proxy: proxy.on,
      sync: sync.state,
      shadowed: await games.shadowed(),
    }),
    log: () => ({ lines: hub.journal.list() }),
    resources: async () => ({
      computer: await resources.computer(),
      running: hub.running(),
      tests: { running: tests.running, waiting: tests.waiting },
      limits: resources.limits(),
      advised: advised(),
    }),
  };

  /** What gives nothing back is just done. */
  const writes: Record<string, (o: Body, u: User, req: IncomingMessage) => unknown> = {
    limits: (o) => resources.configure(o),
    async sync(o) {
      if (typeof o.url === 'string') sync.set(text(o.url, 300));
      await sync.now();
    },
    ours: (o) => games.takeOurs(text(o.id, 48)),

    async lobby(o, u) {
      const id = await lobbies.save(u, text(o.id, 20), text(o.name, 24), o.game);
      hub.lobbiesChanged();
      return { id };
    },
    unlobby(o) {
      lobbies.remove(text(o.id, 20));
      hub.lobbiesChanged();
    },
    /** Which lobbies somebody may go to. */
    lobbies(o) {
      lobbies.assign(text(o.id, 40), o.lobbies);
      hub.lobbiesChanged();
    },
    watch(o, u) {
      const id = text(o.id, 20);
      if (!lobbies.get(id)) throw new HttpError(404, 'This lobby is gone');
      if (o.on === true) hub.openLink(id, u.id, o.week === true);
      else hub.watch.end(id);
    },

    invite(o, u) {
      if (!isRole(o.role)) throw new HttpError(400, 'Which role?');
      const lobby = text(o.lobby, 20);
      // Somebody may have removed it a moment ago: the invite must not lead to another one.
      if (lobby && !lobbies.get(lobby)) throw new HttpError(404, 'This lobby is gone');
      return { code: auth.invite(u, o.role, o.kid === true, Math.max(1, Math.min(50, Number(o.uses) || 1)), 14, lobby || undefined) };
    },
    uninvite: (o) => ({ ok: db.run('DELETE FROM invites WHERE code = ?', text(o.code, 40)) > 0 }),
    reset: (o) => ({ code: auth.resetCode(text(o.id, 40)) }),
    role(o, u) {
      if (!isRole(o.role)) throw new HttpError(400, 'Which role?');
      if (o.id === u.id) throw new HttpError(400, 'Somebody else has to change your role');
      auth.setRole(text(o.id, 40), o.role, o.kid === true);
      hub.userChanged(text(o.id, 40));
    },
    block(o, u) {
      const id = text(o.id, 40);
      // So there is always an admin left.
      if (id === u.id) throw new HttpError(400, 'You can’t block yourself');
      auth.block(id, o.on === true);
      if (o.on !== true) return;
      ai.stopAll(id);
      hub.putOut(id);
    },

    ai: (o) => ai.configure(o),
    async key(o) {
      await ai.setKey(String(o.key ?? '').trim());
      hub.power(ai.ready);
    },
    proxy(o, _, req) {
      const on = o.on === true;
      // Without a proxy anybody could write these headers, and with a wrong answer nobody could save anything.
      if (on && !req.headers['x-forwarded-for'])
        throw new HttpError(409, 'You are not here through a proxy: it sends no X-Forwarded-For. Open the game by its public address.');
      if (!sameSite(req, on)) throw new HttpError(409, 'This would lock you out, because the proxy changes the name of the host');
      db.setConfig('proxy', (proxy.on = on));
    },
  };

  return async (u: User, req: IncomingMessage, what: string, post: boolean, o: Body): Promise<unknown> => {
    if (!Object.hasOwn(post ? writes : reads, what)) throw new HttpError(404, 'Not found');
    return (post ? await writes[what]!(o, u, req) : await reads[what]!()) ?? { ok: true };
  };
}
