import { db } from "@/db";
import { rooms, messages, photos } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import {
  Appearance, CODE_CHARS, ChatMsg, DEFAULT_APP, Ev, NAMES, PhotoMeta, PlayerNet, Shared, Slot, SyncResponse, other,
} from "@/shared/common";
import { Game, moveGame, startGame, tickGame, viewGame } from "./games";

/* eslint-disable @typescript-eslint/no-explicit-any */
interface PlayerRec { slot: Slot; token: string; lastSeen: number; net: PlayerNet | null }
interface Room {
  code: string; players: Partial<Record<Slot, PlayerRec>>; shared: Omit<Shared, "game">; apps: Record<Slot, Appearance>;
  chat: ChatMsg[]; events: Ev[]; evId: number; chatId: number; game: Game | null; saveTimer: any;
}

const g = globalThis as any;
const cache: Map<string, Room> = g.__cityRooms ?? (g.__cityRooms = new Map());
const ONLINE_MS = 7000;
const STAR_COUNT = 10;

const freshShared = (): Room["shared"] => ({
  music: { track: 0, playing: false, startedAt: 0, offset: 0, volume: 0.8, rev: 0, by: "" },
  show: { open: false, index: 0, playing: false, album: "All", changedAt: 0, rev: 0 },
  rides: {}, preview: null, stars: [], gifts: [], secrets: [], ducks: 0, scores: {}, achievements: [], hide: null, photoRev: 1,
});

export function normCode(c: string) { return String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8); }
const token = () => Array.from({ length: 24 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");

export async function createRoom(): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const code = Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
    const ex = await db.select({ c: rooms.code }).from(rooms).where(eq(rooms.code, code));
    if (!ex.length) { await db.insert(rooms).values({ code, state: {} }); return code; }
  }
  throw new Error("Could not allocate room");
}

export async function getRoom(codeIn: string): Promise<Room | null> {
  const code = normCode(codeIn);
  const hit = cache.get(code);
  if (hit) return hit;
  if (!code) return null;
  const row = await db.select().from(rooms).where(eq(rooms.code, code));
  if (!row.length) return null;
  const st: any = row[0].state || {};
  const sh = freshShared();
  Object.assign(sh, { music: { ...sh.music, ...(st.music || {}) }, stars: st.stars || [], gifts: st.gifts || [], secrets: st.secrets || [], ducks: st.ducks || 0, scores: st.scores || {}, achievements: st.achievements || [] });
  const hist = await db.select().from(messages).where(eq(messages.roomCode, code)).orderBy(desc(messages.id)).limit(80);
  const chat: ChatMsg[] = hist.reverse().map((m, i) => ({ id: i + 1, sender: m.sender as Slot, text: m.text, ts: m.ts.getTime() }));
  const room: Room = {
    code, players: {}, shared: sh, apps: { ...DEFAULT_APP, ...(st.apps || {}) }, chat, events: [], evId: 0, chatId: chat.length, game: null, saveTimer: null,
  };
  cache.set(code, room);
  return room;
}

function save(r: Room) {
  if (r.saveTimer) return;
  r.saveTimer = setTimeout(async () => {
    r.saveTimer = null;
    const s = r.shared;
    try {
      await db.update(rooms).set({ state: { music: s.music, stars: s.stars, gifts: s.gifts, secrets: s.secrets, ducks: s.ducks, scores: s.scores, achievements: s.achievements, apps: r.apps }, updatedAt: new Date() }).where(eq(rooms.code, r.code));
    } catch { /* ignore */ }
  }, 1500);
}

function emit(r: Room, e: Omit<Ev, "id">) {
  r.events.push({ ...e, id: ++r.evId });
  if (r.events.length > 60) r.events.shift();
}
function sysChat(r: Room, text: string) { r.chat.push({ id: ++r.chatId, sender: "system", text, ts: Date.now() }); }
function ach(r: Room, id: string, text: string) {
  if (r.shared.achievements.includes(id)) return;
  r.shared.achievements.push(id); emit(r, { t: "ach", a: text }); save(r);
}
const isOnline = (p: PlayerRec | undefined, now: number) => !!p && now - p.lastSeen < ONLINE_MS;

