// What the players see of a room: the world and its look, the models and texts of the script, and the messages with all that is new.
import type { Vec3 } from '../shared/physics.ts';
import { isColor } from '../shared/look.ts';
import { MODELS, type ModelDef } from '../shared/models.ts';
import { LIMBS } from '../shared/protocol.ts';
import type { GameEvent, GreyView, Hud, OwnModel, ServerMsg, WorldView } from '../shared/protocol.ts';
import { rideOf, type Actor, type Ent, type Viewer } from './actors.ts';
import { cleanWorld, r2, r3, r4, vec, words } from './clean.ts';
import type { Room } from './room.ts';
import { Sheets } from './sheets.ts';

/** What tells where somebody is, and that they are busy there. Of who is hidden, only those get it who see something that is with them. */
const PLACE = new Set(['p', 'r', 'pitch', 'on', 'f']);
/** And what tells it of a thing that is with them. */
const WITH = ['p', 'r', 'to', 'by'] as const;
const NOWHERE = '"p":[0,-60,0],"r":0,"pitch":0,"on":0,"f":1';

/** A message that is already JSON. */
export class Raw {
  json: string;
  constructor(json: string) {
    this.json = json;
  }
}

export class View {
  viewers = new Map<string, Viewer>();
  view: WorldView = {};
  private ownModels = new Map<string, ModelDef>();
  /** What has changed in the view since the last message. */
  private viewNews: WorldView | null = null;
  /** Things whose place nobody gets. */
  private secret = new Set<number>();
  /** The world without colour, and what has changed in it since the last message: each cell once, or all of it. */
  grey: { view: Omit<GreyView, 'cells'>; cells: Uint8Array } | null = null;
  greyNews = new Map<number, number>();
  greyAll = false;
  /** When it was sent as a whole. The browsers plant a meadow for it, so not more than once a second. */
  private greyT = -Infinity;
  sheets: Sheets;
  hudAll: Hud = {};
  hudOne = new Map<number, Hud>();
  left: number[] = [];
  /** Things that were taken away while they moved, with their last place: an arrow is seen until it is there. */
  ended = new Map<number, Vec3>();
  /** Public numbers by id, also of characters that have left. */
  pubOf = new Map<number, number>();
  private room: Room;

  constructor(room: Room) {
    this.room = room;
    this.sheets = new Sheets(room);
  }

  model(name: string | null | undefined): ModelDef | null {
    return name ? (this.ownModels.get(name) ?? (Object.hasOwn(MODELS, name) ? MODELS[name]! : null)) : null;
  }

  /** A model that a script has made out of simple parts. The browsers get it with the world. */
  /** One of its own comes before ours with the same name, so a new one of ours breaks no game. But what moves by itself is ours. */
  addModel(name: string, o: Record<string, unknown>) {
    if (!name || name.length > 40 || (Object.hasOwn(MODELS, name) && (MODELS[name]!.group === 'ride' || ['squirrel', 'bird'].includes(name))))
      return this.room.error('model', 'the name "' + name.slice(0, 40) + '" is taken or too long');
    if (this.ownModels.size >= 60) return this.room.error('model', 'at most 60 models');
    const abs = (v: unknown) => vec(v).map((x) => Math.max(0.01, Math.min(60, Math.abs(x)))) as Vec3;
    const all = o.parts as Record<string, unknown>[];
    if (all.length > 80) this.room.error('model', 'at most 80 parts, and "' + name + '" has ' + all.length);
    const parts = all.slice(0, 80).map((p): OwnModel['parts'][number] => ({
      shape: this.part(p.shape),
      ...(isColor(p.color) || p.color === 'A' || p.color === 'B' ? { color: p.color as string } : {}),
      at: vec(p.at).map(r3) as Vec3,
      size: abs(p.size).map(r3) as Vec3,
      ...(p.turn ? { turn: vec(p.turn) } : {}),
      ...(['glow', 'metal', 'glass'].includes(p.mat as string) ? { mat: p.mat as 'glow' } : {}),
      ...(LIMBS.includes(p.limb as 'leg') ? { limb: p.limb as 'leg' } : {}),
    }));
    const solid = o.solid === 'cyl' ? 'cyl' : o.solid ? 'box' : null;
    const size = abs(o.size);
    const made = { size, solid, parts };
    const old = this.view.models?.[name];
    // The browsers have built the first one already.
    if (old) return JSON.stringify(old) === JSON.stringify(made) ? undefined : this.room.error('model', 'there is already another "' + name + '"');
    this.ownModels.set(name, { size, group: 'own', ...(solid ? { solid } : {}) });
    this.show('models', { ...this.view.models, [name]: made });
  }

