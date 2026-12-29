import { DRAW_WORDS, GameView, KNOWS, PhotoMeta, Slot, TRIVIA, WORDS, NAMES, other } from "@/shared/common";

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Game {
  id: string; type: string; status: "playing" | "done"; turn: Slot | null; scores: Record<Slot, number>;
  players: Slot[]; bot: boolean; botSlot: Slot; data: any; secret: any; msg: string;
  result: null | { winner: Slot | "draw"; text: string }; rev: number; botAt: number;
}

const rnd = (n: number) => Math.floor(Math.random() * n);
const shuffle = <T,>(a: T[]): T[] => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = rnd(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const BOT_TYPES = ["ttt", "c4", "rps", "memory", "reaction", "trivia", "knows", "word"];
export const GAME_TYPES = [...BOT_TYPES, "draw", "guessphoto"];

function fmtMonth(d: string) {
  const dt = new Date(d + "T00:00:00Z");
  if (isNaN(dt.getTime())) return d;
  return dt.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function startGame(type: string, starter: Slot, online: Slot[], photos: PhotoMeta[], now: number): Game | { error: string } {
  if (!GAME_TYPES.includes(type)) return { error: "Unknown game" };
  const bot = online.length < 2 && BOT_TYPES.includes(type);
  if (online.length < 2 && !bot && type !== "guessphoto") return { error: "This game needs your partner online." };
  const players: Slot[] = bot || online.length >= 2 ? [starter, other(starter)] : [starter];
  const g: Game = {
    id: Math.random().toString(36).slice(2, 9), type, status: "playing", turn: starter, scores: { rishika: 0, milind: 0 },
    players, bot, botSlot: other(starter), data: {}, secret: {}, msg: "", result: null, rev: 1, botAt: now + 1200,
  };
  const d = g.data;
  switch (type) {
    case "ttt": d.board = Array(9).fill(""); d.marks = { [starter]: "X", [other(starter)]: "O" }; break;
    case "c4": d.board = Array.from({ length: 6 }, () => Array(7).fill("")); break;
    case "rps": d.locked = {}; d.last = null; d.round = 1; g.secret.picks = {}; break;
    case "memory": {
      const em = shuffle(["🌹", "🎈", "🍰", "🌙", "⭐", "🦆", "🎧", "🍓"]);
      const cards = shuffle([...em, ...em]);
      g.secret.cards = cards; d.shown = Array(16).fill(null); d.matched = []; d.flipped = []; d.hideAt = 0; g.secret.seen = {};
      break;
    }
    case "reaction": d.round = 1; d.rounds = 5; d.phase = "wait"; d.times = {}; d.last = null; g.secret.goAt = now + 2500 + rnd(3000); d.nextAt = 0; break;
    case "trivia": {
      const qs = shuffle(TRIVIA.map((_, i) => i)).slice(0, 8);
      d.qs = qs.map((i) => ({ q: TRIVIA[i].q, o: TRIVIA[i].o })); g.secret.ans = qs.map((i) => TRIVIA[i].a);
      d.i = 0; d.answered = {}; d.reveal = null; d.nextAt = 0; g.secret.picks = {}; break;
    }
    case "guessphoto": {
      const dated = photos.filter((p) => p.takenOn);
      const capt = photos.filter((p) => p.caption);
      const qs: any[] = []; const ans: number[] = [];
      for (const p of shuffle(photos)) {
        if (qs.length >= 6) break;
        if (p.takenOn) {
          const correct = fmtMonth(p.takenOn);
          const opts = new Set<string>([correct]);
          const pool = dated.map((x) => fmtMonth(x.takenOn));
          for (const o of shuffle(pool)) if (opts.size < 4) opts.add(o);
          const base = new Date(p.takenOn + "T00:00:00Z");
          let k = 1;
          while (opts.size < 4 && k < 30) { const t = new Date(base); t.setUTCMonth(t.getUTCMonth() + (k % 2 ? k : -k)); opts.add(fmtMonth(t.toISOString().slice(0, 10))); k++; }
          const o = shuffle([...opts]);
          qs.push({ q: "When was this photograph taken?", o, photoId: p.id }); ans.push(o.indexOf(correct));
        } else if (p.caption && capt.length >= 2) {
          const opts = shuffle([p.caption, ...shuffle(capt.filter((c) => c.id !== p.id).map((c) => c.caption)).slice(0, 3)]);
          qs.push({ q: "Which caption belongs to this photograph?", o: opts, photoId: p.id }); ans.push(opts.indexOf(p.caption));
        }
      }
      if (!qs.length) return { error: "Upload photographs with dates (or captions) in Our Memories first." };
      d.qs = qs; g.secret.ans = ans; d.i = 0; d.answered = {}; d.reveal = null; d.nextAt = 0; g.secret.picks = {}; break;
    }
    case "knows": {
      const qs = shuffle(KNOWS.map((_, i) => i)).slice(0, 6);
      d.qs = qs.map((i) => KNOWS[i]); d.i = 0; d.subject = starter; d.phase = "subject"; d.reveal = null; d.nextAt = 0; g.secret.self = -1;
      g.turn = starter; break;
    }
    case "word": {
      d.wrong = []; d.max = 6; d.phase = bot ? "guess" : "set";
      d.setter = bot ? g.botSlot : starter; d.guesser = other(d.setter);
      g.turn = d.phase === "set" ? d.setter : d.guesser;
      if (bot) { g.secret.word = WORDS[rnd(WORDS.length)]; d.masked = g.secret.word.split("").map(() => ""); }
      break;
    }
    case "draw": {
      d.drawer = starter; d.guesser = other(starter); g.secret.word = DRAW_WORDS[rnd(DRAW_WORDS.length)]; d.strokes = []; d.guesses = []; d.endsAt = now + 90000; g.turn = null; break;
    }
  }
  g.msg = g.bot ? `Practising against City Bot (${NAMES[g.botSlot]}'s seat)` : "";
  return g;
}

function finish(g: Game, winner: Slot | "draw", text: string) {
  g.status = "done"; g.result = { winner, text }; g.turn = null;
}

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
function tttWinner(b: string[]) { for (const [a, c, d] of LINES) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a]; return ""; }

function c4Win(b: string[][], r: number, c: number, who: string) {
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    let n = 1; const cells: number[][] = [[r, c]];
    for (const s of [1, -1]) { let rr = r + dr * s, cc = c + dc * s; while (rr >= 0 && rr < 6 && cc >= 0 && cc < 7 && b[rr][cc] === who) { n++; cells.push([rr, cc]); rr += dr * s; cc += dc * s; } }
    if (n >= 4) return cells;
  }
  return null;
}
function c4Drop(b: string[][], col: number) { for (let r = 5; r >= 0; r--) if (!b[r][col]) return r; return -1; }

