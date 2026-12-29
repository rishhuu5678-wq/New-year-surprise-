/* eslint-disable @typescript-eslint/no-explicit-any */
import { audio } from "./audio";

export const W = 480, H = 640;
export interface Runner {
  update(dt: number): void; draw(c: CanvasRenderingContext2D): void; down(x: number, y: number): void; move(x: number, y: number): void; up(x: number, y: number): void; key(code: string, down: boolean): void;
  score: number; done: boolean; info: string;
}
export interface GameDef { id: string; name: string; cat: "Arcade" | "Outdoor" | "Two-Player"; hb: boolean; desc: string; icon: string; make?: () => Runner }

const txt = (c: CanvasRenderingContext2D, s: string, x: number, y: number, size = 20, col = "#fff", al: CanvasTextAlign = "center") => { c.fillStyle = col; c.font = `600 ${size}px Georgia, serif`; c.textAlign = al; c.textBaseline = "middle"; c.fillText(s, x, y); };
const bg = (c: CanvasRenderingContext2D, a: string, b: string) => { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, W, H); };
const circ = (c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clampN = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function base(): Runner { return { update() {}, draw() {}, down() {}, move() {}, up() {}, key() {}, score: 0, done: false, info: "" }; }

function airhockey(): Runner {
  const r = base(); const puck = { x: 240, y: 320, vx: 0, vy: 0 }; const me = { x: 240, y: 540, px: 240, py: 540 }, ai = { x: 240, y: 100, px: 240, py: 100 }; let ms = 0, as = 0, time = 60, tgt = { x: 240, y: 540 }, serve = 1.0;
  r.down = r.move = (x, y) => { tgt = { x, y }; };
  r.update = (dt) => {
    time -= dt; serve -= dt; me.px = me.x; me.py = me.y; me.x += (clampN(tgt.x, 55, 425) - me.x) * Math.min(1, dt * 18); me.y += (clampN(tgt.y, 340, 590) - me.y) * Math.min(1, dt * 18);
    ai.px = ai.x; ai.py = ai.y; const tx = puck.y < 320 ? puck.x : 240, ty = puck.y < 320 ? Math.min(puck.y - 30, 200) : 90; ai.x += clampN(tx - ai.x, -260 * dt, 260 * dt); ai.y += clampN(ty - ai.y, -200 * dt, 200 * dt); ai.y = clampN(ai.y, 50, 280); ai.x = clampN(ai.x, 55, 425);
    if (serve > 0) return; puck.x += puck.vx * dt; puck.y += puck.vy * dt; puck.vx *= 0.9995; puck.vy *= 0.9995;
    if (puck.x < 42 || puck.x > 438) { puck.vx *= -1; puck.x = clampN(puck.x, 42, 438); audio.sfx("hit"); }
    if ((puck.y < 42 && (puck.x < 160 || puck.x > 320)) || (puck.y > 598 && (puck.x < 160 || puck.x > 320))) { puck.vy *= -1; puck.y = clampN(puck.y, 42, 598); }
    for (const [p, isMe] of [[me, true], [ai, false]] as const) { const dx = puck.x - p.x, dy = puck.y - p.y, d = Math.hypot(dx, dy); if (d < 46) { const nx = dx / (d || 1), ny = dy / (d || 1); puck.x = p.x + nx * 46; puck.y = p.y + ny * 46; const sp = Math.min(900, Math.hypot(puck.vx, puck.vy) * 0.6 + Math.hypot(p.x - p.px, p.y - p.py) / dt * 0.8 + 260); puck.vx = nx * sp; puck.vy = ny * sp; audio.sfx("hit"); void isMe; } }
    if (puck.y < 20) { ms++; puck.x = 240; puck.y = 320; puck.vx = puck.vy = 0; serve = 1; audio.sfx("coin"); } if (puck.y > 620) { as++; puck.x = 240; puck.y = 320; puck.vx = puck.vy = 0; serve = 1; audio.sfx("lose"); }
    r.score = Math.max(0, ms * 100 - as * 40); r.info = `${ms} – ${as}   ⏱ ${Math.max(0, Math.ceil(time))}`; if (ms >= 5 || as >= 5 || time <= 0) r.done = true;
  };
  r.draw = (c) => { bg(c, "#12304a", "#0a1a2e"); c.strokeStyle = "#7ad0ff"; c.lineWidth = 6; c.strokeRect(30, 30, 420, 580); c.beginPath(); c.moveTo(30, 320); c.lineTo(450, 320); c.stroke(); circ(c, 240, 320, 50, "rgba(122,208,255,0.08)"); c.fillStyle = "#0a1a2e"; c.fillRect(160, 24, 160, 12); c.fillRect(160, 604, 160, 12); circ(c, ai.x, ai.y, 32, "#ff6fa0"); circ(c, me.x, me.y, 32, "#ffd98a"); circ(c, puck.x, puck.y, 18, "#fff"); txt(c, "First to 5 goals", 240, 12, 14, "#7ad0ff"); };
  return r;
}

function bowling(): Runner {
  const r = base(); let phase = "aim", t = 0, frame = 0, total = 0, power = 0, aimX = 240, rollT = 0; const ball = { x: 240, y: 580, vx: 0, vy: 0 }; let pins: any[] = []; let msg = "";
  const setup = () => { pins = []; let k = 0; for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) pins.push({ x: 240 + (i - row / 2) * 34, y: 130 + row * 30, vx: 0, vy: 0, down: false, id: k++ }); ball.x = 240; ball.y = 580; ball.vx = ball.vy = 0; phase = "aim"; rollT = 0; };
  setup();
  r.down = () => { if (phase === "aim") { phase = "power"; } else if (phase === "power") { const ang = Math.atan2(130 - 580, aimX - 240); const sp = 380 + power * 520; ball.vx = Math.cos(ang) * sp; ball.vy = Math.sin(ang) * sp; phase = "roll"; audio.sfx("whoosh"); } };
  r.key = (k, d) => { if (d && (k === "Space" || k === "Enter")) r.down(0, 0); };
  r.update = (dt) => {
    t += dt; if (phase === "aim") aimX = 240 + Math.sin(t * 2.2) * 80; if (phase === "power") power = (Math.sin(t * 4) + 1) / 2;
    if (phase === "roll") {
      rollT += dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt;
      for (const p of pins) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.985; p.vy *= 0.985; if (Math.hypot(p.vx, p.vy) > 60) p.down = true; const d = Math.hypot(p.x - ball.x, p.y - ball.y); if (d < 26) { const nx = (p.x - ball.x) / (d || 1), ny = (p.y - ball.y) / (d || 1); p.vx += nx * 260 + ball.vx * 0.5; p.vy += ny * 260 + ball.vy * 0.5; p.down = true; ball.vx *= 0.93; ball.vy *= 0.93; audio.sfx("hit"); } for (const q of pins) { if (q === p) continue; const dd = Math.hypot(p.x - q.x, p.y - q.y); if (dd < 20 && dd > 0) { q.vx += (q.x - p.x) / dd * 80 + p.vx * 0.4; q.vy += (q.y - p.y) / dd * 80 + p.vy * 0.4; } } }
      if (ball.x < 135 || ball.x > 345) { ball.vx *= -0.3; ball.x = clampN(ball.x, 135, 345); }
      if (ball.y < 60 || rollT > 3.4) { const n = pins.filter((p) => p.down).length; total += n; frame++; msg = n === 10 ? "STRIKE!" : `${n} pins`; r.score = total * 10; if (n === 10) audio.sfx("win"); phase = "show"; t = 0; }
    }
    if (phase === "show" && t > 1.6) { if (frame >= 5) r.done = true; else setup(); }
    r.info = `Frame ${Math.min(5, frame + 1)}/5 · Pins ${total}`;
  };
  r.draw = (c) => { bg(c, "#2a1830", "#14091c"); c.fillStyle = "#d9a86a"; c.fillRect(130, 40, 220, 590); c.fillStyle = "#3a2030"; c.fillRect(110, 40, 20, 590); c.fillRect(350, 40, 20, 590); for (const p of pins) { c.globalAlpha = p.down ? 0.35 : 1; circ(c, p.x, p.y, 9, "#fff"); circ(c, p.x, p.y - 4, 4, "#c94b6a"); } c.globalAlpha = 1; circ(c, ball.x, ball.y, 13, "#7a1f3d"); circ(c, ball.x - 3, ball.y - 3, 3, "#fff"); if (phase === "aim" || phase === "power") { c.strokeStyle = "#ffd98a"; c.setLineDash([6, 6]); c.beginPath(); c.moveTo(240, 580); c.lineTo(aimX, 130); c.stroke(); c.setLineDash([]); txt(c, phase === "aim" ? "Tap to lock your aim" : "Tap to set power", 240, 610, 16, "#ffd98a"); if (phase === "power") { c.fillStyle = "#000"; c.fillRect(40, 560, 14, -200); c.fillStyle = "#ffd98a"; c.fillRect(40, 560, 14, -200 * power); } } if (phase === "show") txt(c, msg, 240, 320, 44, "#ffd98a"); };
  return r;
}

