import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Appearance, DEFAULT_APP, Ev, NAMES, PlayerNet, Shared, Slot, SLOTS, SyncResponse, TRACKS, other } from "@/shared/common";
import { World, SPAWN, GATHER, STAR_POS, GIFT_POS, VLight } from "./world";
import { buildRides } from "./rides";
import { Character } from "./character";
import { Birds, Crowd, Falling, Fireworks, Rain, Sky, Traffic, puff } from "./fx";
import { audio } from "./audio";
import { Clock, split } from "./clock";
import { PhotoLib } from "./photos";
import { Screen, angDiff, clamp, fmtDate, lerp, pad2, rng, smooth, glowSprite } from "./util";
import type { Net } from "./net";

export interface Settings { quality: "high" | "medium" | "low"; time: "auto" | "day" | "sunset" | "night"; weather: "auto" | "clear" | "cloudy" | "rain"; master: number; music: number; sfx: number; sens: number; dev: boolean }
export const defaultSettings: Settings = { quality: "high", time: "auto", weather: "auto", master: 0.8, music: 0.7, sfx: 0.8, sens: 1, dev: false };

export interface CelebState { phase: string; big: number | null; msg: string | null; sub: string | null; free: boolean; frameCount: number }
export interface HudInfo { zone: string; mode: string; cine: boolean; hide: { counting: number; role: "hider" | "seeker" } | null; rideWait: number; me: { x: number; z: number; ry: number }; partner: { x: number; z: number; online: boolean } | null; stars: number; ping: { x: number; z: number } | null; fps: number }
export interface EngineCb {
  hint(label: string | null): void; panel(name: string, data?: Record<string, unknown>): void; toast(msg: string): void; celeb(c: CelebState): void; hud(h: HudInfo): void; fade(): void; shot(url: string, banner: boolean): void;
}
interface RemoteP { ch: Character; target: THREE.Vector3; ry: number; net: PlayerNet | null; app: string; talk: number; visible: boolean }

const ZONE_NAMES: Record<string, string> = { city: "City Centre", square: "New Year Celebration Square", park: "Central Park", fun: "Amusement Park", club: "Dance Club District", cinema: "Memory Cinema Street", lounge: "Music Lounge", sports: "Sports Park", tower: "Rooftop Tower District" };
const EMOTE_DUR: Record<string, number> = { wave: 3.6, greet: 3, highfive: 2.6, laugh: 4, celebrate: 4.5, selfie: 4.5, point: 3, lookSky: 4.5, cheer: 3.6, clap: 4 };

export class Engine {
  renderer: THREE.WebGLRenderer; composer: EffectComposer | null = null; bloom: UnrealBloomPass | null = null;
  world: World; camera: THREE.PerspectiveCamera; sky: Sky; fw: Fireworks; confetti: Falling; petals: Falling; rain: Rain; birds: Birds; traffic: Traffic; crowd: Crowd;
  sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; fog: THREE.FogExp2; aura!: THREE.Points;
  raf = 0; last = performance.now(); t = 0; disposed = false;
  slot: Slot; me!: RemoteP; partner: RemoteP | null = null; menuMode: boolean;
  pos = new THREE.Vector3(); velY = 0; yaw = 0; onGround = true; moving = false; runningNow = false; stepAcc = 0;
  camYaw = 0; camPitch = 0.32; camDist = 5.6; camPos = new THREE.Vector3(); camLook = new THREE.Vector3();
  input = { mx: 0, my: 0, run: false, keys: new Set<string>(), jump: false };
  mode: "free" | "sit" | "ride" = "free"; sitInfo: { y: number; yaw: number; swing?: number; px?: number; pz?: number; prev: THREE.Vector3 } | null = null; rideId = ""; boardedAt = 0; rideSlotIdx = 0;
  emote = { name: "", until: 0 }; exprUntil = 0; exprName = ""; cine: { pos: THREE.Vector3; look: THREE.Vector3; until: number } | null = null;
  shared: Shared | null = null; hint = ""; hintTarget: { id: string; kind: string; data?: Record<string, unknown> } | null = null;
  wantShot: { banner: boolean } | null = null; freeCam = false; pingMark: { x: number; z: number; until: number } | null = null;
  celebState: CelebState = { phase: "idle", big: null, msg: null, sub: null, free: false, frameCount: 0 };
  lastBig = -1; lastSlot = -1; lastPhase = ""; prevR = Infinity; slideKey = ""; screenT = 0; hudT = 0; fps = 60; fpsAcc = 0; fpsN = 0;
  floating: { g: THREE.Group; pic: THREE.Mesh; mat: THREE.MeshBasicMaterial; border: THREE.Mesh; a: number; r: number; h: number; sp: number; photoIdx: number; born: number; hh: number }[] = [];
  musicKey = ""; env = { night: 0, weather: 0, festive: 0 }; festiveSm = 0; frameSig = ""; envT = 0; clubOn = false; dragging = false; lastPtr = { x: 0, y: 0 };
  collectedStars = new Set<string>(); shownGifts = new Set<string>(); doorAnim = 0; lastShared: Shared | null = null; swingPhase = 0;