export function moveGame(g: Game, slot: Slot, m: any, now: number): string | null {
  if (g.status !== "playing") return "Game over";
  const d = g.data;
  if (!g.players.includes(slot)) return "Not in this game";
  switch (g.type) {
    case "ttt": {
      if (g.turn !== slot) return "Not your turn";
      const i = Number(m.i); if (!(i >= 0 && i < 9) || d.board[i]) return "Invalid";
      d.board[i] = d.marks[slot];
      const w = tttWinner(d.board);
      if (w) { g.scores[slot]++; finish(g, slot, `${NAMES[slot]} wins!`); }
      else if (d.board.every((x: string) => x)) finish(g, "draw", "It's a draw!");
      else g.turn = other(slot);
      g.botAt = now + 800; break;
    }
    case "c4": {
      if (g.turn !== slot) return "Not your turn";
      const col = Number(m.col); if (!(col >= 0 && col < 7)) return "Invalid";
      const r = c4Drop(d.board, col); if (r < 0) return "Column full";
      d.board[r][col] = slot; d.last = [r, col];
      const w = c4Win(d.board, r, col, slot);
      if (w) { d.win = w; g.scores[slot]++; finish(g, slot, `${NAMES[slot]} connected four!`); }
      else if (d.board[0].every((x: string) => x)) finish(g, "draw", "Board full — a draw!");
      else g.turn = other(slot);
      g.botAt = now + 900; break;
    }
    case "rps": {
      if (g.secret.picks[slot]) return "Already picked";
      if (!["rock", "paper", "scissors"].includes(m.pick)) return "Invalid";
      g.secret.picks[slot] = m.pick; d.locked[slot] = true; g.botAt = now + 700;
      rpsResolve(g); break;
    }
    case "memory": {
      if (g.turn !== slot || d.hideAt) return "Wait";
      const i = Number(m.i); if (!(i >= 0 && i < 16) || d.shown[i] || d.flipped.includes(i)) return "Invalid";
      memFlip(g, i, now); break;
    }
    case "reaction": {
      if (d.phase === "result") return "Wait";
      if (d.phase === "wait") { d.times[slot] = -1; }
      else if (d.phase === "go" && d.times[slot] === undefined) d.times[slot] = now - g.secret.goAt;
      reactResolve(g, now); break;
    }
    case "trivia": case "guessphoto": {
      if (d.reveal || d.answered[slot]) return "Wait";
      g.secret.picks[slot] = Number(m.pick); d.answered[slot] = true; g.botAt = now + 1500; quizResolve(g, now); break;
    }
    case "knows": {
      if (d.reveal) return "Wait";
      const guesser = other(d.subject);
      if (d.phase === "subject" && slot === d.subject) { g.secret.self = Number(m.pick); d.phase = "guess"; g.turn = guesser; g.botAt = now + 1500; }
      else if (d.phase === "guess" && slot === guesser) { knowsReveal(g, Number(m.pick), now); }
      else return "Wait";
      break;
    }
    case "word": {
      if (d.phase === "set" && slot === d.setter) {
        const w = String(m.word || "").toLowerCase().replace(/[^a-z]/g, "");
        if (w.length < 3 || w.length > 12) return "Use 3–12 letters";
        g.secret.word = w; d.masked = w.split("").map(() => ""); d.phase = "guess"; g.turn = d.guesser;
      } else if (d.phase === "guess" && slot === d.guesser) {
        const l = String(m.letter || "").toLowerCase().slice(0, 1);
        if (!/[a-z]/.test(l) || d.wrong.includes(l) || d.masked.includes(l)) return "Invalid";
        const w: string = g.secret.word;
        if (w.includes(l)) { d.masked = d.masked.map((x: string, i: number) => (w[i] === l ? l : x)); }
        else d.wrong.push(l);
        if (!d.masked.includes("")) { g.scores[d.guesser as Slot]++; finish(g, d.guesser as Slot, `${NAMES[d.guesser as Slot]} guessed "${w}"!`); }
        else if (d.wrong.length >= d.max) { g.scores[d.setter as Slot]++; d.word = w; finish(g, d.setter as Slot, `Out of tries! The word was "${w}".`); }
      } else return "Wait";
      break;
    }
    case "draw": {
      if (slot === d.drawer) {
        if (m.clear) d.strokes = [];
        else if (m.stroke && Array.isArray(m.stroke.p)) { d.strokes.push({ c: String(m.stroke.c).slice(0, 12), w: Math.min(30, Number(m.stroke.w) || 4), p: m.stroke.p.slice(0, 600) }); if (d.strokes.length > 400) d.strokes.shift(); }
      } else {
        const t = String(m.guess || "").trim().toLowerCase().slice(0, 30); if (!t) return "Invalid";
        d.guesses.push({ slot, t });
        if (t === g.secret.word) { g.scores[slot]++; g.scores[d.drawer as Slot]++; d.word = g.secret.word; finish(g, slot, `Guessed it: "${g.secret.word}"!`); }
      }
      break;
    }
  }
  g.rev++;
  return null;
}