function basketball(variant: "arcade" | "street"): Runner {
  const r = base(); let time = 30, baskets = 0, streak = 0; const ball = { x: 240, y: 560, vx: 0, vy: 0, live: false, scored: false, prevY: 560 }; let drag: any = null, cur = { x: 240, y: 560 }, hx = 240, flash = 0, wait = 0;
  r.down = (x, y) => { if (!ball.live && Math.hypot(x - ball.x, y - ball.y) < 80) { drag = { x, y }; cur = { x, y }; } }; r.move = (x, y) => { cur = { x, y }; };
  r.up = (x, y) => { if (drag) { ball.vx = clampN((ball.x - x) * 4.2, -520, 520); ball.vy = clampN((ball.y - y) * 5.2, -1500, -300); ball.live = true; ball.scored = false; drag = null; audio.sfx("whoosh"); } };
  r.update = (dt) => {
    time -= dt; hx = variant === "street" ? 240 + Math.sin(time * 1.3) * 130 : 240; flash -= dt; if (time <= 0) { r.done = true; return; }
    if (ball.live) { ball.prevY = ball.y; ball.vy += 1100 * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt;
      for (const rx of [hx - 36, hx + 36]) { const d = Math.hypot(ball.x - rx, ball.y - 170); if (d < 18) { const nx = (ball.x - rx) / d, ny = (ball.y - 170) / d; const dot = ball.vx * nx + ball.vy * ny; ball.vx -= 1.7 * dot * nx; ball.vy -= 1.7 * dot * ny; ball.vx *= 0.8; ball.vy *= 0.8; ball.x = rx + nx * 18; ball.y = 170 + ny * 18; audio.sfx("hit"); } }
      if (ball.y > 125 && ball.y < 150 && Math.abs(ball.x - hx) < 70 && ball.vy < 0 && ball.x > hx + 66 && false) ball.vx *= -1;
      if (Math.abs(ball.x - hx) < 70 && ball.y < 150 && ball.y > 100 && ball.y < 134 && ball.vy < 0 && Math.abs(ball.x - hx) > 20 && ball.y < 128) { /* backboard */ }
      if (ball.prevY < 172 && ball.y >= 172 && ball.vy > 0 && Math.abs(ball.x - hx) < 30 && !ball.scored) { ball.scored = true; baskets++; streak++; flash = 0.6; audio.sfx("coin"); r.score = baskets * 10 + Math.max(0, streak - 1) * 5; }
      if (ball.y > 680 || ball.x < -40 || ball.x > W + 40) { if (!ball.scored) streak = 0; ball.live = false; ball.x = 240; ball.y = 560; ball.vx = ball.vy = 0; }
    }
    r.info = `⏱ ${Math.ceil(time)}   🏀 ${baskets}   🔥 ${streak}`; void wait;
  };
  r.draw = (c) => { bg(c, variant === "street" ? "#7ab8e8" : "#241038", variant === "street" ? "#bfe0a8" : "#120822"); c.fillStyle = "#fff"; c.fillRect(hx - 60, 100, 120, 70); c.strokeStyle = "#c94b6a"; c.lineWidth = 3; c.strokeRect(hx - 24, 130, 48, 36); c.strokeStyle = "#ff7a3a"; c.lineWidth = 6; c.beginPath(); c.moveTo(hx - 36, 170); c.lineTo(hx + 36, 170); c.stroke(); c.strokeStyle = "rgba(255,255,255,0.7)"; c.lineWidth = 1.5; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(hx + i * 11, 172); c.lineTo(hx + i * 6, 215); c.stroke(); }
    if (flash > 0) txt(c, "SWISH!", 240, 300, 46, "#ffd98a"); if (drag) { c.strokeStyle = "#ffd98a"; c.setLineDash([5, 6]); c.beginPath(); let px = ball.x, py = ball.y, vx = clampN((ball.x - cur.x) * 4.2, -520, 520), vy = clampN((ball.y - cur.y) * 5.2, -1500, -300); for (let i = 0; i < 18; i++) { c.lineTo(px, py); vy += 1100 * 0.04; px += vx * 0.04; py += vy * 0.04; } c.stroke(); c.setLineDash([]); } circ(c, ball.x, ball.y, 20, "#ff8a3a"); c.strokeStyle = "#7a2a10"; c.lineWidth = 2; c.beginPath(); c.arc(ball.x, ball.y, 20, 0, 7); c.moveTo(ball.x - 20, ball.y); c.lineTo(ball.x + 20, ball.y); c.stroke(); txt(c, "Drag back and release to shoot", 240, 620, 15, "#ffd98a"); };
  return r;
}