  private part(shape: unknown): OwnModel['parts'][number]['shape'] {
    const all = ['box', 'cyl', 'slant', 'sphere', 'cone', 'ring', 'rock'] as const;
    if (shape !== undefined) this.room.known('shape', all, words(shape, 20));
    return all.find((s) => s === shape) ?? 'box';
  }

  changeWorld(o: Record<string, unknown>) {
    if (!o || typeof o !== 'object') return;
    const g = o.ground as { on?: boolean } | undefined;
    if (g && typeof g.on === 'boolean' && g.on !== (this.room.world.ground !== null)) {
      this.room.world.ground = g.on ? 0 : null;
      this.room.nav.reset();
    }
    if (o.move && typeof o.move === 'object')
      for (const k of ['speed', 'sprint', 'jump', 'gravity', 'grip'] as const) {
        const v = (o.move as Record<string, unknown>)[k];
        if (typeof v === 'number') this.room.move[k] = Math.max(0.01, Math.min(60, v));
      }
    const { move: _, ...rest } = o;
    const { camera, ...clean } = cleanWorld(rest, (text) => this.room.error('world', text));
    for (const [k, v] of Object.entries(clean)) {
      const base = (this.view as Record<string, unknown>)[k] ?? (this.room.realm as unknown as Record<string, unknown>)[k];
      this.show(k, v && typeof v === 'object' && !Array.isArray(v) && base && typeof base === 'object' ? { ...base, ...v } : v);
    }
    if (camera) this.show('camera', (this.room.camera = camera));
    // Each change has a fade of its own, or none.
    if (this.viewNews && clean.fade === undefined) this.show('fade', 0);
  }

  show(k: string, v: unknown) {
    const view = this.view as Record<string, unknown>;
    if (JSON.stringify(view[k]) === JSON.stringify(v)) return;
    view[k] = v;
    this.viewNews = { ...this.viewNews, [k]: v };
  }

  /** by: whoever does it. Who must not know where they are doesn't hear of it. */
  all(ev: GameEvent, by?: Actor) {
    for (const v of this.viewers.values()) if (v.events.length < 300 && !(by?.hidden && v.blind.has(by.id))) v.events.push(ev);
  }

  /** The strike of somebody, whose own browser may have shown it already. */
  strike(ev: Extract<GameEvent, { e: 'swing' | 'sound' }>, by: Actor) {
    for (const v of this.viewers.values())
      if (v.events.length < 300 && !(by.hidden && v.blind.has(by.id))) v.events.push(v.actor === by ? { ...ev, own: 1 } : ev);
  }

  at(n: string, p: Vec3, v: number, by?: Actor) {
    this.all({ e: 'sound', n, p: p.map(r2) as Vec3, v }, by);
  }

  private heading(a: Actor): number {
    if (Math.hypot(a.c.vx, a.c.vz) > 0.7) a.headed = Math.atan2(-a.c.vx, -a.c.vz);
    return a.headed;
  }

  actorView(a: Actor): Record<string, unknown> {
    const secret = this.room.anonymous;
    return {
      p: [r2(a.c.x), r2(a.c.y), r2(a.c.z)],
      // Who stands and looks around is a person, so then it stays as they walked. Nobody would see it anyway.
      r: r2(secret && !a.weapon && (a.view.pose ?? 'stand') === 'stand' ? this.heading(a) : a.yaw),
      // Bots look straight ahead when they walk, so this would tell who is no bot.
      pitch: secret ? 0 : r2(a.pitch),
      name: a.nameHidden || secret ? null : a.name || null,
      look: a.look,
      team: secret ? -1 : a.team,
      teamColor: secret ? null : (this.room.teams[a.team]?.color ?? null),
      f: this.room.flags(a) & (secret ? ~32 : ~0),
      hp: a.maxHp > 0 && !secret ? Math.round(a.hp) : null,
      maxHp: secret ? 0 : a.maxHp,
      emote: a.emote,
      pose: rideOf(a) === 'glide' ? (a.c.ground ? 'stand' : 'hang') : rideOf(a) && a.ride !== 'sled' ? 'sit' : 'stand',
      ride: rideOf(a),
      paint: null,
      weapon: a.weapon?.model ?? null,
      draw: Math.round(a.draw * 20) / 20,
      hidden: a.hidden,
      say: a.say,
      scale: a.scale,
      glow: null,
      ...a.view,
      on: a.c.on && this.room.ents.get(a.c.on)?.glided === this.room.ticks ? a.c.on : 0,
    };
  }