function rpsResolve(g: Game) {
  const p = g.secret.picks, d = g.data;
  const [a, b] = g.players;
  if (!p[a] || !p[b]) return;
  const beats: any = { rock: "scissors", paper: "rock", scissors: "paper" };
  let w: Slot | "draw" = "draw";
  if (p[a] !== p[b]) w = beats[p[a]] === p[b] ? a : b;
  if (w !== "draw") g.scores[w]++;
  d.last = { picks: { ...p }, winner: w }; g.secret.picks = {}; d.locked = {}; d.round++;
  if (g.scores[a] >= 2 || g.scores[b] >= 2) { const win = g.scores[a] > g.scores[b] ? a : b; finish(g, win, `${NAMES[win]} takes the match!`); }
}

function memFlip(g: Game, i: number, now: number) {
  const d = g.data;
  d.shown[i] = g.secret.cards[i]; g.secret.seen[i] = g.secret.cards[i]; d.flipped.push(i); g.botAt = now + 900;
  if (d.flipped.length === 2) {
    const [a, b] = d.flipped;
    if (g.secret.cards[a] === g.secret.cards[b]) {
      d.matched.push(a, b); g.scores[g.turn as Slot]++; d.flipped = [];
      if (d.matched.length === 16) {
        const [x, y] = g.players;
        finish(g, g.scores[x] === g.scores[y] ? "draw" : g.scores[x] > g.scores[y] ? x : y, "All pairs found!");
      }
    } else d.hideAt = now + 1200;
  }
}