export async function joinRoom(codeIn: string, pref: Slot | undefined, tok: string | undefined) {
  const r = await getRoom(codeIn);
  if (!r) return { error: "Room not found. Check the code and try again.", status: 404 };
  const now = Date.now();
  if (tok) for (const s of ["rishika", "milind"] as Slot[]) { const p = r.players[s]; if (p && p.token === tok) { p.lastSeen = now; return { code: r.code, slot: s, token: tok }; } }
  const free = (s: Slot) => !r.players[s] || !isOnline(r.players[s], now) && now - (r.players[s]?.lastSeen ?? 0) > 20000;
  let slot: Slot | undefined;
  if (pref && free(pref)) slot = pref;
  else if (!pref) slot = (["rishika", "milind"] as Slot[]).find(free);
  else if (free(other(pref)) && !r.players[pref]) slot = other(pref);
  if (pref && !slot) {
    if (!isOnline(r.players[pref], now)) slot = pref; else if (free(other(pref))) slot = other(pref);
  }
  if (!slot) return { error: "This room already has both players online.", status: 409 };
  const t = token();
  r.players[slot] = { slot, token: t, lastSeen: now, net: r.players[slot]?.net ?? null };
  sysChat(r, `${NAMES[slot]} joined the city`);
  emit(r, { t: "join", slot });
  return { code: r.code, slot, token: t };
}

export async function photoList(code: string): Promise<PhotoMeta[]> {
  const rows = await db.select({ id: photos.id, album: photos.album, caption: photos.caption, takenOn: photos.takenOn, owner: photos.owner, width: photos.width, height: photos.height, inFinale: photos.inFinale, createdAt: photos.createdAt }).from(photos).where(eq(photos.roomCode, code)).orderBy(photos.id);
  return rows.map((p) => ({ ...p, owner: p.owner as Slot, createdAt: p.createdAt.getTime() }));
}

export async function authSlot(codeIn: string, tok: string): Promise<{ r: Room; slot: Slot } | null> {
  const r = await getRoom(codeIn);
  if (!r || !tok) return null;
  for (const s of ["rishika", "milind"] as Slot[]) if (r.players[s]?.token === tok) return { r, slot: s };
  return null;
}
export function bumpPhotos(r: Room) { r.shared.photoRev++; emit(r, { t: "photos" }); }

const clamp = (n: any, a: number, b: number) => Math.max(a, Math.min(b, Number(n) || 0));

export async function handleSync(codeIn: string, body: any): Promise<SyncResponse | { error: string; status: number }> {
  const a = await authSlot(codeIn, String(body?.token || ""));
  if (!a) return { error: "Session expired", status: 401 };
  const { r, slot } = a;
  const now = Date.now();
  const me = r.players[slot]!;
  me.lastSeen = now;
  const n = body.me;
  if (n && typeof n === "object") {
    me.net = {
      x: clamp(n.x, -500, 500), y: clamp(n.y, -50, 300), z: clamp(n.z, -500, 500), ry: Number(n.ry) || 0,
      anim: String(n.anim || "idle").slice(0, 20), spd: clamp(n.spd, 0, 20), expr: String(n.expr || "").slice(0, 12), ride: String(n.ride || "").slice(0, 20), seat: clamp(n.seat, 0, 20),
    };
  }
  const online = (["rishika", "milind"] as Slot[]).filter((s) => isOnline(r.players[s], now));
  const actions: any[] = Array.isArray(body.actions) ? body.actions.slice(0, 20) : [];
  for (const act of actions) {
    try { await applyAction(r, slot, act, now, online); } catch { /* ignore bad action */ }
  }
  // housekeeping
  for (const [id, ride] of Object.entries(r.shared.rides)) {
    for (const s of Object.keys(ride.riders) as Slot[]) if (!isOnline(r.players[s], now)) delete ride.riders[s];
    if (now > ride.startAt + ride.dur + 1500 || !Object.keys(ride.riders).length) delete r.shared.rides[id];
  }
  if (r.shared.hide && !r.shared.hide.found && now > r.shared.hide.endAt) { sysChat(r, `${NAMES[r.shared.hide.hider]} was never found — hider wins!`); emit(r, { t: "hidedone" }); r.shared.hide = null; }
  if (r.game) {
    if (tickGame(r.game, now, online) && r.game.status === "done") { const rs = r.game.result; if (rs) { emit(r, { t: "gamedone" }); } }
  }
  const players: SyncResponse["players"] = {};
  for (const s of ["rishika", "milind"] as Slot[]) {
    const p = r.players[s];
    let hidden = false;
    const h = r.shared.hide;
    if (h && s === h.hider && slot === h.seeker && now < h.startAt + h.hideMs) hidden = true;
    players[s] = { online: isOnline(p, now), net: hidden ? null : p?.net ?? null, app: r.apps[s], lastSeen: p?.lastSeen ?? 0, hidden };
  }
  const cc = Number(body?.cursor?.chat ?? 0), ec = Number(body?.cursor?.ev ?? -1);
  const shared: Shared = { ...r.shared, game: r.game ? viewGame(r.game, slot) : null };
  return {
    now, you: slot, code: r.code, players, shared,
    chat: r.chat.filter((m) => m.id > cc), events: ec < 0 ? [] : r.events.filter((e) => e.id > ec), chatId: r.chatId, evId: r.evId,
  };
}