function golf(): Runner {
  const r = base(); const holes = [
    { s: [240, 580], h: [240, 90], w: [[140, 300, 200, 20]], par: 2 }, { s: [90, 580], h: [390, 90], w: [[0, 380, 330, 20], [150, 200, 330, 20]], par: 3 }, { s: [240, 590], h: [240, 70], w: [[80, 420, 130, 20], [270, 270, 130, 20], [150, 120, 180, 20]], par: 4 },
  ]; let hi = 0, strokes = 0, total = 0; const ball = { x: 0, y: 0, vx: 0, vy: 0 }; let drag: any = null, cur = { x: 0, y: 0 }, msg = "", msgT = 0;
  const load = () => { ball.x = holes[hi].s[0]; ball.y = holes[hi].s[1]; ball.vx = ball.vy = 0; strokes = 0; }; load();
  const moving = () => Math.hypot(ball.vx, ball.vy) > 8;
  r.down = (x, y) => { if (!moving() && Math.hypot(x - ball.x, y - ball.y) < 70) { drag = true; cur = { x, y }; } }; r.move = (x, y) => { cur = { x, y }; };
  r.up = () => { if (drag) { const dx = ball.x - cur.x, dy = ball.y - cur.y; const d = Math.min(150, Math.hypot(dx, dy)); if (d > 8) { const a = Math.atan2(dy, dx); ball.vx = Math.cos(a) * d * 5.2; ball.vy = Math.sin(a) * d * 5.2; strokes++; total++; audio.sfx("hit"); } drag = null; } };
  r.update = (dt) => {
    msgT -= dt; const h = holes[hi]; const n = 3;
    for (let i = 0; i < n; i++) {
      ball.x += ball.vx * dt / n; ball.y += ball.vy * dt / n;
      if (ball.x < 36) { ball.x = 36; ball.vx *= -0.8; } if (ball.x > 444) { ball.x = 444; ball.vx *= -0.8; } if (ball.y < 36) { ball.y = 36; ball.vy *= -0.8; } if (ball.y > 604) { ball.y = 604; ball.vy *= -0.8; }
      for (const [x, y, w, hh] of h.w) { const cx = clampN(ball.x, x, x + w), cy = clampN(ball.y, y, y + hh); const dx = ball.x - cx, dy = ball.y - cy, d = Math.hypot(dx, dy); if (d < 9) { if (d > 0.01) { ball.x = cx + dx / d * 9; ball.y = cy + dy / d * 9; if (Math.abs(dx) > Math.abs(dy)) ball.vx *= -0.85; else ball.vy *= -0.85; } else ball.vy *= -1; } }
    }
    const f = Math.exp(-dt * 1.3); ball.vx *= f; ball.vy *= f; if (!moving()) { ball.vx = ball.vy = 0; }
    if (Math.hypot(ball.x - h.h[0], ball.y - h.h[1]) < 14 && Math.hypot(ball.vx, ball.vy) < 330) { msg = strokes === 1 ? "HOLE IN ONE!" : `Hole ${hi + 1} done in ${strokes}`; msgT = 1.6; audio.sfx("win"); hi++; if (hi >= 3) { r.done = true; } else load(); }
    if (strokes >= 9 && !moving()) { hi++; if (hi >= 3) r.done = true; else load(); }
    r.score = Math.max(0, 150 - total * 10) + (r.done ? 0 : 0); r.info = `Hole ${Math.min(3, hi + 1)}/3 · Par ${holes[Math.min(2, hi)].par} · Strokes ${strokes}`;
  };
  r.draw = (c) => { bg(c, "#2f7a3c", "#256a32"); const h = holes[Math.min(2, hi)]; c.strokeStyle = "#8a5a3b"; c.lineWidth = 12; c.strokeRect(30, 30, 420, 580); c.fillStyle = "#8a5a3b"; for (const [x, y, w, hh] of h.w) c.fillRect(x, y, w, hh); circ(c, h.h[0], h.h[1], 14, "#111"); c.strokeStyle = "#fff"; c.lineWidth = 2; c.beginPath(); c.moveTo(h.h[0], h.h[1]); c.lineTo(h.h[0], h.h[1] - 40); c.stroke(); c.fillStyle = "#ff6fa0"; c.fillRect(h.h[0], h.h[1] - 40, 20, 12);
    if (drag) { const dx = ball.x - cur.x, dy = ball.y - cur.y; const d = Math.min(150, Math.hypot(dx, dy)); const a = Math.atan2(dy, dx); c.strokeStyle = "#ffd98a"; c.lineWidth = 3; c.setLineDash([6, 6]); c.beginPath(); c.moveTo(ball.x, ball.y); c.lineTo(ball.x + Math.cos(a) * d * 1.8, ball.y + Math.sin(a) * d * 1.8); c.stroke(); c.setLineDash([]); circ(c, cur.x, cur.y, 8, "rgba(255,217,138,0.5)"); } circ(c, ball.x, ball.y, 9, "#fff"); if (msgT > 0) txt(c, msg, 240, 320, 34, "#ffd98a"); txt(c, "Drag back from the ball, release to putt", 240, 620, 14, "#e8f5e0"); };
  return r;
}

function pong(): Runner {
  const r = base(); let lives = 3, rally = 0, py = 320, ay = 320, tgt = 320; const ball = { x: 240, y: 320, vx: 220, vy: 90 }; let t = 0;
  r.move = r.down = (_x, y) => { tgt = y; };
  r.update = (dt) => {
    t += dt; py += (clampN(tgt, 90, 550) - py) * Math.min(1, dt * 16); ay += clampN(ball.y - ay, -(170 + rally * 6) * dt, (170 + rally * 6) * dt);
    ball.x += ball.vx * dt; ball.y += ball.vy * dt; if (ball.y < 40 || ball.y > 600) { ball.vy *= -1; ball.y = clampN(ball.y, 40, 600); }
    if (ball.x < 50 && ball.vx < 0 && Math.abs(ball.y - py) < 52) { ball.vx = Math.abs(ball.vx) * 1.06 + 8; ball.vy += (ball.y - py) * 5; rally++; audio.sfx("hit"); r.score = rally * 10; }
    if (ball.x > 430 && ball.vx > 0 && Math.abs(ball.y - ay) < 50) { ball.vx = -Math.abs(ball.vx); ball.vy += (ball.y - ay) * 3; audio.sfx("hit"); }
    if (ball.x < 10) { lives--; audio.sfx("lose"); ball.x = 240; ball.y = 320; ball.vx = 220; ball.vy = rnd(-120, 120); if (lives <= 0) r.done = true; }
    if (ball.x > 470) { ball.x = 240; ball.y = 320; ball.vx = -220; rally += 3; r.score = rally * 10; audio.sfx("coin"); }
    r.info = `Rally ${rally}   ❤ ${lives}`;
  };
  r.draw = (c) => { bg(c, "#0d3a2e", "#082219"); c.strokeStyle = "rgba(255,255,255,0.5)"; c.lineWidth = 4; c.strokeRect(20, 30, 440, 580); c.setLineDash([10, 10]); c.beginPath(); c.moveTo(240, 30); c.lineTo(240, 610); c.stroke(); c.setLineDash([]); c.fillStyle = "#ffd98a"; c.fillRect(30, py - 50, 12, 100); c.fillStyle = "#ff6fa0"; c.fillRect(438, ay - 50, 12, 100); circ(c, ball.x, ball.y, 9, "#fff"); txt(c, "Move to return the ball", 240, 622, 14, "#9de0c0"); };
  return r;
}