function reactResolve(g: Game, now: number, force = false) {
  const d = g.data;
  const done = g.players.every((p) => d.times[p] !== undefined);
  if (!done && !force) return;
  const [a, b] = g.players;
  const ok = (s: Slot) => d.times[s] !== undefined && d.times[s] >= 0;
  let w: Slot | "draw" = "draw";
  if (ok(a) && (!ok(b) || d.times[a] < d.times[b])) w = a; else if (ok(b) && (!ok(a) || d.times[b] < d.times[a])) w = b;
  if (w !== "draw") g.scores[w]++;
  d.last = { times: { ...d.times }, winner: w }; d.phase = "result"; d.nextAt = now + 2400;
}

function quizResolve(g: Game, now: number, force = false) {
  const d = g.data;
  const needed = g.players.filter((p) => !(g.bot && p === g.botSlot));
  const all = g.players.every((p) => d.answered[p]);
  if (!all && !force) return;
  void needed;
  const a = g.secret.ans[d.i];
  d.reveal = { a, picks: { ...g.secret.picks } };
  for (const p of g.players) if (g.secret.picks[p] === a) g.scores[p]++;
  d.nextAt = now + 2600;
}

function knowsReveal(g: Game, guess: number, now: number) {
  const d = g.data; const guesser = other(d.subject as Slot);
  const hit = guess === g.secret.self;
  if (hit) g.scores[guesser]++;
  d.reveal = { self: g.secret.self, guess, hit, guesser }; d.nextAt = now + 3200;
}