async function applyAction(r: Room, slot: Slot, a: any, now: number, online: Slot[]) {
  const s = r.shared;
  switch (a.type) {
    case "app": {
      const ap = a.app as Appearance; if (!ap || typeof ap !== "object") return;
      r.apps[slot] = { ...DEFAULT_APP[slot], ...ap, accessories: Array.isArray(ap.accessories) ? ap.accessories.slice(0, 8).map(Number) : [] };
      emit(r, { t: "app", slot }); save(r); break;
    }
    case "chat": {
      const text = String(a.text || "").trim().slice(0, 400); if (!text) return;
      const m: ChatMsg = { id: ++r.chatId, sender: slot, text, ts: now }; r.chat.push(m); if (r.chat.length > 200) r.chat.shift();
      db.insert(messages).values({ roomCode: r.code, sender: slot, text }).catch(() => {});
      break;
    }
    case "emote": emit(r, { t: "emote", slot, a: String(a.name || "").slice(0, 20) }); break;
    case "ping": emit(r, { t: "ping", slot, x: clamp(a.x, -500, 500), z: clamp(a.z, -500, 500), a: String(a.label || "").slice(0, 40) }); break;
    case "fx": emit(r, { t: "fx", slot, a: String(a.name || "").slice(0, 20), x: clamp(a.x, -500, 500), z: clamp(a.z, -500, 500) }); break;
    case "music": {
      const m = s.music, N = 6;
      const pos = () => (m.playing ? now - m.startedAt : m.offset);
      if (a.op === "play") { if (!m.playing) { m.playing = true; m.startedAt = now - m.offset; } }
      else if (a.op === "pause") { if (m.playing) { m.offset = now - m.startedAt; m.playing = false; } }
      else if (a.op === "toggle") { if (m.playing) { m.offset = pos(); m.playing = false; } else { m.playing = true; m.startedAt = now - m.offset; } }
      else if (a.op === "select") { m.track = ((Number(a.track) % N) + N) % N; m.offset = 0; m.playing = true; m.startedAt = now; }
      else if (a.op === "next") { m.track = (m.track + 1) % N; m.offset = 0; m.playing = true; m.startedAt = now; }
      else if (a.op === "prev") { m.track = (m.track + N - 1) % N; m.offset = 0; m.playing = true; m.startedAt = now; }
      m.rev++; m.by = NAMES[slot]; save(r); break;
    }
    case "show": {
      const w = s.show;
      if (a.op === "open") { w.open = true; if (a.album) w.album = String(a.album).slice(0, 40); w.index = Number(a.index) || 0; w.changedAt = now; w.playing = !!a.playing; }
      else if (a.op === "close") { w.open = false; w.playing = false; }
      else if (a.op === "goto") { w.index = Math.max(0, Number(a.index) || 0); w.changedAt = now; if (a.playing !== undefined) w.playing = !!a.playing; }
      else if (a.op === "play") { w.index = Math.max(0, Number(a.index) || 0); w.changedAt = now; w.playing = true; }
      else if (a.op === "pause") { w.index = Math.max(0, Number(a.index) || 0); w.changedAt = now; w.playing = false; }
      else if (a.op === "album") { w.album = String(a.album || "All").slice(0, 40); w.index = 0; w.changedAt = now; }
      w.rev++; break;
    }
    case "ride": {
      if (a.op === "board") {
        const id = String(a.id).slice(0, 20); const dur = clamp(a.dur, 8000, 90000);
        let ride = s.rides[id];
        const partnerOnline = online.includes(other(slot));
        if (!ride || now > ride.startAt + ride.dur) { ride = s.rides[id] = { startAt: now + (partnerOnline ? 9000 : 2500), dur, riders: {} }; if (partnerOnline) emit(r, { t: "ridecall", slot, a: id }); }
        else if (now > ride.startAt) { emit(r, { t: "toast", slot, a: "That ride is already running — wait for the next round!" }); return; }
        ride.riders[slot] = clamp(a.seat, 0, 20);
        if (Object.keys(ride.riders).length >= 2) ride.startAt = Math.min(ride.startAt, now + 2500);
        ach(r, "first_ride", "🎢 First ride together!");
      } else if (a.op === "leave") {
        const ride = s.rides[String(a.id)]; if (ride) { delete ride.riders[slot]; if (!Object.keys(ride.riders).length) delete s.rides[String(a.id)]; }
      }
      break;
    }
    case "preview": {
      if (a.op === "start") s.preview = { startAt: now, remainingMs: clamp(a.remainingMs, 1000, 3600000) };
      else s.preview = null;
      break;
    }
    case "collect": {
      const id = String(a.id).slice(0, 12);
      if (a.kind === "star" && !s.stars.includes(id)) {
        s.stars.push(id); emit(r, { t: "collect", slot, a: "star", n: s.stars.length }); save(r);
        if (s.stars.length === 1) ach(r, "first_star", "⭐ First collectible star");
        if (s.stars.length >= STAR_COUNT) ach(r, "all_stars", "🌟 All stars collected — treasure hunt complete!");
      } else if (a.kind === "gift" && !s.gifts.includes(id)) { s.gifts.push(id); emit(r, { t: "collect", slot, a: "gift", n: s.gifts.length }); save(r); ach(r, "gift", "🎁 Opened a mystery gift"); }
      else if (a.kind === "secret" && !s.secrets.includes(id)) { s.secrets.push(id); emit(r, { t: "collect", slot, a: "secret", n: s.secrets.length }); save(r); ach(r, "secret", "🔎 Found a secret message"); }
      else if (a.kind === "duck") { s.ducks++; emit(r, { t: "collect", slot, a: "duck", n: s.ducks }); if (s.ducks >= 10) ach(r, "ducks", "🦆 Duck whisperer"); save(r); }
      break;
    }
    case "ach": if (typeof a.id === "string" && typeof a.text === "string" && a.id.length < 24) ach(r, a.id, a.text.slice(0, 60)); break;
    case "score": {
      const gid = String(a.game).slice(0, 20); const sc = Number(a.score) || 0; const hb = a.hb !== false;
      const cur = (s.scores[gid] ??= {});
      const prev = cur[slot];
      if (prev === undefined || (hb ? sc > prev : sc < prev)) cur[slot] = sc;
      emit(r, { t: "score", slot, a: gid, n: sc }); save(r);
      if (Object.keys(s.scores).length >= 5) ach(r, "gamer", "🕹️ Played 5 different games");
      break;
    }
    case "hide": {
      if (a.op === "start") {
        if (!online.includes(other(slot))) { emit(r, { t: "toast", slot, a: "Hide & seek needs your partner online." }); return; }
        s.hide = { hider: slot, seeker: other(slot), startAt: now, hideMs: 25000, endAt: now + 25000 + 150000, found: false };
        sysChat(r, `${NAMES[slot]} is hiding! ${NAMES[other(slot)]} counts to 25…`); emit(r, { t: "hide" });
      } else if (a.op === "found" && s.hide && s.hide.seeker === slot) {
        const h = r.players[s.hide.hider]?.net, me = r.players[slot]?.net;
        if (h && me && Math.hypot(h.x - me.x, h.z - me.z) < 5 && Math.abs(h.y - me.y) < 6) {
          sysChat(r, `${NAMES[slot]} found ${NAMES[s.hide.hider]}!`); emit(r, { t: "found", slot }); s.hide = null; ach(r, "seeker", "🙈 Hide & seek champion");
        } else emit(r, { t: "toast", slot, a: "Not close enough — keep searching!" });
      } else if (a.op === "stop") s.hide = null;
      break;
    }
    case "game": {
      if (a.op === "start") {
        const ph = a.game === "guessphoto" ? await photoList(r.code) : [];
        const res = startGame(String(a.game), slot, online, ph, now);
        if ("error" in res) { emit(r, { t: "toast", slot, a: res.error }); return; }
        r.game = res; emit(r, { t: "gamestart", slot, a: res.type });
      } else if (a.op === "move" && r.game) {
        const err = moveGame(r.game, slot, a.move || {}, now);
        if (err) emit(r, { t: "toast", slot, a: err });
        else if (r.game.status === "done" && r.game.result) { emit(r, { t: "gamedone" }); s.scores[r.game.type] ??= {}; const best = s.scores[r.game.type]; for (const p of r.game.players) best[p] = Math.max(best[p] ?? 0, r.game.scores[p]); save(r); ach(r, "gamer1", "🏆 Finished a two-player challenge"); }
      } else if (a.op === "end") r.game = null;
      break;
    }
  }
}

export async function deletePhoto(r: Room, id: number) {
  await db.delete(photos).where(eq(photos.id, id));
  bumpPhotos(r);
}