function racing(kind: "car" | "boat"): Runner {
  const r = base(); let x = 240, tx = 240, dist = 0, speed = 260, time = 45, coins = 0, crash = 0; const obs: any[] = []; let spawn = 0; let t = 0;
  r.move = r.down = (px) => { tx = px; }; const keys = new Set<string>(); r.key = (k, d) => { if (d) keys.add(k); else keys.delete(k); };
  r.update = (dt) => {
    t += dt; time -= dt; if (keys.has("ArrowLeft") || keys.has("KeyA")) tx -= 420 * dt; if (keys.has("ArrowRight") || keys.has("KeyD")) tx += 420 * dt; tx = clampN(tx, 100, 380);
    x += (tx - x) * Math.min(1, dt * 9); speed = Math.min(520, speed + dt * 6); crash -= dt; dist += speed * dt * (crash > 0 ? 0.4 : 1); spawn -= dt;
    if (spawn <= 0) { spawn = rnd(0.45, 0.9) * 260 / speed * 1.4; obs.push({ x: rnd(110, 370), y: -40, coin: Math.random() < 0.35, w: kind === "car" ? 44 : 56 }); }
    for (const o of obs) { o.y += (speed - (kind === "car" && !o.coin ? 120 : 0)) * dt; if (Math.abs(o.x - x) < o.w / 2 + 16 && Math.abs(o.y - 540) < 40 && !o.dead) { o.dead = true; if (o.coin) { coins++; audio.sfx("coin"); } else { crash = 1; speed = Math.max(220, speed - 140); audio.sfx("hit"); } } }
    while (obs.length && (obs[0].y > 700 || obs[0].dead)) obs.shift();
    r.score = Math.floor(dist / 10) + coins * 25; r.info = `⏱ ${Math.max(0, Math.ceil(time))}   ${Math.floor(speed / 3)} km/h   ⭐ ${coins}`; if (time <= 0) r.done = true;
  };
  r.draw = (c) => { if (kind === "car") { bg(c, "#3a3a4a", "#2a2a38"); c.fillStyle = "#4a8a50"; c.fillRect(0, 0, 70, H); c.fillRect(410, 0, 70, H); c.fillStyle = "#26242e"; c.fillRect(70, 0, 340, H); c.fillStyle = "#f2e6c8"; for (let i = 0; i < 12; i++) { const y = ((i * 70 + dist * 0.9) % 840) - 40; c.fillRect(236, y, 8, 40); } }
    else { bg(c, "#3a9ad8", "#256aa8"); c.strokeStyle = "rgba(255,255,255,0.25)"; c.lineWidth = 2; for (let i = 0; i < 14; i++) { const y = ((i * 60 + dist * 0.9) % 840) - 40; c.beginPath(); c.moveTo(60 + (i * 53) % 360, y); c.quadraticCurveTo(80 + (i * 53) % 360, y - 8, 100 + (i * 53) % 360, y); c.stroke(); } c.fillStyle = "#e8d9a0"; c.fillRect(0, 0, 50, H); c.fillRect(430, 0, 50, H); }
    for (const o of obs) { if (o.coin) { circ(c, o.x, o.y, 13, "#ffd24a"); txt(c, "★", o.x, o.y, 16, "#a06a00"); } else if (kind === "car") { c.fillStyle = "#c94b6a"; c.fillRect(o.x - 22, o.y - 36, 44, 72); c.fillStyle = "#222a40"; c.fillRect(o.x - 16, o.y - 18, 32, 20); } else { c.fillStyle = "#8a5a3b"; c.fillRect(o.x - 28, o.y - 10, 56, 20); circ(c, o.x - 28, o.y, 10, "#a5703f"); circ(c, o.x + 28, o.y, 10, "#a5703f"); } }
    c.save(); c.translate(x, 540); if (crash > 0) c.rotate(Math.sin(t * 40) * 0.15); if (kind === "car") { c.fillStyle = "#ffd98a"; c.fillRect(-20, -38, 40, 76); c.fillStyle = "#222a40"; c.fillRect(-15, -16, 30, 22); c.fillStyle = "#fff"; c.fillRect(-16, -38, 8, 6); c.fillRect(8, -38, 8, 6); } else { c.fillStyle = "#fff"; c.beginPath(); c.moveTo(0, -40); c.quadraticCurveTo(26, -5, 20, 36); c.lineTo(-20, 36); c.quadraticCurveTo(-26, -5, 0, -40); c.fill(); c.fillStyle = "#ff6fa0"; c.fillRect(-14, -4, 28, 14); } c.restore(); txt(c, "Drag or ← → to steer", 240, 622, 14, "#fff"); };
  return r;
}

function claw(): Runner {
  const r = base(); let cx = 240, state = "move", cy = 90, tries = 5, got = 0, holding: any = null, msg = ""; let dir = 0;
  const prizes = Array.from({ length: 9 }, (_, i) => ({ x: 70 + (i % 5) * 85 + (Math.floor(i / 5) * 40), y: 470 + Math.floor(i / 5) * 40, v: [10, 20, 30, 50, 100][i % 5], e: ["🧸", "🦆", "🍬", "💎", "⭐"][i % 5], taken: false }));
  r.down = (x) => { if (state === "move") { if (x < 90 || x > 390) dir = x < 90 ? -1 : 1; else { state = "drop"; tries--; audio.sfx("whoosh"); } } }; r.up = () => { dir = 0; };
  r.key = (k, d) => { if (k === "ArrowLeft") dir = d ? -1 : 0; if (k === "ArrowRight") dir = d ? 1 : 0; if (d && (k === "Space" || k === "ArrowDown") && state === "move") { state = "drop"; tries--; } };
  r.update = (dt) => {
    if (state === "move") cx = clampN(cx + dir * 220 * dt, 50, 430);
    if (state === "drop") { cy += 300 * dt; if (cy >= 480) { state = "grab"; let best: any = null; for (const p of prizes) if (!p.taken && Math.abs(p.x - cx) < 30 && (!best || Math.abs(p.x - cx) < Math.abs(best.x - cx))) best = p; holding = best && Math.random() < 0.85 ? best : null; if (holding) { audio.sfx("coin"); } else msg = "Missed!"; } }
    if (state === "grab") { cy -= 0; state = "rise"; }
    if (state === "rise") { cy -= 260 * dt; if (holding) holding.y = cy + 40; if (cy <= 90) { cy = 90; if (holding) { holding.taken = true; got += holding.v; msg = `+${holding.v} ${holding.e}`; r.score = got; audio.sfx("win"); holding = null; } state = "move"; if (tries <= 0) { r.done = true; } } }
    r.info = `Attempts ${tries}   Prize points ${got}`;
  };
  r.draw = (c) => { bg(c, "#2a1048", "#180a30"); c.strokeStyle = "#ffd98a"; c.lineWidth = 4; c.strokeRect(20, 40, 440, 500); c.fillStyle = "rgba(255,255,255,0.05)"; c.fillRect(20, 40, 440, 500); c.fillStyle = "#555"; c.fillRect(20, 80, 440, 6); for (const p of prizes) if (!p.taken) txt(c, p.e, p.x, p.y, 44); c.strokeStyle = "#ddd"; c.lineWidth = 3; c.beginPath(); c.moveTo(cx, 80); c.lineTo(cx, cy); c.stroke(); c.fillStyle = "#ffd98a"; const o = state === "rise" && holding ? 0 : state === "drop" ? 22 : 30; c.beginPath(); c.moveTo(cx - o, cy + 36); c.lineTo(cx - 6, cy); c.lineTo(cx + 6, cy); c.lineTo(cx + o, cy + 36); c.lineWidth = 6; c.strokeStyle = "#ffd98a"; c.stroke(); txt(c, msg, 240, 590, 22, "#ffd98a"); txt(c, "Hold sides to move · tap centre to drop", 240, 620, 13, "#c8b6ee"); };
  return r;
}