export function tickGame(g: Game, now: number, online: Slot[]) {
  if (g.status !== "playing") return false;
  const d = g.data; let ch = false;
  const botTurn = g.bot && now >= g.botAt;
  const bs = g.botSlot;
  switch (g.type) {
    case "ttt": if (botTurn && g.turn === bs) {
      const b: string[] = d.board; const me = d.marks[bs], op = d.marks[other(bs)];
      const find = (mk: string) => { for (const [x, y, z] of LINES) { const l = [b[x], b[y], b[z]]; if (l.filter((v) => v === mk).length === 2 && l.includes("")) return [x, y, z][l.indexOf("")]; } return -1; };
      let i = find(me); if (i < 0) i = find(op);
      if (i < 0 && !b[4]) i = 4;
      if (i < 0) { const f = b.map((v, k) => (v ? -1 : k)).filter((k) => k >= 0); i = f[rnd(f.length)]; }
      moveGame(g, bs, { i }, now); ch = true;
    } break;
    case "c4": if (botTurn && g.turn === bs) {
      const b: string[][] = d.board; const cols = [3, 2, 4, 1, 5, 0, 6].filter((c) => c4Drop(b, c) >= 0);
      let pick = -1;
      for (const who of [bs, other(bs)]) {
        for (const c of cols) { const r = c4Drop(b, c); b[r][c] = who; const w = c4Win(b, r, c, who); b[r][c] = ""; if (w) { pick = c; break; } }
        if (pick >= 0) break;
      }
      if (pick < 0) pick = rnd(3) === 0 ? cols[rnd(cols.length)] : cols[0];
      moveGame(g, bs, { col: pick }, now); ch = true;
    } break;
    case "rps": if (botTurn && !g.secret.picks[bs] && g.secret.picks[other(bs)]) { moveGame(g, bs, { pick: ["rock", "paper", "scissors"][rnd(3)] }, now); ch = true; } break;
    case "memory":
      if (d.hideAt && now >= d.hideAt) { d.shown = d.shown.map((v: any, i: number) => (d.matched.includes(i) ? v : null)); d.flipped = []; d.hideAt = 0; g.turn = other(g.turn as Slot); g.botAt = now + 900; ch = true; }
      else if (botTurn && g.turn === bs && !d.hideAt) {
        const seen: Record<number, string> = g.secret.seen; let i = -1;
        const avail = (k: number) => !d.matched.includes(k) && !d.flipped.includes(k);
        if (d.flipped.length === 1) {
          const f = d.flipped[0]; const em = g.secret.cards[f];
          i = Object.keys(seen).map(Number).find((k) => avail(k) && seen[k] === em) ?? -1;
        } else {
          const ks = Object.keys(seen).map(Number).filter(avail);
          for (const k of ks) { const m = ks.find((o) => o !== k && seen[o] === seen[k]); if (m !== undefined) { i = k; break; } }
        }
        if (i < 0) { const f = [...Array(16).keys()].filter((k) => avail(k) && seen[k] === undefined); const pool = f.length ? f : [...Array(16).keys()].filter(avail); i = pool[rnd(pool.length)]; }
        moveGame(g, bs, { i }, now); ch = true;
      } break;
    case "reaction":
      if (d.phase === "wait" && now >= g.secret.goAt && !Object.keys(d.times).length) { d.phase = "go"; ch = true; }
      else if (d.phase === "wait" && now >= g.secret.goAt) { d.phase = "go"; ch = true; }
      if (d.phase === "go") {
        if (g.bot && d.times[bs] === undefined && now - g.secret.goAt > 280 + (g.rev % 5) * 40) { d.times[bs] = now - g.secret.goAt; ch = true; reactResolve(g, now); }
        else if (now - g.secret.goAt > 3500) { for (const p of g.players) if (d.times[p] === undefined) d.times[p] = 99999; reactResolve(g, now, true); ch = true; }
      } else if (d.phase === "wait" && g.players.some((p) => d.times[p] === -1)) {
        // false start: resolve once everyone has acted or after go
        for (const p of g.players) if (d.times[p] === undefined && now >= g.secret.goAt) d.times[p] = 99999;
        if (g.players.every((p) => d.times[p] !== undefined)) { reactResolve(g, now); ch = true; }
      }
      if (d.phase === "result" && now >= d.nextAt) {
        if (d.round >= d.rounds) { const [x, y] = g.players; finish(g, g.scores[x] === g.scores[y] ? "draw" : g.scores[x] > g.scores[y] ? x : y, "Reflexes tested!"); }
        else { d.round++; d.phase = "wait"; d.times = {}; g.secret.goAt = now + 2200 + rnd(3200); }
        ch = true;
      }
      break;
    case "trivia": case "guessphoto":
      if (!d.reveal) {
        if (g.bot && !d.answered[bs] && botTurn) { g.secret.picks[bs] = rnd(10) < 6 ? g.secret.ans[d.i] : rnd(d.qs[d.i].o.length); d.answered[bs] = true; ch = true; }
        const needed = g.players.filter((p) => online.includes(p) || (g.bot && p === bs));
        if (needed.length && needed.every((p) => d.answered[p])) { for (const p of g.players) if (!d.answered[p]) d.answered[p] = true; quizResolve(g, now, true); ch = true; }
      } else if (now >= d.nextAt) {
        if (d.i + 1 >= d.qs.length) { const [x, y] = g.players; finish(g, y === undefined || g.scores[x] === g.scores[y] ? (y === undefined ? x : "draw") : g.scores[x] > g.scores[y] ? x : y, "Quiz complete!"); }
        else { d.i++; d.answered = {}; d.reveal = null; g.secret.picks = {}; g.botAt = now + 2000; }
        ch = true;
      }
      break;
    case "knows":
      if (!d.reveal && g.bot && now >= g.botAt) {
        if (d.phase === "subject" && d.subject === bs) { g.secret.self = rnd(4); d.phase = "guess"; g.turn = other(bs); g.botAt = now + 1500; ch = true; }
        else if (d.phase === "guess" && other(d.subject) === bs) { knowsReveal(g, rnd(4), now); ch = true; }
      }
      if (d.reveal && now >= d.nextAt) {
        if (d.i + 1 >= d.qs.length) { const [x, y] = g.players; finish(g, g.scores[x] === g.scores[y] ? "draw" : g.scores[x] > g.scores[y] ? x : y, "You know each other well!"); }
        else { d.i++; d.subject = other(d.subject); d.phase = "subject"; d.reveal = null; g.turn = d.subject; g.secret.self = -1; g.botAt = now + 1200; }
        ch = true;
      }
      break;
    case "draw": if (now >= d.endsAt) { d.word = g.secret.word; finish(g, "draw", `Time's up! The word was "${g.secret.word}".`); ch = true; } break;
  }
  if (ch) g.rev++;
  return ch;
}

export function viewGame(g: Game, slot: Slot): GameView {
  const d = { ...g.data };
  if (g.type === "draw" && slot === d.drawer && g.status === "playing") d.word = g.secret.word;
  if (g.type === "word" && g.status === "done") d.word = g.secret.word;
  if (g.type === "word" && d.phase === "guess") d.len = d.masked.length;
  if (g.type === "knows" && d.phase === "guess" && slot === d.subject && !d.reveal) d.mine = g.secret.self;
  if (g.type === "rps" && g.secret.picks?.[slot]) d.mine = g.secret.picks[slot];
  if (g.type === "trivia" || g.type === "guessphoto") d.mine = g.secret.picks?.[slot];
  return { id: g.id, type: g.type, status: g.status, turn: g.turn, scores: g.scores, players: g.players, bot: g.bot, data: d, msg: g.msg, result: g.result, rev: g.rev };
}