  snapshots() {
    if (!this.viewers.size) {
      for (const e of this.room.ents.values()) e.dirty = null;
      this.greyNews.clear();
      this.sheets.sent();
      for (const id of this.left.splice(0)) this.pubOf.delete(id);
      this.ended.clear();
      return;
    }
    const full = new Map<number, string>();
    const patch = new Map<number, string>();
    // The same without the place, of those who are hidden.
    const blindFull = new Map<number, string>();
    const blindPatch = new Map<number, string>();
    for (const a of this.room.actors.values()) {
      const parts: string[] = [];
      const all: string[] = [];
      const blindParts: string[] = [];
      const blindAll: string[] = [];
      for (const [k, v] of Object.entries(this.actorView(a))) {
        const s = JSON.stringify(v ?? null);
        const part = '"' + k + '":' + s;
        all.push(part);
        if (!PLACE.has(k)) blindAll.push(part);
        if (a.sent.get(k) !== s) {
          a.sent.set(k, s);
          parts.push(part);
          if (!PLACE.has(k)) blindParts.push(part);
        }
      }
      full.set(a.id, '"' + a.pub + '":{' + all.join(',') + '}');
      if (parts.length) patch.set(a.id, '"' + a.pub + '":{' + parts.join(',') + '}');
      if (!a.hidden) continue;
      blindFull.set(a.id, '"' + a.pub + '":{' + [NOWHERE, ...blindAll].join(',') + '}');
      if (blindParts.length) blindPatch.set(a.id, '"' + a.pub + '":{' + blindParts.join(',') + '}');
    }
    // What is fixed to them or in their hands shows where they are: the dog that somebody plays, or a treasure that floats.
    const tells = [...this.room.ents.values()].filter((e) => !e.v.hidden && (e.holder ?? e.stuck?.a)?.hidden);
    const entFull = new Map<number, string>();
    const entPatch = new Map<number, string>();
    for (const e of this.room.ents.values()) {
      // A hidden thing on somebody hidden would tell it, too.
      if (e.v.hidden && (e.holder ?? e.stuck?.a)?.hidden) {
        this.secret.add(e.id);
        if (e.dirty) for (const k of WITH) delete e.dirty[k];
      } else if (this.secret.delete(e.id)) for (const k of WITH) ((e.dirty ??= {}) as Record<string, unknown>)[k] = e.v[k] ?? null;
      if (e.dirty && Object.keys(e.dirty).length) {
        entPatch.set(e.id, '"' + e.id + '":' + JSON.stringify(e.dirty));
        e.dirty = null;
      }
    }
    const fullOf = (e: Ent) => {
      let s = entFull.get(e.id);
      if (!s) entFull.set(e.id, (s = '"' + e.id + '":' + JSON.stringify(this.secret.has(e.id) ? { ...e.v, p: [0, -60, 0], r: 0, to: null, by: null } : e.v)));
      return s;
    };
    const rows = this.room.o.lobby ? null : this.room.rows().map((r) => (this.room.anonymous ? { ...r, id: 0, alive: true, team: -1 } : r));
    // The order of the list must not tell who was here first.
    const crowd = [...this.room.actors.values()];
    if (this.room.anonymous) crowd.sort((x, y) => x.pub - y.pub);
    const begins = this.room.phase === 'countdown' ? Math.ceil(3.6 - this.room.phaseT) : null;
    const time = this.room.timeLeft === null ? null : Math.ceil(this.room.timeLeft);
    const phase = this.room.manifest.counts && this.room.phase === 'play' && this.room.time < this.room.manifest.counts ? 'intro' : this.room.phase;

    // Whoever is new gets the whole grid, the others what has changed.
    const greyFull = () => JSON.stringify(this.grey && { ...this.grey.view, cells: this.grey.cells.join('') });
    const greyNow = this.greyAll && this.room.time - this.greyT >= 1;
    if (greyNow) this.greyT = this.room.time;
    // Where a lot has changed, all of it is shorter.
    const much = this.greyNews.size > (this.grey?.cells.length ?? 0) / 3;
    const greyPatch = greyNow || (!this.greyAll && much) ? greyFull() : !this.greyAll && this.greyNews.size ? JSON.stringify([...this.greyNews].flat()) : '';

    for (const v of this.viewers.values()) {
      const me = v.actor;
      const a: string[] = [];
      for (const x of crowd) {
        const known = !x.hidden || x === me || tells.some((e) => (e.holder ?? e.stuck?.a) === x && (!e.only || (me !== null && e.only.has(me.id))));
        const all = known ? full : blindFull;
        const news = known ? patch : blindPatch;
        // Who comes back into sight is somewhere else by now.
        const found = known && v.blind.delete(x.id);
        if (!known) v.blind.add(x.id);
        if (!v.actors.has(x.id) || found) {
          v.actors.add(x.id);
          a.push(all.get(x.id)!);
        } else if (news.has(x.id)) a.push(news.get(x.id)!);
      }
      for (const id of v.actors)
        if (!this.room.actors.has(id)) {
          v.actors.delete(id);
          v.blind.delete(id);
          a.push('"' + this.pubOf.get(id) + '":null');
        }
      const e: string[] = [];
      const c: string[] = [];
      for (const x of this.room.ents.values()) {
        const sees = !x.only || (me !== null && x.only.has(me.id));
        const paint = sees && this.sheets.news(x.id, !v.things.has(x.id));
        if (paint) c.push('"' + x.id + '":' + JSON.stringify(paint));
        if (sees && !v.things.has(x.id)) {
          v.things.add(x.id);
          e.push(fullOf(x));
        } else if (!sees && v.things.has(x.id)) {
          v.things.delete(x.id);
          e.push('"' + x.id + '":null');
        } else if (sees && entPatch.has(x.id)) e.push(entPatch.get(x.id)!);
      }
      for (const id of v.things)
        if (!this.room.ents.has(id)) {
          this.secret.delete(id);
          v.things.delete(id);
          const p = this.ended.get(id);
          e.push('"' + id + '":' + (p ? JSON.stringify({ p, gone: true }) : 'null'));
        }
      let out = '{"t":"s","k":' + (this.room.ticks + this.room.skew);
      if (a.length) out += ',"a":{' + a.join(',') + '}';
      if (e.length) out += ',"e":{' + e.join(',') + '}';
      if (c.length) out += ',"c":{' + c.join(',') + '}';
      if (me) {
        const c = me.c;
        const using = me.using?.v.hold ? Math.min(1, me.used / me.using.v.hold) : 0;
        const s = JSON.stringify({
          ack: me.ack,
          s: [
            r3(c.x),
            r3(c.y),
            r3(c.z),
            r3(c.vx),
            r3(c.vy),
            r3(c.vz),
            c.ground ? 1 : 0,
            r3(c.air),
            c.on,
            r3(c.fx),
            r3(c.fz),
            ...(rideOf(me) === 'plane' ? [r4(c.yaw), r4(c.nose), r4(c.tank), r4(c.loop)] : []),
          ],
          params: this.room.params(me),
          hp: me.maxHp > 0 ? [Math.ceil(me.hp), me.maxHp] : null,
          ammo: me.weapon && me.weapon.kind !== 'melee' && me.ammo >= 0 ? me.ammo : null,
          blow: this.room.shots.blow(me),
          using: r2(using),
          near: me.using?.id ?? (me.dead || me.frozen || this.room.phase !== 'play' ? null : (this.room.findUse(me)?.id ?? null)),
        });
        if (s !== v.me) {
          v.me = s;
          out += ',"me":' + s;
        }
      }
      if (v.events.length) out += ',"ev":' + JSON.stringify(v.events);
      v.events = [];
      const news = v.fresh ? this.view : this.viewNews;
      if (news && Object.keys(news).length) out += ',"w":' + JSON.stringify(news);
      const grey = v.fresh && this.grey ? greyFull() : greyPatch;
      if (grey) out += ',"g":' + grey;
      const hud = JSON.stringify({ ...this.hudAll, ...(me ? this.hudOne.get(me.id) : {}) });
      if (hud !== v.hud) {
        v.hud = hud;
        out += ',"hud":' + hud;
      }
      const top = JSON.stringify({
        time: this.room.phase === 'countdown' ? begins : time,
        scores: rows,
        you: me?.pub ?? null,
        phase,
        paused: this.room.paused,
      });
      if (v.top !== top) {
        v.top = top;
        out += ',"top":' + top;
      }
      v.fresh = false;
      this.room.o.send(v.pid, new Raw(out + '}') as unknown as ServerMsg);
    }
    for (const id of this.left.splice(0)) this.pubOf.delete(id);
    this.viewNews = null;
    this.ended.clear();
    this.sheets.sent();
    this.greyNews.clear();
    if (greyNow) this.greyAll = false;
  }
}