function wheel(): Runner {
  const r = base(); const seg = [["50", 50], ["200", 200], ["Free hug 🤗", 300], ["10", 10], ["500", 500], ["100", 100], ["Dance! 💃", 250], ["20", 20]] as [string, number][]; let ang = 0, vel = 0, spins = 3, state = "idle", total = 0, msg = "";
  r.down = () => { if (state === "idle" && spins > 0) { vel = 9 + Math.random() * 6; state = "spin"; spins--; audio.sfx("whoosh"); } }; r.key = (k, d) => { if (d && k === "Space") r.down(0, 0); };
  r.update = (dt) => { if (state === "spin") { ang += vel * dt; vel *= Math.exp(-dt * 0.7); if (Math.floor(ang * 4) !== Math.floor((ang - vel * dt) * 4)) audio.sfx("beep"); if (vel < 0.05) { const n = seg.length; const a = (((-ang - Math.PI / 2) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); const i = Math.floor(a / (Math.PI * 2 / n)) % n; total += seg[i][1]; msg = `${seg[i][0]}  (+${seg[i][1]})`; r.score = total; audio.sfx("win"); state = "idle"; if (spins <= 0) r.done = true; } } r.info = `Spins left ${spins} · ${total} pts`; };
  r.draw = (c) => { bg(c, "#2a1048", "#14082a"); c.save(); c.translate(240, 300); c.rotate(ang); const n = seg.length; for (let i = 0; i < n; i++) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 190, i * Math.PI * 2 / n, (i + 1) * Math.PI * 2 / n); c.fillStyle = ["#e9a8bd", "#b7a6e6", "#ffd98a", "#7f8fc4"][i % 4]; c.fill(); c.save(); c.rotate((i + 0.5) * Math.PI * 2 / n); txt(c, seg[i][0], 120, 0, 16, "#2a1030"); c.restore(); } c.restore(); circ(c, 240, 300, 22, "#7a1f3d"); c.fillStyle = "#fff"; c.beginPath(); c.moveTo(240, 96); c.lineTo(226, 70); c.lineTo(254, 70); c.fill(); txt(c, msg, 240, 540, 28, "#ffd98a"); txt(c, state === "idle" ? "Tap to spin!" : "…", 240, 590, 20, "#fff"); };
  return r;
}

function whack(): Runner {
  const r = base(); let time = 30, hits = 0, miss = 0; const moles = Array.from({ length: 9 }, () => ({ up: 0, wait: rnd(0.5, 2), hit: 0 })); const pos = (i: number) => [90 + (i % 3) * 150, 200 + Math.floor(i / 3) * 140];
  r.down = (x, y) => { let hitAny = false; moles.forEach((m, i) => { const [mx, my] = pos(i); if (m.up > 0 && !m.hit && Math.hypot(x - mx, y - my + 20) < 55) { m.hit = 0.3; hits++; hitAny = true; audio.sfx("hit"); } }); if (!hitAny) miss++; r.score = Math.max(0, hits * 10 - miss * 2); };
  r.update = (dt) => { time -= dt; moles.forEach((m) => { if (m.hit > 0) { m.hit -= dt; if (m.hit <= 0) { m.up = 0; m.wait = rnd(0.4, 1.6); } return; } if (m.up > 0) { m.up -= dt; if (m.up <= 0) m.wait = rnd(0.4, 1.6); } else { m.wait -= dt; if (m.wait <= 0) m.up = rnd(0.6, 1.3) * (time < 12 ? 0.7 : 1); } }); r.info = `⏱ ${Math.ceil(time)}   🔨 ${hits}`; if (time <= 0) r.done = true; };
  r.draw = (c) => { bg(c, "#6ab04c", "#3f8a3c"); moles.forEach((m, i) => { const [x, y] = pos(i); c.fillStyle = "#3a2418"; c.beginPath(); c.ellipse(x, y + 10, 52, 20, 0, 0, 7); c.fill(); if (m.up > 0) { const h = m.hit > 0 ? 10 : Math.min(1, m.up * 6) * 48; c.save(); c.beginPath(); c.rect(x - 60, y - 70, 120, 80); c.clip(); circ(c, x, y + 30 - h, 34, m.hit > 0 ? "#e9a8bd" : "#8a5a3b"); if (m.hit <= 0) { circ(c, x - 11, y + 22 - h, 5, "#fff"); circ(c, x + 11, y + 22 - h, 5, "#fff"); circ(c, x, y + 34 - h, 8, "#ff9ab8"); } else txt(c, "💫", x, y + 20 - h, 26); c.restore(); } }); txt(c, "Tap the moles!", 240, 600, 18, "#fff"); };
  return r;
}

function rhythm(): Runner {
  const r = base(); let t = -2, perfect = 0, good = 0, miss = 0, combo = 0; const notes: any[] = []; let s = 7; const lcg = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; for (let i = 0; i < 56; i++) notes.push({ t: 1 + i * 0.62 + (lcg() < 0.3 ? 0.31 : 0), lane: Math.floor(lcg() * 4), hit: false, miss: false }); const end = notes[notes.length - 1].t + 2; let fb = "", fbT = 0;
  const tap = (lane: number) => { let best: any = null; for (const n of notes) if (!n.hit && !n.miss && n.lane === lane && Math.abs(n.t - t) < 0.2 && (!best || Math.abs(n.t - t) < Math.abs(best.t - t))) best = n; if (best) { best.hit = true; const d = Math.abs(best.t - t); if (d < 0.07) { perfect++; fb = "PERFECT"; } else { good++; fb = "GOOD"; } combo++; fbT = 0.4; audio.tone(440 * Math.pow(2, [0, 2, 4, 7][lane] / 12) * 2, 0.15, "triangle", 0.15); } else { combo = 0; } r.score = perfect * 100 + good * 50 + Math.floor(combo / 5) * 20; };
  r.down = (x) => tap(Math.min(3, Math.floor(x / 120))); const km: Record<string, number> = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 }; r.key = (k, d) => { if (d && k in km) tap(km[k]); };
  r.update = (dt) => { t += dt; fbT -= dt; for (const n of notes) if (!n.hit && !n.miss && t - n.t > 0.2) { n.miss = true; miss++; combo = 0; } r.info = `Combo ${combo}  ✨${perfect} 👍${good} ✖${miss}`; if (t > end) r.done = true; };
  r.draw = (c) => { bg(c, "#1a0a30", "#0a0518"); for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.08)"; c.fillRect(i * 120, 0, 120, H); txt(c, "DFJK"[i], i * 120 + 60, 600, 18, "#c8b6ee"); } c.fillStyle = "#ffd98a"; c.fillRect(0, 540, W, 4); for (const n of notes) { if (n.hit || n.miss) continue; const y = 540 - (n.t - t) * 330; if (y < -30 || y > 680) continue; c.fillStyle = ["#ff6fa0", "#b48cff", "#6fb4ff", "#ffd98a"][n.lane]; c.beginPath(); c.roundRect(n.lane * 120 + 14, y - 14, 92, 28, 12); c.fill(); } if (fbT > 0) txt(c, fb, 240, 320, 36, "#ffd98a"); };
  return r;
}