  constructor(public canvas: HTMLCanvasElement, public opts: { slot: Slot; clock: Clock; photos: PhotoLib | null; settings: Settings; cb: EngineCb; net: Net | null; menu?: boolean }) {
    this.slot = opts.slot; this.menuMode = !!opts.menu;
    const q = opts.settings.quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: q !== "low", powerPreference: "high-performance", alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === "high" ? 2 : q === "medium" ? 1.5 : 1));
    this.renderer.shadowMap.enabled = q !== "low"; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.world = new World(); const w = this.world; w.finalizeInstances(w.windTime); buildRides(w); w.mergeStatic();
    const sc = w.scene; this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1800);
    const pm = new THREE.PMREMGenerator(this.renderer); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = 0.5;
    this.fog = new THREE.FogExp2("#cfe0f0", 0.0032); sc.fog = this.fog;
    this.sky = new Sky(sc);
    this.sun = new THREE.DirectionalLight("#fff2dd", 2.6); this.sun.castShadow = q !== "low"; const ss = q === "high" ? 2048 : 1024; this.sun.shadow.mapSize.set(ss, ss);
    const sh = this.sun.shadow.camera; sh.left = -60; sh.right = 60; sh.top = 60; sh.bottom = -60; sh.near = 1; sh.far = 320; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.05;
    sc.add(this.sun, this.sun.target); this.hemi = new THREE.HemisphereLight("#bcd8ff", "#7a8a5a", 0.8); sc.add(this.hemi);
    for (let i = 0; i < 8; i++) { const pl = new THREE.PointLight("#fff", 0, 20, 1.6); sc.add(pl); this.pool.push(pl); }
    this.fw = new Fireworks(sc); this.confetti = new Falling(sc, q === "low" ? 400 : 1100, false); this.petals = new Falling(sc, q === "low" ? 250 : 600, true); this.rain = new Rain(sc); this.birds = new Birds(sc);
    this.traffic = new Traffic(w); this.crowd = new Crowd(sc);
    if (q !== "low") {
      this.composer = new EffectComposer(this.renderer); this.composer.addPass(new RenderPass(sc, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.4, 0.7, 0.9); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    }
    // aura particles
    const ag = new THREE.BufferGeometry(); ag.setAttribute("position", new THREE.BufferAttribute(new Float32Array(90 * 3), 3));
    this.aura = new THREE.Points(ag, new THREE.PointsMaterial({ size: 0.28, color: "#ffe6a0", map: glowSprite("#fff", 1).material.map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.aura.frustumCulled = false; this.aura.visible = false; sc.add(this.aura);
    // characters
    const mk = (s: Slot): RemoteP => { const ch = new Character(DEFAULT_APP[s], s === "rishika", true); sc.add(ch.root); return { ch, target: new THREE.Vector3(), ry: 0, net: null, app: "", talk: 0, visible: true }; };
    this.me = mk(this.slot);
    if (this.menuMode) { const p = mk(other(this.slot)); p.ch.root.position.set(1.6, 0, 7); p.ch.root.rotation.y = Math.PI + 0.4; this.partner = p; this.me.ch.root.position.set(-1.2, 0, 7); this.me.ch.root.rotation.y = Math.PI - 0.4; }
    else { const sp = SPAWN[this.slot]; this.pos.set(sp[0], 0, sp[1]); this.yaw = Math.PI; this.camYaw = 0; }
    if (!this.menuMode) { this.camera.position.set(this.pos.x, 3.2, this.pos.z + 6); this.camLook.set(this.pos.x, 1.4, this.pos.z); }
    this.resize(); this.bind(); this.applySettings();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ---------- setup ----------
  applySettings() { const s = this.opts.settings; audio.setVol("master", s.master); audio.setVol("music", s.music); audio.setVol("sfx", s.sfx); }
  private handlers: [EventTarget, string, EventListener][] = [];
  private on(t: EventTarget, e: string, f: (ev: never) => void, o?: AddEventListenerOptions) { t.addEventListener(e, f as EventListener, o); this.handlers.push([t, e, f as EventListener]); }
  bind() {
    const c = this.canvas;
    this.on(window, "resize", () => this.resize());
    this.on(window, "keydown", (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      this.input.keys.add(e.code); if (e.code === "Space") { this.input.jump = true; e.preventDefault(); }
      if (e.code === "KeyE") this.interact(); if (e.code === "KeyC") this.opts.cb.panel("chat"); if (e.code === "KeyG") this.opts.cb.panel("games"); if (e.code === "KeyM") this.opts.cb.panel("music"); if (e.code === "KeyB") this.opts.cb.panel("emotes"); if (e.code === "KeyP") this.opts.cb.panel("gallery");
      if (e.code === "Digit1") this.doEmote("wave"); if (e.code === "Digit2") this.doEmote("dance"); if (e.code === "Digit3") this.doEmote("laugh"); if (e.code === "Digit4") this.doEmote("celebrate");
    });
    this.on(window, "keyup", (e: KeyboardEvent) => { this.input.keys.delete(e.code); });
    this.on(window, "blur", () => this.input.keys.clear());
    this.on(c, "pointerdown", (e: PointerEvent) => { if (e.pointerType === "touch" && e.clientX < window.innerWidth * 0.38 && e.clientY > window.innerHeight * 0.35) return; this.dragging = true; this.lastPtr = { x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId); audio.unlock(); });
    this.on(c, "pointermove", (e: PointerEvent) => { if (!this.dragging) return; const k = 0.0052 * this.opts.settings.sens * (e.pointerType === "touch" ? 1.15 : 1); this.camYaw -= (e.clientX - this.lastPtr.x) * k; this.camPitch = clamp(this.camPitch + (e.clientY - this.lastPtr.y) * k, -0.2, 1.3); this.lastPtr = { x: e.clientX, y: e.clientY }; if (this.celebState.phase === "midnight" || this.celebState.phase === "montage") this.freeCam = true; });
    this.on(c, "pointerup", () => { this.dragging = false; }); this.on(c, "pointercancel", () => { this.dragging = false; });
    this.on(c, "wheel", (e: WheelEvent) => { this.camDist = clamp(this.camDist + e.deltaY * 0.004, 2.2, 14); }, { passive: true });
    this.on(c, "contextmenu", (e: Event) => e.preventDefault());
  }
  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w / h < 0.8 ? 72 : 60; this.camera.updateProjectionMatrix(); this.composer?.setSize(w, h);
  }
  dispose() {
    this.disposed = true; cancelAnimationFrame(this.raf); for (const [t, e, f] of this.handlers) t.removeEventListener(e, f);
    audio.stop(); this.composer?.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss();
  }

  // ---------- actions from UI ----------
  setMove(x: number, y: number) { this.input.mx = x; this.input.my = y; }
  setRun(v: boolean) { this.input.run = v; }
  jump() { this.input.jump = true; }
  send(a: Record<string, unknown>) { this.opts.net?.send(a); }
  toast(m: string) { this.opts.cb.toast(m); }

  doEmote(name: string) {
    if (this.menuMode) return; audio.unlock();
    if (this.mode === "ride") return;
    if (name === "sit") { const it = this.nearestInteract(4, "sit"); if (it) this.startSit(it); else this.toast("Find a bench, chair or sofa to sit on."); return; }
    if (name === "groupPhoto") { this.groupPhoto(); return; }
    if (["smile", "surprised", "happy"].includes(name)) { this.exprName = name; this.exprUntil = this.t + 3.5; this.send({ type: "emote", name }); return; }
    if (name === "dance") name = "dance" + (1 + Math.floor(Math.random() * 5));
    if (name === "syncdance") { const d = "dance" + (1 + Math.floor(Math.random() * 5)); this.send({ type: "fx", name: "syncdance:" + d }); this.startEmote(d); return; }
    this.startEmote(name); this.send({ type: "emote", name });
    const p = this.pos.clone(); p.y += 1.9;
    if (["wave", "greet", "highfive", "cheer", "celebrate"].includes(name)) { puff(this.fw, p, name === "celebrate" ? "#ffd98a" : "#ff9ac0", 22, 2.5, 3); audio.sfx(name === "celebrate" ? "win" : "pop"); }
    if (name === "laugh") this.exprName = "laugh", this.exprUntil = this.t + 4;
  }
  startEmote(name: string) { if (this.mode !== "free") return; this.emote = { name, until: name.startsWith("dance") ? Infinity : this.t + (EMOTE_DUR[name] ?? 3) }; }
  groupPhoto() {
    const pr = this.partner; if (!pr || !pr.net) { this.toast("Your partner needs to be online for a group photo."); return; }
    this.send({ type: "fx", name: "groupphoto" }); this.runGroupPhoto();
  }
  runGroupPhoto() {
    if (this.mode !== "free") return; this.startEmote("selfie"); this.toast("📸 Group photo! Smile…");
    const a = this.pos.clone(), b = this.partner?.ch.root.position.clone() ?? a.clone(); const mid = a.clone().add(b).multiplyScalar(0.5); const dir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const d = Math.max(4.5, a.distanceTo(b) + 3.5);
    this.cine = { pos: mid.clone().addScaledVector(dir, d).add(new THREE.Vector3(0, 1.6, 0)), look: mid.clone().add(new THREE.Vector3(0, 1.3, 0)), until: this.t + 3.2 };
    setTimeout(() => { if (!this.disposed) { this.wantShot = { banner: false }; this.opts.cb.fade(); audio.sfx("pop"); } }, 2100);
  }
  takePhoto(banner = false) { this.wantShot = { banner }; audio.sfx("pop"); this.opts.cb.fade(); }
  teleportToSquare() { this.teleport(new THREE.Vector3(GATHER.x + (this.slot === "rishika" ? -1.5 : 1.5), 0, GATHER.z + 6), 0); }
  teleport(p: THREE.Vector3, yaw: number) { this.mode = "free"; this.sitInfo = null; this.pos.copy(p); this.velY = 0; this.yaw = yaw; this.camYaw = yaw + Math.PI; this.opts.cb.fade(); audio.sfx("whoosh"); }
  setPreview(remainingMs: number | null) { this.send(remainingMs === null ? { type: "preview", op: "stop" } : { type: "preview", op: "start", remainingMs }); }

  nearestInteract(maxD = 99, kind?: string) {
    let best: (typeof this.world.interacts)[number] | null = null, bd = 1e9;
    for (const it of this.world.interacts) {
      if (it.hidden || (kind && it.kind !== kind)) continue; if (it.kind === "gift" && this.shared?.gifts.includes(it.id)) continue;
      const dy = Math.abs(it.pos.y - this.pos.y); if (dy > 4 && it.pos.y < 20) continue; if (it.pos.y > 20 && dy > 6) continue;
      const d = Math.hypot(it.pos.x - this.pos.x, it.pos.z - this.pos.z); const lim = Math.min(maxD, it.r); if (d < lim && d < bd) { bd = d; best = it; }
    }
    return best;
  }
  startSit(it: { pos: THREE.Vector3; data?: Record<string, unknown>; kind: string }) {
    const d = it.data ?? {}; this.sitInfo = { y: Number(d.y ?? 0.5), yaw: Number(d.yaw ?? 0), prev: this.pos.clone() };
    this.pos.set(it.pos.x, 0, it.pos.z); if (Number(d.y) > 20) this.pos.y = Number(d.y) - 0.45; else if (it.pos.y > 1) this.pos.y = it.pos.y;
    this.mode = "sit"; this.emote.name = ""; if (d.panel) this.opts.cb.panel(String(d.panel)); audio.sfx("click");
    if (d.ground) this.sitInfo.y = 0.55;
  }

  interact() {
    audio.unlock(); if (this.menuMode) return;
    if (this.mode === "sit") { this.standUp(); return; }
    if (this.mode === "ride") { if (this.rideState(this.rideId)?.running !== true || (this.rideState(this.rideId)?.tr ?? 0) <= 0.05) this.leaveRide(); return; }
    const h = this.shared?.hide;
    if (h && h.seeker === this.slot && this.partner?.net && Math.hypot(this.partner.ch.root.position.x - this.pos.x, this.partner.ch.root.position.z - this.pos.z) < 5.5) { this.send({ type: "hide", op: "found" }); return; }
    const it = this.nearestInteract(); if (!it) return;
    const cb = this.opts.cb, d = it.data ?? {};
    switch (it.kind) {
      case "sit": this.startSit(it); break;
      case "swing": { const idx = Number(d.i); this.sitInfo = { y: 0, yaw: 0, swing: idx, px: Number(d.px), pz: Number(d.pz), prev: this.pos.clone() }; this.mode = "sit"; audio.sfx("whoosh"); break; }
      case "door": { const dr = this.world.doors[Number(d.i)]; dr.open = !dr.open; dr.box.active = !dr.open; audio.sfx("door" in {} ? "open" : "open"); break; }
      case "panel": cb.panel(String(d.panel), d); break;
      case "game": cb.panel("games", { launch: d.game }); break;
      case "teleport": { const to = d.to as number[]; this.teleport(new THREE.Vector3(to[0], to[1], to[2]), Number(d.yaw ?? 0)); break; }
      case "ride": this.board(String(d.id)); break;
      case "food": cb.panel("menu", d); break;
      case "gift": { this.send({ type: "collect", kind: "gift", id: it.id }); const msgs = ["🎁 A tiny paper crane — folded just for you.", "🎁 A voucher: one free hug, redeemable anytime.", "🎁 Confetti pops out! Today's a good day.", "🎁 A note: 'You two make this city brighter.'", "🎁 A golden ticket for the best seat on the Ferris wheel.", "🎁 A little star sticker for your collection."]; this.toast(msgs[Number(it.id.slice(1)) % msgs.length]); puff(this.fw, it.pos.clone().add(new THREE.Vector3(0, 1, 0)), "#ffd98a", 40, 4, 4); audio.sfx("star"); break; }
      case "duck": { this.send({ type: "collect", kind: "duck", id: "d" }); this.toast("🦆 Quack! The ducks loved the breadcrumbs."); audio.chirp(0.12); puff(this.fw, it.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), "#fff3c8", 14, 2, 2); break; }
      case "vend": { const l = ["🥤 Rose lemonade", "🍫 Chocolate bar", "🍪 Cookies", "🍿 Popcorn", "🧃 Mango juice"]; this.toast(`You got: ${l[Math.floor(Math.random() * l.length)]}`); audio.sfx("coin"); this.startEmote("cheer"); break; }
      case "photo": this.takePhoto(false); this.startEmote("selfie"); break;
      case "secret": { this.send({ type: "collect", kind: "secret", id: it.id }); cb.panel("note", { text: d.text }); audio.sfx("star"); break; }
      case "telescope": { const c = this.pos.clone(); this.cine = { pos: c.clone().add(new THREE.Vector3(0, 1.7, 0.5)), look: c.clone().add(new THREE.Vector3(30, 60, -80)), until: this.t + 6 }; this.startEmote("lookSky"); this.toast("🔭 You can see the Celebration Square glittering far away — and so many stars."); break; }
      case "hide": { if (this.shared?.hide) this.toast("A game of hide & seek is already running!"); else { this.send({ type: "hide", op: "start" }); this.toast("🙈 You're hiding! Run and find a spot — your partner counts to 25."); } break; }
      case "dance": this.doEmote("syncdance"); break;
    }
  }
  standUp() { this.mode = "free"; const prev = this.sitInfo?.prev; const f = new THREE.Vector3(Math.sin(this.sitInfo?.yaw ?? this.yaw), 0, Math.cos(this.sitInfo?.yaw ?? this.yaw)); if (this.sitInfo?.swing !== undefined) this.pos.set((this.sitInfo.px ?? 0), 0, (this.sitInfo.pz ?? 0) + 2.2); else if (prev) { this.pos.x += f.x * 0.9; this.pos.z += f.z * 0.9; this.pos.y = Math.max(this.pos.y, this.world.height(this.pos.x, this.pos.z, this.pos.y + 1)); } this.sitInfo = null; }
  board(id: string) {
    const def = this.world.rides[id]; if (!def) return;
    this.mode = "ride"; this.rideId = id; this.boardedAt = this.t; this.rideSlotIdx = SLOTS.indexOf(this.slot); this.emote.name = "";
    this.send({ type: "ride", op: "board", id, dur: def.dur, seat: this.rideSlotIdx }); audio.sfx("click");
  }
  leaveRide() { const def = this.world.rides[this.rideId]; this.send({ type: "ride", op: "leave", id: this.rideId }); this.mode = "free"; if (def) { this.pos.copy(def.exit); } this.velY = 0; this.rideId = ""; }
  rideState(id: string) {
    const r = this.shared?.rides[id]; if (!r) return null; const now = this.opts.clock.now();
    return { tr: Math.max(0, (now - r.startAt) / 1000), running: true, wait: Math.max(0, (r.startAt - now) / 1000), dur: r.dur, riders: r.riders };
  }

  // ---------- network ----------
  getNet(): PlayerNet {
    const anim = this.currentAnim();
    return { x: this.pos.x, y: this.pos.y, z: this.pos.z, ry: this.me.ch.root.rotation.y, anim, spd: this.moving ? (this.runningNow ? 5.4 : 2.6) : 0, expr: this.exprUntil > this.t ? this.exprName : "", ride: this.mode === "ride" ? this.rideId : "", seat: this.rideSlotIdx };
  }
  currentAnim() {
    if (this.mode === "ride") return "ride"; if (this.mode === "sit") return "sit";
    if (this.celebState.phase === "midnight" && this.celebForce > this.t) return "celebrate";
    if (this.emote.name && this.emote.until > this.t) return this.emote.name;
    if (!this.onGround) return "jump"; if (this.moving) return this.runningNow ? "run" : "walk"; return "idle";
  }
  celebForce = 0;
  applySync(r: SyncResponse, fresh: { chat: number; ev: number }) {
    this.lastShared = this.shared; this.shared = r.shared; const slots = SLOTS;
    for (const s of slots) {
      const p = r.players[s]; if (!p || s === this.slot) continue;
      if (!this.partner) { const ch = new Character(p.app, s === "rishika", true); this.world.scene.add(ch.root); this.partner = { ch, target: new THREE.Vector3(), ry: 0, net: null, app: "", talk: 0, visible: false }; }
      const sig = JSON.stringify(p.app); if (sig !== this.partner.app) { this.partner.app = sig; this.partner.ch.setAppearance(p.app); }
      this.partner.net = p.online ? p.net : null;
      if (p.net && p.online) { this.partner.target.set(p.net.x, p.net.y, p.net.z); this.partner.ry = p.net.ry; if (!this.partner.visible || this.partner.ch.root.position.distanceTo(this.partner.target) > 12) { this.partner.ch.root.position.copy(this.partner.target); } this.partner.visible = true; }
      else this.partner.visible = false;
    }
    const mine = r.players[this.slot]; if (mine) { const sig = JSON.stringify(mine.app); if (sig !== this.me.app) { this.me.app = sig; this.me.ch.setAppearance(mine.app); } }
    this.opts.photos && r.shared.photoRev !== this.photoRev && ((this.photoRev = r.shared.photoRev), this.opts.photos.refresh().then(() => { this.frameSig = ""; }));
    this.processEvents(r.events); void fresh;
    for (const m of r.chat) { if (m.sender !== "system" && m.sender !== this.slot && this.partner) this.partner.talk = this.t + 2.5; else if (m.sender === this.slot) this.me.talk = this.t + 2.5; }
    // visual state of collectibles
    for (const id of r.shared.stars) { const m = this.world.starMeshes[id]; if (m) m.visible = false; }
    for (const id of r.shared.gifts) { const m = this.world.giftMeshes[id]; if (m) m.visible = false; }
    const h = r.shared.hide; if (h && h.hider === this.slot && h.found) this.send({ type: "hide", op: "stop" });
  }
  photoRev = -1;
  processEvents(evs: Ev[]) {
    for (const e of evs) {
      const mineEv = e.slot === this.slot;
      const who = e.slot ? NAMES[e.slot] : "";
      const pos = (!mineEv && this.partner ? this.partner.ch.root.position : this.pos).clone(); pos.y += 1.9;
      switch (e.t) {
        case "emote": if (!mineEv) { if (["wave", "greet", "highfive", "cheer", "celebrate"].includes(e.a ?? "")) puff(this.fw, pos, "#ff9ac0", 18, 2.2, 3); if (e.a === "highfive" && this.emote.name === "highfive") { puff(this.fw, pos, "#ffd98a", 50, 4, 5); audio.sfx("star"); } } break;
        case "fx": if (!mineEv) { if (e.a?.startsWith("syncdance:")) { this.startEmote(e.a.split(":")[1]); this.toast(`💃 ${who} wants to dance together!`); } else if (e.a === "groupphoto") this.runGroupPhoto(); } break;
        case "ping": if (!mineEv) { this.pingMark = { x: e.x ?? 0, z: e.z ?? 0, until: this.t + 12 }; this.toast(`📍 ${who}: ${e.a || "Meet me here!"}`); audio.sfx("msg"); } break;
        case "collect": if (e.a === "star") { this.toast(`⭐ ${who} found a star! (${e.n}/10)`); audio.sfx("star"); } else if (e.a === "duck" && !mineEv) this.toast(`🦆 ${who} fed the ducks`); else if (e.a === "gift" && !mineEv) this.toast(`🎁 ${who} opened a gift`); break;
        case "ach": this.toast(`🏆 Achievement: ${e.a}`); audio.sfx("win"); break;
        case "score": if (!mineEv) this.toast(`🎯 ${who} scored ${e.n} in ${e.a}`); break;
        case "toast": if (mineEv) this.toast(e.a ?? ""); break;
        case "ridecall": if (!mineEv) { this.toast(`🎢 ${who} is boarding the ${this.world.rides[e.a ?? ""]?.name ?? "ride"} — join in!`); audio.sfx("bell"); } break;
        case "join": if (!mineEv) { this.toast(`${who} entered the city 💫`); audio.sfx("msg"); } break;
        case "hide": this.toast(this.shared?.hide?.seeker === this.slot ? "🙈 Hide & seek! Count to 25 — then find your partner!" : "🙈 Hide & seek started!"); break;
        case "found": this.toast("🎉 Found! Hide & seek complete."); audio.sfx("win"); break;
        case "gamestart": if (!mineEv) { this.toast(`🎮 ${who} started a game — join in!`); this.opts.cb.panel("games", { open: true }); } break;
        case "gamedone": audio.sfx("win"); break;
        case "msg": break;
      }
    }
  }

  // ---------- main loop ----------
  loop = () => {
    if (this.disposed) return; this.raf = requestAnimationFrame(this.loop);
    const now = performance.now(); const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.t += dt;
    this.fpsAcc += dt; this.fpsN++; if (this.fpsAcc > 1) { this.fps = this.fpsN / this.fpsAcc; this.fpsAcc = 0; this.fpsN = 0; }
    this.update(dt); this.render();
  };

  private tmpV = new THREE.Vector3();
  update(dt: number) {
    const clock = this.opts.clock, sNow = clock.now(), t = this.t;
    const music = this.shared?.music; const bpm = TRACKS[music?.track ?? 3].bpm; const beat = (sNow / 1000) * (bpm / 60);
    const R = clock.remaining();
    if (this.menuMode) this.updateMenu(dt, beat); else this.updatePlayer(dt, beat);
    // partner
    if (this.partner) {
      const p = this.partner, n = p.net; p.ch.root.visible = p.visible || this.menuMode;
      if (n && !this.menuMode) {
        p.ch.root.position.lerp(p.target, 1 - Math.exp(-dt * 11)); p.ch.root.rotation.y += angDiff(p.ch.root.rotation.y, p.ry) * Math.min(1, dt * 12);
        const look = this.me.ch.root.position.distanceTo(p.ch.root.position) < 9 ? this.me.ch.root.position.clone().add(new THREE.Vector3(0, 1.5, 0)) : null;
        p.ch.update(dt, { anim: n.anim, spd: n.spd, expr: n.expr, look, talk: p.talk > t, time: sNow / 1000, beat });
        if (n.anim === "walk" || n.anim === "run") { this.pStep += dt * n.spd; if (this.pStep > 1.4) { this.pStep = 0; if (p.ch.root.position.distanceTo(this.pos) < 14) audio.sfx("step"); } }
      } else if (this.menuMode) p.ch.update(dt, { anim: "wave", spd: 0, expr: "smile", look: this.camera.position, time: t, beat });
    }
    const ambPos = this.menuMode ? this.camera.position : this.pos;
    // world animation & day/night
    this.world.windTime.value = t; this.world.lakeMat.emissiveIntensity = 0;
    this.updateEnv(dt, sNow, R, ambPos, beat);
    const env: { night: number; weather: number; festive: number; beat: number; levels: Uint8Array; dance: boolean; clubOn: boolean } = { ...this.env, beat, levels: audio.levels(), dance: false, clubOn: this.clubOn };
    for (const f of this.world.anim) f(t, dt, env);
    this.world.doors.forEach((d) => { const tgt = d.open ? -1.7 : 0; d.pivot.rotation.y += (tgt - d.pivot.rotation.y) * Math.min(1, dt * 6); });
    this.updateRides(dt);
    this.updateClubLounge(t, beat);
    this.traffic.update(dt, this.pos, this.env.night); this.birds.update(dt, t, this.env.night);
    this.crowd.update(dt, t, [this.pos, ...(this.partner && this.partner.visible ? [this.partner.ch.root.position] : [])], beat);
    this.updateCelebration(dt, R, sNow);
    this.fw.camPos.copy(this.camera.position); this.fw.update(dt);
    this.confetti.center.copy(this.pos); this.petals.center.copy(this.pos);
    this.confetti.update(dt, t, this.confLevel); this.petals.update(dt, t, this.petalLevel);
    this.rain.update(dt, this.camera.position, this.env.weather > 1.5 ? 1 : 0);
    this.updateScreens(dt, sNow, R);
    this.updateFrames(sNow, R);
    this.updateMusic(sNow, R);
    audio.ambience({ city: this.zoneW("city"), park: this.zoneW("park"), water: this.zoneW("park") * 0.6 + this.nearFountain(ambPos), fun: this.zoneW("fun") + this.zoneW("sports") * 0.3, club: 0, rain: this.env.weather > 1.5 ? 1 : 0, night: this.env.night, dt });
    this.hudT += dt; if (this.hudT > 0.2) { this.hudT = 0; this.pushHud(); }
  }
  pStep = 0; confLevel = 0; petalLevel = 0;
  zoneW(z: string) { const p = this.menuMode ? this.camera.position : this.pos; const zz = this.world.zoneAt(p.x, p.z); return zz === z ? 1 : z === "city" && (zz === "club" || zz === "cinema" || zz === "lounge" || zz === "tower") ? 0.6 : 0; }
  nearFountain(p: THREE.Vector3) { return Math.max(0, 1 - Math.hypot(p.x, p.z + 15) / 25) + Math.max(0, 1 - Math.hypot(Math.abs(p.x) - 24, p.z + 86) / 25); }

  updateMenu(dt: number, beat: number) {
    const t = this.t; const a = t * 0.07; const r = 24 + Math.sin(t * 0.1) * 4;
    this.camera.position.set(Math.sin(a) * r, 5 + Math.sin(t * 0.2) * 1.4, Math.cos(a) * r - 6); this.camLook.set(0, 3.2, -8); this.camera.lookAt(this.camLook); this.camera.updateMatrixWorld();
    this.me.ch.update(dt, { anim: "idle", spd: 0, expr: "smile", look: this.camera.position, time: t, beat });
    this.sun.target.position.set(0, 0, -6); this.sun.position.copy(this.sunDirV).multiplyScalar(110).add(this.sun.target.position);
  }
  sunDirV = new THREE.Vector3(0.5, 0.8, 0.3);

  updatePlayer(dt: number, beat: number) {
    const t = this.t, w = this.world, inp = this.input, k = inp.keys; const lockMove = this.celebLock > t;
    // input vector
    let mx = inp.mx, my = inp.my;
    if (k.has("KeyW") || k.has("ArrowUp")) my += 1; if (k.has("KeyS") || k.has("ArrowDown")) my -= 1; if (k.has("KeyA") || k.has("ArrowLeft")) mx -= 1; if (k.has("KeyD") || k.has("ArrowRight")) mx += 1;
    const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
    const wantMove = ml > 0.12 && !lockMove; const run = (inp.run || k.has("ShiftLeft") || k.has("ShiftRight")) && ml > 0.12;
    const doJump = inp.jump; inp.jump = false;
    if (this.mode === "free") {
      if (wantMove && this.emote.name) this.emote.name = "";
      const fwd = this.tmpV.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)); const rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
      const dx = fwd.x * my + rx * mx, dz = fwd.z * my + rz * mx; const sp = run ? 5.6 : 2.7;
      this.moving = wantMove; this.runningNow = run;
      const cur = this.vel2; const tx = wantMove ? dx * sp : 0, tz = wantMove ? dz * sp : 0; const a = 1 - Math.exp(-dt * (this.onGround ? 12 : 3)); cur.x += (tx - cur.x) * a; cur.z += (tz - cur.z) * a;
      this.pos.x += cur.x * dt; this.pos.z += cur.z * dt;
      if (wantMove) { const ry = Math.atan2(dx, dz); this.yaw = ry; }
      if (doJump && this.onGround && !lockMove) { this.velY = 5.6; this.onGround = false; audio.sfx("jump"); if (this.emote.name) this.emote.name = ""; }
      this.velY -= 15 * dt; this.pos.y += this.velY * dt;
      w.collide(this.pos, 0.42);
      const gh = w.height(this.pos.x, this.pos.z, this.pos.y + 0.7);
      if (this.pos.y <= gh) { if (!this.onGround && this.velY < -4) audio.sfx("land"); this.pos.y = gh; this.velY = 0; this.onGround = true; } else if (this.pos.y > gh + 0.12) this.onGround = false;
      if (this.moving && this.onGround) { this.stepAcc += Math.hypot(cur.x, cur.z) * dt; if (this.stepAcc > (run ? 1.9 : 1.3)) { this.stepAcc = 0; audio.sfx("step"); } }
      if (this.pos.y < -20) this.pos.set(SPAWN[this.slot][0], 0, SPAWN[this.slot][1]);
    } else if (this.mode === "sit") {
      const si = this.sitInfo!; this.moving = false;
      if (si.swing !== undefined) { const g = w.swingGroups[si.swing]; const th = g.rotation.x; this.pos.set(si.px!, 4 - 3.2 * Math.cos(th) - 0.47 + 0.0, si.pz! - 3.2 * Math.sin(th)); this.yaw = 0; }
      else { this.pos.y = Math.max(0, si.y - 0.45); this.yaw = si.yaw; if (si.y > 20) this.pos.y = si.y - 0.45; }
      if (wantMove || doJump) this.standUp();
    } else if (this.mode === "ride") {
      this.moving = false; const def = w.rides[this.rideId]; const st = this.rideState(this.rideId);
      if (def) {
        const anchor = def.seats[Math.min(this.rideSlotIdx, def.seats.length - 1)]; anchor.updateWorldMatrix(true, false); const v = this.tmpV; anchor.getWorldPosition(v); this.pos.set(v.x, v.y - 0.45, v.z);
        const q = anchor.getWorldQuaternion(new THREE.Quaternion()); const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q); this.yaw = Math.atan2(f.x, f.z);
        if (!st && this.t - this.boardedAt > 3) { this.mode = "free"; this.pos.copy(def.exit); this.rideId = ""; }
        else if (st && st.tr * 1000 > def.dur) { this.leaveRide(); this.toast("Hope you enjoyed the ride! 🎢"); }
        if (doJump && st && st.tr < 0.1) this.leaveRide();
      } else this.mode = "free";
    }
    // character visual
    const ch = this.me.ch; ch.root.position.copy(this.pos); ch.root.rotation.y += angDiff(ch.root.rotation.y, this.yaw) * Math.min(1, dt * (this.mode === "free" ? 12 : 30));
    // nearest look target
    let look: THREE.Vector3 | null = null;
    if (this.partner?.visible && this.partner.ch.root.position.distanceTo(this.pos) < 9) look = this.partner.ch.root.position.clone().add(new THREE.Vector3(0, 1.5, 0));
    else { const it = this.nearestInteract(7); if (it) look = it.pos.clone().add(new THREE.Vector3(0, 1.5, 0)); }
    const anim = this.currentAnim(); const spd = this.moving ? Math.hypot(this.vel2.x, this.vel2.z) : 0;
    ch.update(dt, { anim, spd, expr: this.exprUntil > t ? this.exprName : "", look: anim === "idle" || anim === "sit" ? look : null, talk: this.me.talk > t, time: this.opts.clock.now() / 1000, beat });
    // interact hint
    this.updateInteractHint();
    // star pickup
    for (const [id, x, y, z] of STAR_POS) { if (this.shared && !this.shared.stars.includes(id) && !this.collectedStars.has(id) && Math.hypot(x - this.pos.x, z - this.pos.z) < 1.8 && Math.abs(y - 1.4 - this.pos.y) < 2.5) { this.collectedStars.add(id); this.send({ type: "collect", kind: "star", id }); puff(this.fw, new THREE.Vector3(x, y, z), "#ffd24a", 40, 4, 4); } }
    void GIFT_POS;
    this.updateCamera(dt);
  }
  vel2 = { x: 0, z: 0 }; celebLock = 0;

  updateInteractHint() {
    let label: string | null = null;
    if (this.mode === "sit") label = "Stand up"; else if (this.mode === "ride") { label = (this.rideState(this.rideId)?.tr ?? 1) <= 0.05 ? "Leave ride" : null; }
    else {
      const h = this.shared?.hide;
      if (h && h.seeker === this.slot && this.partner?.visible && this.partner.ch.root.position.distanceTo(this.pos) < 5.5) label = `Tag ${NAMES[h.hider]}!`;
      else { const it = this.nearestInteract(); label = it ? it.label : null; }
    }
    if (label !== this.hint) { this.hint = label ?? ""; this.opts.cb.hint(label); }
  }

  updateCamera(dt: number) {
    const cam = this.camera; const head = this.tmpV.copy(this.pos).add(new THREE.Vector3(0, 1.55, 0)); const t = this.t;
    if (this.cine && this.cine.until > t) { cam.position.lerp(this.cine.pos, 1 - Math.exp(-dt * 3)); this.camLook.lerp(this.cine.look, 1 - Math.exp(-dt * 4)); cam.lookAt(this.camLook); cam.updateMatrixWorld(); return; }
    this.cine = null;
    if (this.celebCam && !this.freeCam) { cam.position.lerp(this.celebCam.pos, 1 - Math.exp(-dt * 2)); this.camLook.lerp(this.celebCam.look, 1 - Math.exp(-dt * 3)); cam.lookAt(this.camLook); cam.updateMatrixWorld(); return; }
    // keep camYaw behind the player when walking forward with no drag? (free orbit)
    const cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
    const ideal = new THREE.Vector3(head.x + Math.sin(this.camYaw) * cp * this.camDist, head.y + sp * this.camDist + 0.3, head.z + Math.cos(this.camYaw) * cp * this.camDist);
    const gh = this.world.height(ideal.x, ideal.z, head.y) + 0.4; if (ideal.y < gh) ideal.y = gh;
    // soften camera against building boxes: pull in if inside any
    const test = this.tmpV2.copy(ideal); for (let i = 0; i < 6; i++) { let hit = false; for (const b of this.world.boxes) if (b.active && test.x > b.minx && test.x < b.maxx && test.z > b.minz && test.z < b.maxz && test.y < b.y1 && test.y > b.y0 - 1) { hit = true; break; } if (!hit) break; test.lerp(head, 0.3); }
    cam.position.lerp(test, 1 - Math.exp(-dt * 10)); this.camLook.lerp(head, 1 - Math.exp(-dt * 14)); cam.lookAt(this.camLook); cam.updateMatrixWorld();
  }
  tmpV2 = new THREE.Vector3(); celebCam: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;

  // ---------- environment ----------
  updateEnv(dt: number, sNow: number, R: number, ambPos: THREE.Vector3, beat: number) {
    const s = this.opts.settings; const CYCLE = 20 * 60 * 1000;
    let hour = ((sNow % CYCLE) / CYCLE * 24 + 15) % 24;
    if (this.menuMode) hour = 17.6; else if (s.time === "day") hour = 12; else if (s.time === "sunset") hour = 17.7; else if (s.time === "night") hour = 23;
    // celebration night
    const cel = this.celebNight; if (cel > 0.001) { const h2 = 23.5; const d = angDiffHour(hour, h2); hour = (hour + d * cel + 24) % 24; }
    this.celebNight += ((R < 1200000 && R > -1800000 ? 1 : 0) - this.celebNight) * Math.min(1, dt * 0.5);
    const a = ((hour - 6) / 12) * Math.PI; const dirDay = new THREE.Vector3(Math.cos(a), Math.sin(a), 0.28).normalize();
    const e = Math.sin(a) * (hour >= 6 && hour <= 18 ? 1 : 1); const elev = hour >= 6 && hour <= 18 ? Math.sin(a) : -Math.abs(Math.sin(a)) * 0.9 - 0.05;
    const night = smooth(0.1, -0.12, elev); const sunset = Math.exp(-Math.pow(elev / 0.2, 2)) * (1 - night * 0.8); void e;
    let weather = 0; if (s.weather === "auto") { const k = Math.floor(sNow / (4 * 60 * 1000)); const h = Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1; weather = h < 0.62 ? 0 : h < 0.86 ? 1 : 2; } else weather = s.weather === "clear" ? 0 : s.weather === "cloudy" ? 1 : 2;
    if (this.menuMode) weather = 0; if (this.celebNight > 0.5) weather = Math.min(weather, 1);
    this.env.weather += (weather - this.env.weather) * Math.min(1, dt * 0.6); this.env.night += (night - this.env.night) * Math.min(1, dt * 2); const ni = this.env.night; const wx = this.env.weather;
    const cDay = ["#4d94e0", "#8ec5f0", "#e9f2f7"], cSun = ["#3a4a8c", "#d8709a", "#ffb480"], cNight = ["#050818", "#0d1432", "#1d2758"];
    const col = (i: number) => new THREE.Color(cDay[i]).lerp(new THREE.Color(cSun[i]), sunset).lerp(new THREE.Color(cNight[i]), ni);
    const grey = new THREE.Color("#8d97a6").multiplyScalar(1 - ni * 0.85); const gk = Math.min(1, wx * 0.45);
    const u = this.sky.uniforms; (u.top.value as THREE.Color).copy(col(0)).lerp(grey, gk); (u.mid.value as THREE.Color).copy(col(1)).lerp(grey, gk); (u.hor.value as THREE.Color).copy(col(2)).lerp(grey, gk * 0.8);
    const sunDir = elev > -0.05 ? dirDay : dirDay.clone().multiply(new THREE.Vector3(-1, -1, -1)); (u.sunDir.value as THREE.Vector3).copy(dirDay); (u.sunCol.value as THREE.Color).set(sunset > 0.3 ? "#ffa070" : "#ffe9b8"); u.glow.value = (1 - ni) * (1 - Math.min(1, wx * 0.5));
    this.sky.sun.position.copy(this.camera.position).addScaledVector(dirDay, 780); (this.sky.sun.material as THREE.SpriteMaterial).opacity = (1 - ni) * (1 - wx * 0.35); (this.sky.sun.material as THREE.SpriteMaterial).color.set(sunset > 0.3 ? "#ffb070" : "#fff2c8");
    const moonDir = dirDay.clone().multiplyScalar(-1); this.sky.moon.position.copy(this.camera.position).addScaledVector(moonDir.y > 0 ? moonDir : new THREE.Vector3(-0.5, 0.6, -0.4), 760); (this.sky.moon.material as THREE.SpriteMaterial).opacity = ni * (1 - wx * 0.5);
    this.sky.mesh.position.copy(this.camera.position); (this.sky.stars.material as THREE.PointsMaterial).opacity = ni * (1 - wx * 0.6); this.sky.stars.position.copy(this.camera.position); this.sky.stars.rotation.y = this.t * 0.002;
    this.sky.clouds.forEach((c, i) => { (c.material as THREE.SpriteMaterial).opacity = (0.35 + wx * 0.4) * (1 - ni * 0.7); (c.material as THREE.SpriteMaterial).color.copy(col(2)).lerp(new THREE.Color("#ffffff"), 0.4 - ni * 0.3).multiplyScalar(1 - wx * 0.25); c.position.x += dt * (1.2 + (i % 3)); if (c.position.x > 700) c.position.x = -700; c.position.y = 95 + (i % 5) * 18 - wx * 15; });
    // lights
    const dayI = (1 - ni) * (1 - wx * 0.45); const sunI = dayI * (2.7 - sunset * 1.0); const moonI = ni * 0.55;
    const useSun = ni < 0.5; this.sunDirV.copy(useSun ? dirDay : moonDir.y > 0 ? moonDir : new THREE.Vector3(-0.5, 0.6, -0.4));
    this.sun.intensity = useSun ? sunI + ni * 0.3 : moonI; this.sun.color.set(useSun ? (sunset > 0.25 ? "#ffb07a" : "#fff0d8") : "#9fb4ff");
    const center = this.menuMode ? this.sun.target.position : this.pos; this.sun.target.position.set(center.x, 0, center.z); this.sun.position.copy(this.sunDirV).multiplyScalar(130).add(this.sun.target.position);
    void sunDir;
    this.hemi.intensity = 0.25 + dayI * 0.65 + ni * 0.25; this.hemi.color.set(ni > 0.5 ? "#6677cc" : "#bcd8ff").lerp(new THREE.Color("#ffc8b0"), sunset * 0.5); this.hemi.groundColor.set(ni > 0.5 ? "#2a2440" : "#8a8a5a");
    this.fog.color.copy(u.hor.value as THREE.Color).lerp(new THREE.Color(ni > 0.5 ? "#141a3a" : "#c8d4e0"), wx * 0.25); this.fog.density = 0.0028 + wx * 0.004 + ni * 0.0006;
    this.world.scene.environmentIntensity = 0.15 + dayI * 0.6 + ni * 0.12;
    this.renderer.toneMappingExposure = 0.95 + ni * 0.25;
    if (this.bloom) { this.bloom.strength = 0.28 + ni * 0.5 + this.festiveSm * 0.25 + this.fw.flash * 0.5; this.bloom.threshold = 0.9 - ni * 0.15; this.bloom.radius = 0.6; }
    // night lights
    const fest = this.festiveSm; const nl = Math.max(ni, fest * 0.7);
    for (const m of this.world.windowMats) m.emissiveIntensity = ni * 1.5 + fest * 0.2;
    for (const e2 of this.world.nightEmissive) e2.m.emissiveIntensity = e2.base * nl * (1 + fest * 0.5);
    for (const s2 of this.world.nightSprites) (s2.s.material as THREE.SpriteMaterial).opacity = s2.base * (nl * 0.85 + 0.05) * (1 + fest * 0.2);
    for (const l of this.world.vlights) if (l.night) l.intensity = l.base * (0.15 + nl * 1.1 + fest * 0.5);
    this.updateLightPool();
    this.env.festive = fest;
    // zone for club lights
    const zz = this.world.zoneAt(ambPos.x, ambPos.z); this.clubOn = zz === "club" && Math.hypot(ambPos.x - 3, ambPos.z - 62) < 22;
    void beat;
    for (const c of this.world.festive) ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = fest * (0.1 + 0.1 * Math.sin(this.t * 2 + c.id));
  }
  celebNight = 0; pool: THREE.PointLight[] = [];
  updateLightPool() {
    const c = this.menuMode ? this.camera.position : this.pos; const arr: [number, VLight][] = [];
    for (const l of this.world.vlights) { if (l.intensity < 0.5) continue; const d2 = (l.pos.x - c.x) ** 2 + (l.pos.z - c.z) ** 2 + ((l.pos.y - c.y) * 0.5) ** 2; if (d2 < (l.dist * 1.6) ** 2) arr.push([d2 / (l.dist * l.dist), l]); }
    arr.sort((a, b) => a[0] - b[0]);
    this.pool.forEach((p, i) => { const it = arr[i]; if (!it) { p.intensity = 0; return; } const l = it[1]; p.position.copy(l.pos); p.color.copy(l.color); p.distance = l.dist; p.intensity = l.intensity; });
  }

  updateClubLounge(t: number, beat: number) {
    const w = this.world; const levels = audio.levels(); const playing = !!(this.shared?.music.playing) || this.celebMusic;
    if (this.clubOn || this.world.clubLights[0].intensity > 1) {
      w.clubLights.forEach((l, i) => { const target = this.clubOn ? 60 : 0; l.intensity += (target - l.intensity) * 0.1; l.pos.set(3 + Math.sin(t * 0.9 + i * 2.1) * 9, 6, 62 + Math.cos(t * 0.7 + i * 1.7) * 7); l.color.setHSL(((t * 0.08 + i * 0.3) % 1), 0.9, 0.55); });
      w.tiles.forEach((m, k) => { const i = k % 8, j = Math.floor(k / 8); const h = ((i + j) * 0.06 + Math.floor(beat / 2) * 0.13) % 1; const on = Math.sin(beat * Math.PI + i * 0.9 + j * 0.7) > -0.2; (m.material as THREE.MeshStandardMaterial).emissive.setHSL(h, 0.9, 0.5); (m.material as THREE.MeshStandardMaterial).emissiveIntensity = (on ? 1.2 : 0.2) * (playing ? 1 : 0.4) * (0.6 + this.env.night * 0.6); });
    }
    if (Math.hypot(this.pos.x + 35, this.pos.z - 66) < 40) w.vizBars.forEach((b, i) => { const lv = playing ? (levels[i * 2] ?? 0) / 255 : 0.05 + 0.03 * Math.sin(t * 2 + i); b.scale.y += ((0.2 + lv * 3.2) - b.scale.y) * 0.3; b.position.y = 1.5 + b.scale.y * 0.5; });
  }
  celebMusic = false;

  updateRides(dt: number) {
    void dt; const sNow = this.opts.clock.now();
    for (const def of Object.values(this.world.rides)) {
      const r = this.shared?.rides[def.id];
      if (r) { const tr = Math.max(0, (sNow - r.startAt) / 1000); if (tr * 1000 <= def.dur + 500) def.update(Math.min(tr, def.dur / 1000), true, this.t); else def.update(0, false, this.t); }
      else def.update(0, false, this.t);
    }
  }

  updateMusic(sNow: number, R: number) {
    if (this.menuMode) return;
    const m = this.shared?.music; let key = "off"; let track = 0; let pos = 0;
    this.celebMusic = R <= 600000 && R > -900000;
    if (this.celebMusic) { key = "cel"; track = 5; pos = Math.max(0, (this.opts.clock.virtual() - (this.opts.clock.virtual() + R - 600000)) / 1000); }
    else if (m && m.playing) { key = `m${m.track}|${m.startedAt}`; track = m.track; pos = Math.max(0, (sNow - m.startedAt) / 1000); }
    if (!audio.ctx) return;
    if (key !== this.musicKey) { this.musicKey = key; if (key === "off") audio.stop(); else audio.play(TRACKS[track], pos); }
  }

  // ---------- celebration ----------
  montageSlides: { id: number; caption: string; date: string }[] = [];
  SLIDE = 7;
  updateCelebration(dt: number, R: number, sNow: number) {
    void sNow; const clock = this.opts.clock; const after = -R / 1000; const t = this.t;
    const realOver = clock.realRemaining() < -3600000 && !clock.preview; // long after the real event => no live event
    let target = 0;
    if (!realOver || clock.preview) target = R > 600000 ? 0 : R > 300000 ? 0.4 : R > 60000 ? 0.65 : R > 0 ? 0.85 : after < 900 ? 1 : after < 1800 ? 0.5 : 0;
    this.festiveSm += (target - this.festiveSm) * Math.min(1, dt * 0.8);
    this.confLevel = R <= 0 && after < 600 ? (after < 420 ? 1 : 1 - (after - 420) / 180) : R < 10000 && R > 0 ? 0.1 : 0;
    this.petalLevel = R <= 0 && after < 900 ? (after < 480 ? 0.8 : 0.8 * (1 - (after - 480) / 420)) : 0;
    // phase
    let phase = "idle";
    if (target > 0) phase = R > 300000 ? "warm" : R > 60000 ? "five" : R > 10000 ? "gather" : R > 0 ? "ten" : after < 4 ? "midnight" : "montage";
    const photos = this.opts.photos; const slides = photos ? photos.story("All", true) : [];
    const mdur = Math.max(1, slides.length) * this.SLIDE + (slides.length ? 0 : 14);
    let msg: string | null = null, sub: string | null = null, big: number | null = null;
    if (R <= 0 && target > 0) { if (after >= 4 + mdur) { phase = "final"; if (after < 4 + mdur + 9) msg = "Every little moment brought us here."; else { msg = "HAPPY NEW YEAR 2027"; sub = "Here's to another year of adventures, laughter and unforgettable memories."; } } else if (after >= 4) phase = "montage"; }
    if (R > 0 && R <= 10000 && target > 0) big = Math.ceil(R / 1000);
    if (phase === "gather") { msg = "Gather at the Celebration Square"; }
    // one-shot triggers
    if (this.prevR > 0 && R <= 0 && target > 0) { audio.sfx("midnight"); this.celebForce = t + 11; this.celebLock = t + 9; this.freeCam = false; this.fw.flash = 1.4; }
    if (big !== null && big !== this.lastBig) audio.sfx("countdown");
    this.lastBig = big ?? -1; this.prevR = R;
    // fireworks schedule (deterministic per time-slot so both players see the same sky)
    const vnow = clock.virtual();
    if (target > 0 && R < 300000 && R > -1000 * 900) {
      let period = 0;
      if (R > 60000) period = 7000; else if (R > 0) period = 2600; else if (after < 420) period = 520; else period = 1900;
      const slot = Math.floor(vnow / period);
      if (this.lastSlot < 0) this.lastSlot = slot;
      while (this.lastSlot < slot && slot - this.lastSlot < 6) { this.lastSlot++; this.fireSlot(this.lastSlot, R); }
      if (slot - this.lastSlot >= 6) this.lastSlot = slot;
      if (R <= 0 && after < 150) { for (let i = 0; i < 3; i++) { const x = -14 + Math.random() * 28; const c = new THREE.Color(["#ffd98a", "#ffe9b0"][i % 2]); this.fw.emit(x, 1.2, -121, (Math.random() - 0.5) * 2, 9 + Math.random() * 5, (Math.random() - 0.5) * 2 + 2, c, 1.6, 6); } }
    } else this.lastSlot = -1;
    // aura & floating frames & camera
    const mid = this.midpoint();
    this.aura.visible = R <= 0 && after < 600 && target > 0;
    if (this.aura.visible) { const p = (this.aura.geometry.attributes.position as THREE.BufferAttribute); for (let i = 0; i < 90; i++) { const a = t * (0.3 + (i % 5) * 0.07) + i * 1.7, r = 1.2 + (i % 7) * 0.9; p.setXYZ(i, mid.x + Math.cos(a) * r, mid.y + 0.3 + ((i * 0.37 + t * 0.3) % 4), mid.z + Math.sin(a) * r); } p.needsUpdate = true; }
    if (R <= 0 && target > 0 && after < 4 + mdur + 30 && !this.freeCam) { const phi = 1.1 * Math.sin(t * 0.1); const c = mid.clone().add(new THREE.Vector3(0, 1.4, 0)); this.celebCam = { pos: new THREE.Vector3(c.x + Math.sin(phi) * 12, 3.6 + Math.sin(t * 0.3) * 1.2, c.z + Math.cos(phi) * 12), look: c.clone().add(new THREE.Vector3(0, 1.5, -6)) }; }
    else if (R > 0 && R <= 60000 && R > 54000 && target > 0 && !this.pre60) { this.pre60 = true; if (this.world.zoneAt(this.pos.x, this.pos.z) !== "square") { this.cine = { pos: new THREE.Vector3(0, 12, -62), look: new THREE.Vector3(0, 8, -120), until: t + 5 }; } this.toast("✨ One minute to midnight! Gather at the Celebration Square."); }
    else this.celebCam = null;
    if (R > 70000) this.pre60 = false;
    if (R > 0 && R <= 600000 && R > 594000 && !this.pre600) { this.pre600 = true; this.toast("🎉 10 minutes to midnight — the city is getting festive!"); } if (R > 650000) this.pre600 = false;
    if (R > 0 && R <= 300000 && R > 294000 && !this.pre300) { this.pre300 = true; this.toast("🎆 5 minutes to go — distant fireworks begin!"); } if (R > 350000) this.pre300 = false;
    this.updateFloating(dt, mid, after, slides, target > 0 && R <= 0);
    // push to React when changed
    const key = `${phase}|${big}|${msg}|${this.freeCam}|${slides.length}`;
    if (key !== this.lastPhase) { this.lastPhase = key; this.celebState = { phase, big, msg, sub, free: this.freeCam, frameCount: slides.length }; this.opts.cb.celeb(this.celebState); } else this.celebState.phase = phase;
    this.montage = { start: 4, dur: mdur, slides };
  }
  pre60 = false; pre600 = false; pre300 = false; montage = { start: 4, dur: 0, slides: [] as ReturnType<PhotoLib["story"]> };
  midpoint() { const a = this.pos; if (this.partner?.visible && this.partner.ch.root.position.distanceTo(a) < 40) return a.clone().add(this.partner.ch.root.position).multiplyScalar(0.5); return a.clone(); }
  fireSlot(slot: number, R: number) {
    const r = rng(slot * 7919 + 13); const cols = ["#ffd98a", "#ff6fb0", "#b48cff", "#6fb4ff", "#e8eef8", "#ff9a6a", "#7affd0"]; const kinds = ["sphere", "flower", "ring", "willow", "heart", "sphere", "flower"];
    if (R > 0) { const ang = r() * Math.PI * 2, d = 140 + r() * 80; this.fw.launch(GATHER.x + Math.cos(ang) * d, GATHER.z + Math.sin(ang) * d - 40, 80 + r() * 50, cols[Math.floor(r() * 7)], kinds[Math.floor(r() * 7)], 1.7); return; }
    const n = R > -420000 ? 2 : 1;
    for (let i = 0; i < n; i++) { const x = -48 + r() * 96, z = -78 - r() * 60; this.fw.launch(x, z, 40 + r() * 38, cols[Math.floor(r() * 7)], kinds[Math.floor(r() * 7)], 0.9 + r() * 0.6); }
  }
  updateFloating(dt: number, mid: THREE.Vector3, after: number, slides: { id: number }[], active: boolean) {
    const photos = this.opts.photos; const want = active && photos && slides.length ? Math.min(14, Math.max(6, slides.length)) : 0;
    while (this.floating.length < want) {
      const g = new THREE.Group(); const border = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: "#ffd98a", toneMapped: false })); g.add(border);
      const mat = new THREE.MeshBasicMaterial({ color: "#222", toneMapped: false, side: THREE.DoubleSide }); const pic = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); pic.position.z = 0.01; g.add(pic);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: "#ffd98a", toneMapped: false, side: THREE.BackSide })); back.position.z = -0.01; g.add(back); g.add(glowSprite("#ffd98a", 7));
      this.world.scene.add(g); const i = this.floating.length; const sizeBig = i % 5 === 0;
      this.floating.push({ g, pic, mat, border, a: (i / want) * Math.PI * 2 + Math.random(), r: sizeBig ? 15 + Math.random() * 5 : 5 + Math.random() * 7, h: sizeBig ? 6 + Math.random() * 5 : 1.4 + Math.random() * 7, sp: (0.05 + Math.random() * 0.06) * (i % 2 ? 1 : -1), photoIdx: i, born: 8 + i * 1.6, hh: sizeBig ? 5 : 2.2 });
    }
    for (let i = 0; i < this.floating.length; i++) {
      const f = this.floating[i]; const vis = i < want; const age = after - f.born; const s = vis ? smooth(0, 2.2, age) : 0; f.g.visible = s > 0.01; if (!f.g.visible) continue;
      f.a += f.sp * dt; const x = mid.x + Math.cos(f.a) * f.r, z = mid.z + Math.sin(f.a) * f.r; f.g.position.set(x, f.h + Math.sin(this.t * 0.6 + i) * 0.4, z); f.g.lookAt(mid.x, f.g.position.y, mid.z); f.g.rotateY(Math.PI + Math.sin(this.t * 0.3 + i) * 0.25);
      const idx = (f.photoIdx + Math.floor(Math.max(0, after) / 9)) % Math.max(1, slides.length); const ph = photos!.get(slides[idx]?.id ?? -1);
      if (ph) { if (f.mat.map !== ph.tex) { f.mat.map = ph.tex; f.mat.color.set("#ffffff"); f.mat.needsUpdate = true; } const maxH = f.hh, maxW = f.hh * 1.5; let w = maxW, h = maxW / ph.aspect; if (h > maxH) { h = maxH; w = maxH * ph.aspect; } f.pic.scale.set(w * s, h * s, 1); f.border.scale.set((w + 0.25) * s, (h + 0.25) * s, 1); }
      else f.g.visible = false;
    }
  }

  // ---------- screens ----------
  updateScreens(dt: number, sNow: number, R: number) {
    this.screenT += dt; const w = this.world; const R2 = R; const after = -R2 / 1000;
    const near = (x: number, z: number, d: number) => Math.hypot(this.camera.position.x - x, this.camera.position.z - z) < d;
    const inMontage = R2 <= 0 && this.festiveSm > 0.3 && after >= 4;
    const period = inMontage ? 0.05 : 0.5;
    if (this.screenT < period) return; this.screenT = 0;
    // countdown towers
    if (near(0, -100, 150)) {
      for (const sc of w.screens.count) this.drawCount(sc, R2);
      for (const sc of w.screens.year) this.drawYear(sc, R2);
      const main = (w.screens.main as unknown as { screen: Screen }).screen; this.drawMain(main, R2, after);
    }
    if (near(38, 62, 50)) { const c = (w.screens.cinema as unknown as { screen: Screen }).screen; this.drawCinema(c, sNow); }
  }
  private drawCount(sc: Screen, R: number) {
    const c = sc.ctx, W = sc.cv.width, H = sc.cv.height; const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#1a0b2a"); g.addColorStop(1, "#3a1038"); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.textAlign = "center"; c.textBaseline = "middle"; const wide = W / H > 1.5;
    if (R > 0) {
      const p = split(R); const items: [string, number][] = [["DAYS", p.d], ["HRS", p.h], ["MIN", p.m], ["SEC", p.s]];
      c.fillStyle = "#ffd98a"; c.font = `600 ${H * (wide ? 0.13 : 0.06)}px Georgia`; c.fillText("COUNTDOWN TO 2027", W / 2, H * (wide ? 0.14 : 0.07));
      items.forEach(([l, v], i) => { const x = wide ? W * (0.14 + i * 0.24) : W / 2, y = wide ? H * 0.52 : H * (0.2 + i * 0.2); c.fillStyle = "#fff5e0"; c.font = `700 ${H * (wide ? 0.4 : 0.14)}px Georgia`; c.shadowColor = "#ffb347"; c.shadowBlur = 25; c.fillText(pad2(v), x, y); c.shadowBlur = 0; c.fillStyle = "#e9a8bd"; c.font = `500 ${H * (wide ? 0.08 : 0.04)}px sans-serif`; c.fillText(l, x, y + H * (wide ? 0.27 : 0.09)); });
      if (wide) { c.fillStyle = "#c8b6ee"; c.font = `${H * 0.075}px sans-serif`; c.fillText("1 JANUARY 2027 · 12:00 AM IST", W / 2, H * 0.92); }
    } else { c.fillStyle = "#ffd98a"; c.shadowColor = "#ffb347"; c.shadowBlur = 40; c.font = `700 ${H * (wide ? 0.55 : 0.2)}px Georgia`; c.fillText("2027", W / 2, H / 2); c.shadowBlur = 0; c.fillStyle = "#fff"; c.font = `${H * (wide ? 0.1 : 0.04)}px Georgia`; c.fillText("HAPPY NEW YEAR", W / 2, H * (wide ? 0.88 : 0.75)); }
    sc.update();
  }
  private drawYear(sc: Screen, R: number) {
    const c = sc.ctx, W = sc.cv.width, H = sc.cv.height; c.fillStyle = "#12091f"; c.fillRect(0, 0, W, H); c.textAlign = "center"; c.textBaseline = "middle";
    c.shadowColor = "#ff8fc0"; c.shadowBlur = 30; c.fillStyle = R > 0 ? "#ffcfe0" : "#ffd98a"; c.font = `700 ${H * 0.7}px Georgia`; c.fillText(R > 0 ? "2026" : "2027", W / 2, H / 2); c.shadowBlur = 0; sc.update();
  }
  private fitDraw(c: CanvasRenderingContext2D, img: CanvasImageSource, iw: number, ih: number, x: number, y: number, w: number, h: number, zoom = 1, px = 0, py = 0) {
    const s = Math.min(w / iw, h / ih) * zoom; const dw = iw * s, dh = ih * s; c.drawImage(img, x + (w - dw) / 2 + px, y + (h - dh) / 2 + py, dw, dh);
  }
  private drawSlide(sc: Screen, p: { id: number; caption: string; takenOn: string } | undefined, k: number, alpha: number) {
    const photos = this.opts.photos; const c = sc.ctx, W = sc.cv.width, H = sc.cv.height; if (!p || !photos) return;
    const ph = photos.get(p.id); if (!ph) return; const img = ph.tex.image as HTMLImageElement;
    c.globalAlpha = alpha; const s = Math.max(W / img.width, H / img.height); c.globalAlpha = alpha * 0.35; c.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s); c.fillStyle = "rgba(10,5,20,0.45)"; c.fillRect(0, 0, W, H);
    c.globalAlpha = alpha; const zoom = 1 + k * 0.05; this.fitDraw(c, img, img.width, img.height, W * 0.06, H * 0.05, W * 0.88, H * 0.74, zoom, -k * 12, 0);
    c.strokeStyle = "rgba(255,217,138,0.9)"; c.lineWidth = 3; c.globalAlpha = alpha * 0.7; c.strokeRect(W * 0.03, H * 0.03, W * 0.94, H * 0.94);
    c.globalAlpha = alpha; c.textAlign = "center"; c.fillStyle = "#fff5e0"; c.shadowColor = "#000"; c.shadowBlur = 12; c.font = `italic ${H * 0.055}px Georgia`; if (p.caption) c.fillText(p.caption, W / 2, H * 0.86); c.fillStyle = "#ffd98a"; c.font = `${H * 0.04}px Georgia`; c.fillText(fmtDate(p.takenOn), W / 2, H * 0.93); c.shadowBlur = 0; c.globalAlpha = 1;
  }
  private drawMain(sc: Screen, R: number, after: number) {
    const c = sc.ctx, W = sc.cv.width, H = sc.cv.height; const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#150a28"); g.addColorStop(1, "#3a1030"); c.fillStyle = g; c.fillRect(0, 0, W, H); c.textAlign = "center"; c.textBaseline = "middle";
    const live = this.festiveSm > 0.3 || this.opts.clock.preview;
    if (R > 0) {
      const p = split(R); c.fillStyle = "#ffd98a"; c.font = `600 ${H * 0.07}px Georgia`; c.fillText("THE CITY OF US · NEW YEAR 2027", W / 2, H * 0.12);
      if (R <= 10000) { c.fillStyle = "#fff"; c.shadowColor = "#ff9ac0"; c.shadowBlur = 60; c.font = `800 ${H * 0.75}px Georgia`; c.fillText(String(Math.ceil(R / 1000)), W / 2, H * 0.55); c.shadowBlur = 0; }
      else { const items: [string, number][] = [["DAYS", p.d], ["HOURS", p.h], ["MINUTES", p.m], ["SECONDS", p.s]]; items.forEach(([l, v], i) => { c.fillStyle = "#fff5e0"; c.shadowColor = "#ffb347"; c.shadowBlur = 30; c.font = `700 ${H * 0.34}px Georgia`; c.fillText(pad2(v), W * (0.14 + i * 0.24), H * 0.5); c.shadowBlur = 0; c.fillStyle = "#e9a8bd"; c.font = `${H * 0.05}px sans-serif`; c.fillText(l, W * (0.14 + i * 0.24), H * 0.74); }); c.fillStyle = "#c8b6ee"; c.font = `${H * 0.05}px sans-serif`; c.fillText("1 JANUARY 2027 · 12:00 AM · ASIA/KOLKATA (IST)", W / 2, H * 0.9); }
    } else if (!live) { c.fillStyle = "#ffd98a"; c.font = `700 ${H * 0.4}px Georgia`; c.fillText("2027", W / 2, H * 0.45); c.fillStyle = "#fff"; c.font = `${H * 0.07}px Georgia`; c.fillText("The celebration has happened — replay it from the menu", W / 2, H * 0.8); }
    else if (after < 4) { c.fillStyle = "#ffd98a"; c.shadowColor = "#ffb347"; c.shadowBlur = 60; c.font = `800 ${H * 0.7}px Georgia`; c.fillText("2027", W / 2, H * 0.5); c.shadowBlur = 0; }
    else if (after < 4 + this.montage.dur) {
      const sl = this.montage.slides; const tt = after - 4;
      if (!sl.length) { c.fillStyle = "#ffd98a"; c.font = `600 ${H * 0.07}px Georgia`; c.fillText("Upload photographs in “Our Memories”", W / 2, H * 0.42); c.fillStyle = "#fff"; c.font = `${H * 0.05}px Georgia`; c.fillText("and they will play here, like a movie.", W / 2, H * 0.55); }
      else { const i = Math.min(sl.length - 1, Math.floor(tt / this.SLIDE)); const k = (tt % this.SLIDE) / this.SLIDE; const a = Math.min(1, (tt % this.SLIDE) / 1.2) * Math.min(1, (this.SLIDE - (tt % this.SLIDE)) / 1.0 + 0.0); if (k < 0.17 && i > 0) this.drawSlide(sc, sl[i - 1], 1, 1 - k / 0.17); this.drawSlide(sc, sl[i], k, Math.min(1, a + (k > 0.17 ? 1 : 0))); }
    } else { const ft = after - 4 - this.montage.dur; c.fillStyle = "#fff5e0"; c.shadowColor = "#ffb347"; c.shadowBlur = 30; if (ft < 9) { c.font = `italic ${H * 0.085}px Georgia`; c.fillText("Every little moment brought us here.", W / 2, H * 0.5); } else { c.fillStyle = "#ffd98a"; c.font = `800 ${H * 0.13}px Georgia`; c.fillText("HAPPY NEW YEAR 2027", W / 2, H * 0.4); c.shadowBlur = 0; c.fillStyle = "#fff"; c.font = `italic ${H * 0.045}px Georgia`; c.fillText("Here's to another year of adventures,", W / 2, H * 0.62); c.fillText("laughter and unforgettable memories.", W / 2, H * 0.7); } c.shadowBlur = 0; }
    sc.update();
  }
  private drawCinema(sc: Screen, sNow: number) {
    const c = sc.ctx, W = sc.cv.width, H = sc.cv.height; c.fillStyle = "#0c0814"; c.fillRect(0, 0, W, H); c.textAlign = "center"; c.textBaseline = "middle";
    const photos = this.opts.photos; const sh = this.shared?.show; const list = photos ? photos.story(sh?.album ?? "All") : [];
    if (!sh?.open || !list.length) { c.fillStyle = "#ffd98a"; c.font = `600 ${H * 0.09}px Georgia`; c.fillText("MEMORY CINEMA", W / 2, H * 0.4); c.fillStyle = "#c8b6ee"; c.font = `${H * 0.05}px Georgia`; c.fillText(list.length ? "Open the controls to start a shared slideshow" : "Upload photographs in “Our Memories” to begin", W / 2, H * 0.55); sc.update(); return; }
    const idx = this.slideIndex(sNow, list.length); this.drawSlide(sc, list[idx], 0.3, 1); sc.update();
  }
  slideIndex(sNow: number, n: number) { const sh = this.shared!.show; if (!n) return 0; let i = sh.index; if (sh.playing) i += Math.floor((sNow - sh.changedAt) / 6000); return ((i % n) + n) % n; }

  // memory garden frames
  updateFrames(sNow: number, R: number) {
    void R; const photos = this.opts.photos; if (!photos || !photos.metas.length) return; const list = photos.story("All");
    const near = Math.hypot(this.camera.position.x + 125, this.camera.position.z + 52) < 70 || Math.hypot(this.camera.position.x - 270, this.camera.position.z + 270) < 40;
    if (!near) return; const off = Math.floor(sNow / 15000);
    this.world.frames.forEach((fr, i) => { const pic = (fr as unknown as { pic: THREE.Mesh }).pic; const ph = photos.get(list[(i + off) % list.length].id); if (!ph) return; const m = pic.material as THREE.MeshBasicMaterial; if (m.map !== ph.tex) { m.map = ph.tex; m.color.set("#fff"); m.needsUpdate = true; } const [mw, mh] = fr.userData.max as number[]; let w = mw, h = mw / ph.aspect; if (h > mh) { h = mh; w = mh * ph.aspect; } pic.scale.set(w, h, 1); const bx = (fr as unknown as { box?: THREE.Mesh }).box ?? fr.children[0]; bx.scale.set(((w + 0.3) / (mw + 0.4)) * 1, ((h + 0.3) / (mh + 0.4)) * 1, 1); });
  }

  pushHud() {
    const h = this.shared?.hide; let hide: HudInfo["hide"] = null;
    if (h && !h.found) { const now = this.opts.clock.now(); const counting = Math.max(0, Math.ceil((h.startAt + h.hideMs - now) / 1000)); hide = { counting, role: h.hider === this.slot ? "hider" : "seeker" }; }
    const rs = this.mode === "ride" ? this.rideState(this.rideId) : null;
    const p = this.partner;
    this.opts.cb.hud({ zone: ZONE_NAMES[this.world.zoneAt(this.pos.x, this.pos.z)] ?? "City", mode: this.mode, cine: !!this.celebCam && !this.freeCam, hide, rideWait: rs && rs.wait > 0 ? rs.wait : 0, me: { x: this.pos.x, z: this.pos.z, ry: this.me.ch.root.rotation.y }, partner: p && p.net && p.visible ? { x: p.ch.root.position.x, z: p.ch.root.position.z, online: true } : null, stars: this.shared?.stars.length ?? 0, ping: this.pingMark && this.pingMark.until > this.t ? { x: this.pingMark.x, z: this.pingMark.z } : null, fps: this.fps });
  }

  render() {
    if (this.composer) this.composer.render(); else this.renderer.render(this.world.scene, this.camera);
    if (this.wantShot) {
      const banner = this.wantShot.banner; this.wantShot = null;
      try {
        const src = this.canvas; const cv = document.createElement("canvas"); cv.width = src.width; cv.height = src.height; const c = cv.getContext("2d")!; c.drawImage(src, 0, 0);
        if (banner) { c.fillStyle = "rgba(20,8,30,0.55)"; c.fillRect(0, cv.height * 0.84, cv.width, cv.height * 0.16); c.textAlign = "center"; c.fillStyle = "#ffd98a"; c.font = `700 ${cv.height * 0.06}px Georgia`; c.fillText("HAPPY NEW YEAR 2027", cv.width / 2, cv.height * 0.91); c.fillStyle = "#fff"; c.font = `${cv.height * 0.032}px Georgia`; c.fillText("Rishika & Milind · The City of Us", cv.width / 2, cv.height * 0.96); }
        this.opts.cb.shot(cv.toDataURL("image/jpeg", 0.92), banner);
      } catch { this.toast("Could not capture the screenshot on this device."); }
    }
  }
}

function angDiffHour(a: number, b: number) { let d = ((b - a) % 24 + 24) % 24; if (d > 12) d -= 24; return d; }
void lerp; void Screen;