function badminton(): Runner {
  const r = base(); let rally = 0, lives = 3, rx = 240, swing = 0; const sh = { t: 0, from: 240, to: 240, dur: 1.5, side: "in" as "in" | "out", x: 240, y: 100 }; let msg = ""; let tgt = 240;
  const serve = () => { sh.side = "in"; sh.t = 0; sh.from = rnd(120, 360); sh.to = rnd(110, 370); sh.dur = Math.max(0.85, 1.6 - rally * 0.04); };
  serve(); r.move = (x) => { tgt = x; }; r.down = (x) => { tgt = x; swing = 0.28; audio.sfx("whoosh"); }; r.key = (k, d) => { if (d && k === "Space") swing = 0.28; if (k === "ArrowLeft") tgt = rx - 80; if (k === "ArrowRight") tgt = rx + 80; };
  r.update = (dt) => {
    rx += (clampN(tgt, 60, 420) - rx) * Math.min(1, dt * 14); swing -= dt; sh.t += dt / sh.dur; const u = Math.min(1, sh.t);
    if (sh.side === "in") { sh.x = sh.from + (sh.to - sh.from) * u; sh.y = 100 + 460 * u - Math.sin(u * Math.PI) * 120; if (u > 0.82 && u < 1 && swing > 0 && Math.abs(sh.x - rx) < 60) { rally++; sh.side = "out"; sh.t = 0; sh.from = sh.x; sh.to = rnd(110, 370); sh.dur = 0.9; r.score = rally * 10; audio.sfx("hit"); } else if (u >= 1) { lives--; msg = "Missed!"; audio.sfx("lose"); if (lives <= 0) r.done = true; else serve(); } }
    else { sh.x = sh.from + (sh.to - sh.from) * u; sh.y = 560 - 460 * u - Math.sin(u * Math.PI) * 140; if (u >= 1) { if (Math.random() < Math.min(0.5, 0.06 + rally * 0.02)) { msg = "Opponent missed! +3"; rally += 3; r.score = rally * 10; } serve(); } }
    r.info = `Rally ${rally}   ❤ ${lives}`;
  };
  r.draw = (c) => { bg(c, "#8ac8f0", "#cfe8f6"); c.fillStyle = "#6fae5a"; c.fillRect(0, 330, W, 310); c.strokeStyle = "#fff"; c.lineWidth = 3; c.strokeRect(40, 340, 400, 280); c.fillStyle = "rgba(255,255,255,0.8)"; c.fillRect(40, 330, 400, 6); for (let i = 0; i < 20; i++) c.fillRect(40 + i * 21, 330, 1, 36); circ(c, sh.x, sh.y, 7, "#fff"); c.fillStyle = "#fff"; c.beginPath(); c.moveTo(sh.x, sh.y); c.lineTo(sh.x - 9, sh.y - (sh.side === "in" ? 16 : -16)); c.lineTo(sh.x + 9, sh.y - (sh.side === "in" ? 16 : -16)); c.fill(); c.save(); c.translate(rx, 560); c.rotate(swing > 0 ? -1.2 + (0.28 - swing) * 8 : -0.3); c.strokeStyle = "#7a1f3d"; c.lineWidth = 4; c.beginPath(); c.ellipse(0, -40, 20, 28, 0, 0, 7); c.stroke(); c.beginPath(); c.moveTo(0, -12); c.lineTo(0, 20); c.stroke(); c.restore(); txt(c, msg, 240, 250, 22, "#7a1f3d"); txt(c, "Move & tap just as the shuttle lands", 240, 624, 14, "#3a5a2a"); };
  return r;
}

function penalty(): Runner {
  const r = base(); let kicks = 0, goals = 0, state = "aim", t = 0, msg = ""; const ball = { x: 240, y: 540, vx: 0, vy: 0, s: 1 }; let keeper = { x: 240, dive: 0, dir: 0 }; let drag: any = null, cur = { x: 0, y: 0 };
  r.down = (x, y) => { if (state === "aim" && Math.hypot(x - 240, y - 540) < 70) { drag = true; cur = { x, y }; } }; r.move = (x, y) => { cur = { x, y }; };
  r.up = () => { if (drag && state === "aim") { const dx = 240 - cur.x, dy = 540 - cur.y; if (dy > 20) { ball.vx = dx * 3.2; ball.vy = -clampN(dy * 4.6, 500, 1100); state = "shot"; t = 0; keeper.dir = Math.random() < 0.5 ? -1 : 1; if (Math.random() < 0.25) keeper.dir = 0; audio.sfx("hit"); } drag = null; } };
  r.update = (dt) => {
    if (state === "shot") { t += dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.s = Math.max(0.45, ball.s - dt * 0.55); keeper.dive = Math.min(1, t * 3.2); keeper.x = 240 + keeper.dir * 120 * keeper.dive;
      if (ball.y < 210) { const inGoal = ball.x > 100 && ball.x < 380 && ball.y > 120; const saved = Math.abs(ball.x - keeper.x) < 55 && ball.y > 150; kicks++; if (inGoal && !saved) { goals++; msg = "GOAL! ⚽"; audio.sfx("win"); } else { msg = saved && inGoal ? "Saved!" : "Wide!"; audio.sfx("lose"); } r.score = goals * 100; state = "result"; t = 0; } }
    if (state === "result") { t += dt; if (t > 1.5) { if (kicks >= 5) r.done = true; else { state = "aim"; ball.x = 240; ball.y = 540; ball.s = 1; keeper = { x: 240, dive: 0, dir: 0 }; msg = ""; } } }
    r.info = `Kick ${Math.min(5, kicks + 1)}/5   Goals ${goals}`;
  };
  r.draw = (c) => { bg(c, "#7ab8e8", "#cfe8f6"); c.fillStyle = "#4f9a52"; c.fillRect(0, 230, W, 410); c.strokeStyle = "#fff"; c.lineWidth = 8; c.strokeRect(90, 110, 300, 120); c.lineWidth = 1; c.strokeStyle = "rgba(255,255,255,0.5)"; for (let i = 0; i < 15; i++) { c.beginPath(); c.moveTo(90 + i * 20, 110); c.lineTo(90 + i * 20, 230); c.stroke(); } c.fillStyle = "#ff6fa0"; c.fillRect(keeper.x - 20, 150 + keeper.dive * 0, 40, 70); circ(c, keeper.x, 142, 14, "#e8b796"); c.fillRect(keeper.x - 20 - keeper.dir * keeper.dive * 20, 160, 40 + keeper.dive * 40, 10); if (drag) { c.strokeStyle = "#fff"; c.lineWidth = 3; c.setLineDash([6, 6]); c.beginPath(); c.moveTo(240, 540); c.lineTo(240 + (240 - cur.x) * 2.2, 540 - (540 - cur.y) * 2.2); c.stroke(); c.setLineDash([]); } circ(c, ball.x, ball.y, 20 * ball.s, "#fff"); circ(c, ball.x, ball.y, 8 * ball.s, "#333"); txt(c, msg, 240, 330, 44, "#ffd98a"); txt(c, "Drag back from the ball and release to aim your kick", 240, 622, 13, "#2a4a2a"); };
  return r;
}

function runner(): Runner {
  const r = base(); let y = 0, vy = 0, dist = 0, time = 40, speed = 260, crash = 0; const obs: any[] = []; let sp = 1; r.down = r.key = ((a: any, b: any) => { if (typeof a === "string") { if (b && (a === "Space" || a === "ArrowUp")) jump(); } else jump(); }) as never;
  function jump() { if (y === 0) { vy = 620; audio.sfx("jump"); } }
  r.update = (dt) => { time -= dt; speed = Math.min(520, speed + dt * 8); dist += speed * dt; crash -= dt; vy -= 1700 * dt; y = Math.max(0, y + vy * dt); if (y === 0) vy = 0; sp -= dt; if (sp <= 0) { sp = rnd(0.9, 1.7) * 300 / speed; obs.push({ x: 540, w: rnd(30, 50), h: rnd(40, 70) }); }
    for (const o of obs) { o.x -= speed * dt; if (o.x < 120 + 18 && o.x + o.w > 120 - 14 && y < o.h - 6 && !o.dead) { o.dead = true; crash = 0.6; speed = Math.max(240, speed - 120); audio.sfx("hit"); } } while (obs.length && obs[0].x < -80) obs.shift();
    r.score = Math.floor(dist / 10) - 0; r.info = `⏱ ${Math.ceil(time)}   📏 ${Math.floor(dist / 10)}m`; if (time <= 0) r.done = true; };
  r.draw = (c) => { bg(c, "#9ad0f0", "#e8f0d8"); c.fillStyle = "#6fae5a"; c.fillRect(0, 430, W, 210); c.fillStyle = "#8a6a4a"; c.fillRect(0, 430, W, 14); for (let i = 0; i < 6; i++) { const x = ((i * 130 - dist * 0.3) % 780 + 780) % 780 - 100; circ(c, x, 330, 30, "#fff"); } for (const o of obs) { c.fillStyle = o.dead ? "#c9b9a2" : "#c94b6a"; c.fillRect(o.x, 430 - o.h, o.w, o.h); c.fillStyle = "#fff"; c.fillRect(o.x, 430 - o.h, o.w, 8); } c.save(); c.translate(120, 430 - y); if (crash > 0) c.rotate(Math.sin(dist) * 0.2); circ(c, 0, -62, 14, "#e8b796"); c.fillStyle = "#e9a8bd"; c.fillRect(-12, -48, 24, 30); c.fillStyle = "#3b4f7a"; const k = Math.sin(dist * 0.06) * 14; c.fillRect(-11 + k * 0.3, -20, 10, 20); c.fillRect(1 - k * 0.3, -20, 10, 20); c.restore(); txt(c, "Tap or Space to jump over hurdles", 240, 560, 16, "#2a4a2a"); };
  return r;
}

function kart(): Runner {
  const r = base(); const cx = 240, cy = 320, rx = 170, ry = 230; const mk = (i: number, ai: boolean) => ({ a: Math.PI / 2 + i * 0.05, off: (i - 1.5) * 16, ai, lap: 0, prog: 0, v: 0, sp: 150 + Math.random() * 20, x: 0, y: 0, rot: 0, steer: 0 });
  const ks = [mk(0, false), mk(1, true), mk(2, true), mk(3, true)]; let t = -3, steer = 0, time = 0; const me = ks[0]; const keys = new Set<string>(); r.key = (k, d) => { if (d) keys.add(k); else keys.delete(k); };
  r.down = r.move = (x) => { steer = x < 240 ? -1 : 1; }; r.up = () => { steer = 0; };
  r.update = (dt) => { t += dt; if (t < 0) { r.info = `Starting in ${Math.ceil(-t)}`; return; } time += dt; if (keys.has("ArrowLeft") || keys.has("KeyA")) steer = -1; else if (keys.has("ArrowRight") || keys.has("KeyD")) steer = 1; else if (!keys.has("x")) { /* pointer */ }
    ks.forEach((k, i) => { const sp = k.ai ? k.sp : 190 + (keys.size || steer ? 0 : 0); const off = k.ai ? k.off : k.off + steer * 26; k.off += ((k.ai ? (i - 1.5) * 16 + Math.sin(time + i) * 20 : clampN(k.off + steer * 90 * dt, -50, 50)) - k.off) * Math.min(1, dt * 4); k.a += (sp / 250) * dt * (k.ai ? 1 : 1); const prev = k.prog; k.prog = k.a - Math.PI / 2; if (Math.floor(k.prog / (Math.PI * 2)) > Math.floor(prev / (Math.PI * 2))) k.lap++; void off; k.x = cx + Math.cos(k.a) * (rx + k.off); k.y = cy + Math.sin(k.a) * (ry + k.off); k.rot = Math.atan2(Math.cos(k.a) * (ry + k.off), -Math.sin(k.a) * (rx + k.off)); });
    me.sp = 190; const rank = 1 + ks.filter((k) => k !== me && k.prog > me.prog).length; r.info = `Lap ${Math.min(2, me.lap + 1)}/2 · P${rank} · ${time.toFixed(1)}s`; steer = steer * 0; r.score = Math.max(0, Math.floor(1500 - time * 14 + (5 - rank) * 100));
    if (me.lap >= 2) { r.done = true; r.score = Math.max(0, Math.floor(1500 - time * 14 + (5 - rank) * 100)); } };
  r.draw = (c) => { bg(c, "#4f9a52", "#3f8a42"); c.strokeStyle = "#3a3a48"; c.lineWidth = 120; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, 7); c.stroke(); c.strokeStyle = "#f2e6c8"; c.lineWidth = 4; c.setLineDash([16, 16]); c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, 7); c.stroke(); c.setLineDash([]); c.fillStyle = "#fff"; c.fillRect(cx - 4, cy + ry - 60, 8, 120); ks.forEach((k, i) => { c.save(); c.translate(k.x, k.y); c.rotate(-k.rot + Math.PI / 2 * 0); c.rotate(k.rot * 2 - Math.PI / 2 + Math.PI / 2); c.restore(); circ(c, k.x, k.y, 11, ["#ffd98a", "#ff6fa0", "#6fb4ff", "#b48cff"][i]); circ(c, k.x, k.y, 5, "#222"); }); if (t < 0) txt(c, String(Math.ceil(-t)), 240, 320, 90, "#fff"); txt(c, "Hold left/right side to steer lanes · 2 laps", 240, 622, 13, "#fff"); };
  return r;
}

function fishing(): Runner {
  const r = base(); let time = 40, state = "wait", t = rnd(1, 3), caught = 0, pts = 0, msg = ""; let bite = 0;
  r.down = () => { if (state === "wait") { state = "wait"; t += 1; msg = "Too early!"; } else if (state === "bite") { const v = [10, 20, 30, 60, 100][Math.floor(Math.random() * 5)]; pts += v; caught++; r.score = pts; msg = `Caught a ${["🐟", "🐠", "🐡", "🦑", "🐙"][[10, 20, 30, 60, 100].indexOf(v)]}  +${v}`; audio.sfx("coin"); state = "wait"; t = rnd(1.2, 3.2); } }; r.key = (k, d) => { if (d && k === "Space") r.down(0, 0); };
  r.update = (dt) => { time -= dt; if (state === "wait") { t -= dt; if (t <= 0) { state = "bite"; bite = 0.9; audio.sfx("splash"); } } else if (state === "bite") { bite -= dt; if (bite <= 0) { state = "wait"; t = rnd(1.2, 3); msg = "It got away…"; } } r.info = `⏱ ${Math.ceil(time)}   🎣 ${caught}`; if (time <= 0) r.done = true; };
  r.draw = (c) => { bg(c, "#bfe0f8", "#4a9bd8"); c.fillStyle = "#3a8ac8"; c.fillRect(0, 300, W, 340); c.strokeStyle = "rgba(255,255,255,0.4)"; for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(i * 70, 340 + (i % 3) * 60); c.quadraticCurveTo(i * 70 + 20, 330 + (i % 3) * 60, i * 70 + 40, 340 + (i % 3) * 60); c.stroke(); } c.strokeStyle = "#8a5a3b"; c.lineWidth = 6; c.beginPath(); c.moveTo(60, 300); c.lineTo(240, 150); c.stroke(); c.strokeStyle = "#ddd"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(240, 150); c.lineTo(300, state === "bite" ? 400 : 380); c.stroke(); circ(c, 300, state === "bite" ? 400 + Math.sin(performance.now() / 40) * 6 : 380, 9, state === "bite" ? "#ff4f6a" : "#fff"); if (state === "bite") txt(c, "❗ TAP NOW!", 240, 220, 40, "#ff4f6a"); txt(c, msg, 240, 520, 24, "#fff"); txt(c, "Wait for the bite, then tap!", 240, 620, 15, "#fff"); };
  return r;
}

export const GAMES: GameDef[] = [
  { id: "airhockey", name: "Air Hockey", cat: "Arcade", hb: true, desc: "Beat the arcade bot — first to five goals.", icon: "🏒", make: airhockey },
  { id: "bowling", name: "Bowling", cat: "Arcade", hb: true, desc: "Lock your aim, set the power, knock them all down.", icon: "🎳", make: bowling },
  { id: "basketball", name: "Basketball Shooting", cat: "Arcade", hb: true, desc: "30 seconds. Sling shots into the hoop.", icon: "🏀", make: () => basketball("arcade") },
  { id: "golf", name: "Mini Golf", cat: "Arcade", hb: true, desc: "Three holes. Fewer strokes, more points.", icon: "⛳", make: golf },
  { id: "tabletennis", name: "Table Tennis", cat: "Arcade", hb: true, desc: "Rally against the bot — don't miss.", icon: "🏓", make: pong },
  { id: "racing", name: "Racing Arcade", cat: "Arcade", hb: true, desc: "Dodge traffic and collect stars for 45 seconds.", icon: "🏎️", make: () => racing("car") },
  { id: "claw", name: "Claw Machine", cat: "Arcade", hb: true, desc: "Five tries to grab the best prizes.", icon: "🧸", make: claw },
  { id: "wheel", name: "Prize Wheel", cat: "Arcade", hb: true, desc: "Three spins. Chase the 500!", icon: "🎡", make: wheel },
  { id: "whack", name: "Whack-a-Mole", cat: "Arcade", hb: true, desc: "30 seconds of mole mayhem.", icon: "🔨", make: whack },
  { id: "rhythm", name: "Rhythm Game", cat: "Arcade", hb: true, desc: "Hit the notes — D F J K or tap the lanes.", icon: "🎵", make: rhythm },
  { id: "badminton", name: "Badminton", cat: "Outdoor", hb: true, desc: "Time your swing and keep the rally alive.", icon: "🏸", make: badminton },
  { id: "penalty", name: "Football Penalty Shootout", cat: "Outdoor", hb: true, desc: "Five kicks. Beat the keeper.", icon: "⚽", make: penalty },
  { id: "basketball2", name: "Street Basketball", cat: "Outdoor", hb: true, desc: "The hoop moves! Time your shots.", icon: "🏀", make: () => basketball("street") },
  { id: "treasure", name: "Treasure Hunt", cat: "Outdoor", hb: true, desc: "Find the 10 hidden stars across the city." , icon: "🗺️" },
  { id: "hide", name: "Hide and Seek", cat: "Outdoor", hb: true, desc: "One hides, one seeks — in the real 3D city.", icon: "🙈" },
  { id: "obstacle", name: "Obstacle Course", cat: "Outdoor", hb: true, desc: "Sprint and hurdle for 40 seconds.", icon: "🏃", make: runner },
  { id: "kart", name: "Kart Racing", cat: "Outdoor", hb: true, desc: "Two laps against three rival karts.", icon: "🏁", make: kart },
  { id: "fishing", name: "Fishing", cat: "Outdoor", hb: true, desc: "Patience… then tap when it bites.", icon: "🎣", make: fishing },
  { id: "boat", name: "Boat Racing", cat: "Outdoor", hb: true, desc: "Dodge logs, collect stars down the river.", icon: "🚤", make: () => racing("boat") },
  { id: "riddle", name: "Puzzle Hunt", cat: "Outdoor", hb: true, desc: "Solve five riddles." , icon: "🧩" },
  { id: "ttt", name: "Tic-Tac-Toe", cat: "Two-Player", hb: true, desc: "Classic three in a row.", icon: "❌" },
  { id: "c4", name: "Connect Four", cat: "Two-Player", hb: true, desc: "Drop discs, connect four.", icon: "🔴" },
  { id: "rps", name: "Rock-Paper-Scissors", cat: "Two-Player", hb: true, desc: "Best of three, picks hidden until both choose.", icon: "✂️" },
  { id: "memory", name: "Memory Matching", cat: "Two-Player", hb: true, desc: "Take turns flipping cards, find the pairs.", icon: "🃏" },
  { id: "reaction", name: "Reaction Speed", cat: "Two-Player", hb: true, desc: "Tap when the screen turns gold. Don't jump the gun!", icon: "⚡" },
  { id: "trivia", name: "Trivia Quiz", cat: "Two-Player", hb: true, desc: "Eight questions, one winner.", icon: "🧠" },
  { id: "knows", name: "Who Knows Whom Better?", cat: "Two-Player", hb: true, desc: "Answer about yourself, guess about your partner.", icon: "💞" },
  { id: "word", name: "Word Guessing", cat: "Two-Player", hb: true, desc: "Hangman: one sets a word, one guesses.", icon: "🔤" },
  { id: "draw", name: "Draw & Guess", cat: "Two-Player", hb: true, desc: "One draws a secret word, the other guesses.", icon: "🎨" },
  { id: "guessphoto", name: "Guess the Photograph", cat: "Two-Player", hb: true, desc: "Uses your own uploaded photos: when or which caption?", icon: "📷" },
];
