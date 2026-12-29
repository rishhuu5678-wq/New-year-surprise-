import * as THREE from "three";
import { Appearance } from "@/shared/common";

const THIGH = 0.43, SHIN = 0.42, FOOT = 0.092;
export const STAND_Y = THIGH + SHIN + FOOT;

let fabricTex: THREE.CanvasTexture | null = null;
function fabric() {
  if (fabricTex) return fabricTex;
  const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d")!;
  x.fillStyle = "#808080"; x.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 64; i += 2) { x.fillStyle = i % 4 ? "#a0a0a0" : "#6a6a6a"; x.fillRect(i, 0, 1, 64); x.fillStyle = i % 4 ? "#909090" : "#707070"; x.fillRect(0, i, 64, 1); }
  fabricTex = new THREE.CanvasTexture(c); fabricTex.wrapS = fabricTex.wrapT = THREE.RepeatWrapping; fabricTex.repeat.set(6, 6);
  return fabricTex;
}

type P = Record<string, number>;
const S = (n: number) => Math.sin(n), C = (n: number) => Math.cos(n);
const mat = (color: string, o: Partial<THREE.MeshPhysicalMaterialParameters> = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.6, ...o });

/** Returns the target pose for an animation. t = seconds, beat = global beat number */
function poseFor(anim: string, t: number, spd: number, ph: number, beat: number): P {
  const p: P = {};
  const breathe = S(t * 1.9);
  switch (anim) {
    case "walk": case "run": {
      const run = anim === "run"; const A = run ? 0.8 : 0.42; const K = run ? 1.7 : 0.85;
      const f = (o: number) => A * S(ph + o), k = (o: number) => K * Math.max(0, C(ph + o)) + (run ? 0.35 : 0.1);
      p.lLf = f(0); p.lRf = f(Math.PI); p.lLk = k(0); p.lRk = k(Math.PI);
      p.lLa = Math.max(0, -C(ph)) * 0.35; p.lRa = Math.max(0, -C(ph + Math.PI)) * 0.35;
      const sw = run ? 0.95 : 0.5;
      p.aLf = -sw * S(ph) * 0.9; p.aRf = sw * S(ph) * 0.9; p.aLe = run ? 1.5 : 0.25 + 0.2 * Math.max(0, S(ph)); p.aRe = run ? 1.5 : 0.25 + 0.2 * Math.max(0, -S(ph));
      p.aLo = 0.08; p.aRo = 0.08; p.sy = -0.18 * S(ph) * (run ? 1.5 : 1); p.cy = 0.18 * S(ph) * (run ? 1.5 : 1); p.sx = run ? 0.18 : 0.04;
      p.hipsRY = 0.1 * S(ph); p.hipsRZ = 0.04 * S(ph); p.curlL = run ? 0.9 : 0.25; p.curlR = run ? 0.9 : 0.25; p.hx = run ? -0.12 : -0.02;
      void spd; break;
    }
    case "jump": p.lLf = 0.5; p.lRf = 0.2; p.lLk = 1.1; p.lRk = 0.8; p.aLf = -0.2; p.aRf = -0.2; p.aLo = 1.3; p.aRo = 1.3; p.aLe = 0.4; p.aRe = 0.4; p.manual = 1; p.hipsY = STAND_Y - 0.15; p.curlL = 0.3; p.curlR = 0.3; break;
    case "sit": case "ride":
      p.manual = 1; p.hipsY = 0.545; p.lLf = 1.5; p.lRf = 1.5; p.lLk = 1.45; p.lRk = 1.45; p.sx = anim === "ride" ? 0.05 : -0.03; p.hx = 0.05;
      if (anim === "ride") { p.aLf = 0.7; p.aRf = 0.7; p.aLe = 0.9; p.aRe = 0.9; p.aLo = 0.2; p.aRo = 0.2; p.curlL = 0.8; p.curlR = 0.8; }
      else { p.aLf = 0.55; p.aRf = 0.55; p.aLe = 0.7; p.aRe = 0.7; p.aLo = 0.12; p.aRo = 0.12; p.curlL = 0.4; p.curlR = 0.4; p.hy = 0.1 * S(t * 0.5); p.hipsRX = 0; }
      p.sx += 0.015 * breathe; break;
    case "wave": p.aRf = 0.2; p.aRo = 2.3 + 0.0; p.aRe = 0.7 + 0.5 * S(t * 9); p.aRw = 0.3 * S(t * 9); p.hz = 0.08; p.cz = 0.04; p.curlR = 0; p.lLf = 0; break;
    case "greet": p.sx = 0.28 + 0.05 * S(t * 2); p.hx = 0.12; p.aRf = 0.9; p.aRe = 1.4; p.aRo = 0.3; p.aLf = 0.1; p.curlR = 0.2; p.aLe = 0.3; break;
    case "highfive": p.aRf = 0.2; p.aRo = 2.5; p.aRe = 0.25; p.curlR = 0; p.cy = -0.2; p.aLe = 0.3; p.hipsRY = -0.1; break;
    case "celebrate": { const b = Math.abs(S(t * 6)); p.manual = 1; p.hipsY = STAND_Y - 0.08 + 0.12 * b; p.aLo = 2.6 + 0.3 * S(t * 12); p.aRo = 2.6 - 0.3 * S(t * 12); p.aLe = 0.4; p.aRe = 0.4; p.lLf = 0.2 * S(t * 6); p.lRf = -0.2 * S(t * 6); p.lLk = 0.5 * b + 0.2; p.lRk = 0.5 * b + 0.2; p.hx = -0.25; p.curlL = 0.9; p.curlR = 0.9; p.sx = -0.1; break; }
    case "cheer": { const b = S(t * 5); p.aRo = 2.7; p.aRe = 0.5 + 0.2 * b; p.aLf = 0.3 + 0.3 * b; p.aLe = 1.8; p.curlR = 1; p.curlL = 1; p.hx = -0.2; p.sx = -0.08; p.manual = 1; p.hipsY = STAND_Y - 0.03 + 0.04 * Math.abs(b); p.lLk = 0.1 * Math.abs(b); p.lRk = 0.1 * Math.abs(b); break; }
    case "selfie": p.aRf = 1.3; p.aRo = 0.35; p.aRe = 1.0; p.aRw = -0.3; p.curlR = 0.6; p.hz = 0.15; p.hy = -0.15; p.aLo = 0.2; p.aLf = 0.1; p.cy = 0.15; p.sy = 0.05; p.lLf = 0.05; p.lRf = -0.05; p.phone = 1; break;
    case "laugh": p.hx = -0.28 + 0.06 * S(t * 16); p.sx = -0.1 + 0.05 * S(t * 16); p.aLf = 0.7; p.aRf = 0.5; p.aLe = 1.3; p.aRe = 1.3; p.manual = 1; p.hipsY = STAND_Y - 0.04 + 0.01 * S(t * 16); p.lLk = 0.08; p.lRk = 0.08; p.curlL = 0.5; p.curlR = 0.5; break;
    case "point": p.aRf = 1.5; p.aRo = 0.15; p.aRe = 0.1; p.curlR = 1; p.point = 1; p.cy = 0.25; p.hy = 0.2; break;
    case "lookSky": p.hx = -0.7; p.nx = -0.25; p.sx = -0.1; p.aRf = 1.9; p.aRe = 1.4; p.curlR = 0; p.aRo = 0.2; p.aLo = 0.1; break;
    case "clap": p.aLf = 1.2; p.aRf = 1.2; p.aLe = 0.9 - 0.4 * S(t * 12); p.aRe = 0.9 - 0.4 * S(t * 12); p.aLo = -0.2 + 0.3 * (S(t * 12) + 1) * 0.5; p.aRo = -0.2 + 0.3 * (S(t * 12) + 1) * 0.5; p.curlL = 0; p.curlR = 0; break;
    case "dance1": case "dance2": case "dance3": case "dance4": case "dance5": {
      const b = beat * Math.PI; // half-beat unit
      const bounce = Math.abs(S(b));
      p.manual = 1; p.hipsY = STAND_Y - 0.1 + 0.05 * bounce;
      p.lLk = 0.45 * bounce + 0.2; p.lRk = 0.45 * bounce + 0.2;
      if (anim === "dance1") { p.hipsX = 0.05 * S(b); p.hipsRZ = 0.12 * S(b); p.hipsRY = 0.3 * S(b); p.lLf = 0.1 * S(b); p.lRf = -0.1 * S(b); p.aLo = 1.4 + 0.5 * S(b); p.aRo = 1.4 - 0.5 * S(b); p.aLe = 0.9; p.aRe = 0.9; p.cy = -0.3 * S(b); p.hz = 0.1 * S(b); p.curlL = 0.2; p.curlR = 0.2; }
      else if (anim === "dance2") { const s2 = S(b * 0.5 * 2); p.aRo = 2.4; p.aRf = 0.4; p.aRe = 0.15; p.aLf = 0.5; p.aLe = 1.6; p.aLo = 0.7; p.point = 1; p.curlR = 1; p.hipsRZ = 0.1 * s2; p.lLf = 0.45 * Math.max(0, s2); p.lRf = -0.2; p.cz = 0.1 * s2; p.hy = 0.3 * s2; p.hipsX = 0.04 * s2; }
      else if (anim === "dance3") { const s2 = S(b * 2); p.aLf = 1.2; p.aRf = 1.2; p.aLe = 1.0 - 0.5 * s2; p.aRe = 1.0 - 0.5 * s2; p.aLo = 0.15; p.aRo = 0.15; p.lLf = 0.5 * s2; p.lRf = -0.5 * s2; p.lLk = 0.6 * Math.max(0, s2) + 0.2; p.lRk = 0.6 * Math.max(0, -s2) + 0.2; p.sx = 0.1; p.curlL = 0; p.curlR = 0; p.hz = 0.1 * s2; }
      else if (anim === "dance4") { p.aLo = 2.2; p.aRo = 2.2; p.aLe = 0.3; p.aRe = 0.3; p.hipsRZ = 0.12 * S(b); p.lLf = 0.3 * S(b); p.lRf = -0.3 * S(b); p.cy = 0.3 * S(b * 0.5); p.hx = -0.15; p.spin = 1; p.curlL = 0; p.curlR = 0; }
      else { const w = S(b * 0.5); p.hipsRY = 0.5 * w; p.hipsX = 0.08 * w; p.aLf = 1.0 + 0.4 * w; p.aRf = 1.0 - 0.4 * w; p.aLe = 1.3; p.aRe = 1.3; p.aLo = 0.5; p.aRo = 0.5; p.lLf = 0.2 * w; p.lRf = -0.2 * w; p.hz = 0.15 * w; p.curlL = 0.6; p.curlR = 0.6; p.hipsY = STAND_Y - 0.14 + 0.05 * bounce; p.lLk = 0.7; p.lRk = 0.7; }
      break;
    }
    default: { // idle
      p.sx = 0.012 * breathe; p.cx = 0.02 * breathe; p.aLo = 0.1 + 0.015 * breathe; p.aRo = 0.1 + 0.015 * breathe; p.aLe = 0.2; p.aRe = 0.2; p.aLf = 0.03 * S(t * 0.8); p.aRf = -0.03 * S(t * 0.8);
      p.curlL = 0.25; p.curlR = 0.25; p.hipsRZ = 0.02 * S(t * 0.6); p.hipsX = 0.012 * S(t * 0.6); p.lLf = 0.02; p.lRf = -0.03; p.lLk = 0.03; p.lRk = 0.05; p.sy = 0.02 * S(t * 0.4); break;
    }
  }
  return p;
}

const KEYS = ["sx", "sy", "sz", "cx", "cy", "cz", "nx", "hx", "hy", "hz", "aLf", "aLo", "aLe", "aLw", "aRf", "aRo", "aRe", "aRw", "lLf", "lLk", "lLa", "lRf", "lRk", "lRa", "curlL", "curlR", "hipsRX", "hipsRY", "hipsRZ", "hipsX", "manual", "hipsY", "point", "phone", "spin"];

export class Character {
  root = new THREE.Group();
  private body = new THREE.Group();
  private J: Record<string, THREE.Object3D> = {};
  private cur: P = {};
  private fingers: { l: THREE.Object3D[][]; r: THREE.Object3D[][] } = { l: [], r: [] };
  private thumbs: THREE.Object3D[] = [];
  private eyes: THREE.Object3D[] = [];
  private lids: THREE.Object3D[] = [];
  private brows: THREE.Object3D[] = [];
  private mouth!: THREE.Object3D; private mouthIn!: THREE.Object3D; private cheeks: THREE.Mesh[] = [];
  private phoneObj!: THREE.Object3D;
  private phase = 0; private blinkT = 2; private blinkV = 0; private lookT = 0; private lookX = 0; private lookY = 0;
  private ex = { smile: 0.15, open: 0, brow: 0, wide: 0, squint: 0 };
  private mats: THREE.Material[] = [];
  private spinA = 0; private prevAnim = "";
  height = 1;

  constructor(public app: Appearance, public female: boolean, public detail = true) {
    this.root.add(this.body); this.build();
  }
  setAppearance(app: Appearance) { this.app = app; this.build(); }

  private add<T extends THREE.Material>(m: T): T { this.mats.push(m); return m; }
  private mesh(g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, pos: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1], shadow = true) {
    const me = new THREE.Mesh(g, m); me.position.set(...pos); me.scale.set(...scale); me.castShadow = shadow && this.detail; parent.add(me); return me;
  }
  private joint(name: string, parent: THREE.Object3D, pos: [number, number, number]) { const j = new THREE.Group(); j.position.set(...pos); parent.add(j); this.J[name] = j; return j; }

  private build() {
    this.body.clear(); this.mats.forEach((m) => m.dispose()); this.mats = []; this.J = {}; this.eyes = []; this.lids = []; this.brows = []; this.cheeks = [];
    this.fingers = { l: [], r: [] }; this.thumbs = [];
    const a = this.app, f = this.female;
    const skin = this.add(mat(a.skin, { roughness: 0.52, sheen: 0.7, sheenColor: new THREE.Color("#ff9a8a"), sheenRoughness: 0.4, emissive: new THREE.Color(a.skin).multiplyScalar(0.07), clearcoat: 0.08, clearcoatRoughness: 0.6 }));
    const lipM = this.add(mat(a.lipColor, { roughness: 0.35, clearcoat: 0.5 }));
    const cloth = (c: string, k = 1) => this.add(mat(c, { roughness: 0.82, sheen: 0.5 * k, sheenColor: new THREE.Color(c).lerp(new THREE.Color("#ffffff"), 0.4), bumpMap: fabric(), bumpScale: 0.6 }));
    const topM = cloth(a.topColor), botM = cloth(a.bottomColor);
    const shoeM = this.add(mat(a.shoeColor, { roughness: 0.5, clearcoat: 0.2 }));
    const soleM = this.add(mat("#f2ede4", { roughness: 0.8 }));
    const hairM = this.add(mat(a.hairColor, { roughness: 0.38, metalness: 0.05, sheen: 1, sheenColor: new THREE.Color(a.hairColor).lerp(new THREE.Color("#ffd9b0"), 0.35), sheenRoughness: 0.35, clearcoat: 0.25, clearcoatRoughness: 0.4 }));
    const sw = f ? 0.158 : 0.2, hw = f ? 0.105 : 0.095, sc = a.height;
    this.height = sc; this.body.scale.setScalar(sc);
    const hips = this.joint("hips", this.body, [0, STAND_Y, 0]);
    // pelvis
    this.mesh(new THREE.SphereGeometry(1, 20, 14), skin, hips, [0, -0.02, 0], [hw * 1.45, 0.11, 0.1]);
    const spine = this.joint("spine", hips, [0, 0.07, 0]); const chest = this.joint("chest", spine, [0, 0.17, 0]);
    // torso (waist + ribcage + shoulders)
    const torsoGeo = new THREE.CapsuleGeometry(1, 0.1, 6, 20);
    this.mesh(torsoGeo, skin, spine, [0, 0.08, 0], [hw * 1.2, 0.2, 0.082]);
    this.mesh(torsoGeo, skin, chest, [0, 0.1, 0], [sw * 0.95, 0.19, f ? 0.092 : 0.105]);
    if (f) { this.mesh(new THREE.SphereGeometry(1, 16, 12), skin, chest, [-0.045, 0.06, 0.075], [0.052, 0.05, 0.05]); this.mesh(new THREE.SphereGeometry(1, 16, 12), skin, chest, [0.045, 0.06, 0.075], [0.052, 0.05, 0.05]); }
    // clothing shell
    const ts = a.topStyle; const shell = ts === 2 ? 1.1 : ts === 3 ? 1.09 : 1.05;
    const longSleeve = [2, 3, 4, 6].includes(ts); const sleeveLen = longSleeve ? 1 : ts === 5 ? 0.0 : 0.42;
    this.mesh(torsoGeo, topM, spine, [0, 0.08, 0], [hw * 1.2 * shell, 0.2 * 1.02, 0.082 * shell]);
    this.mesh(torsoGeo, topM, chest, [0, 0.1, 0], [sw * 0.95 * shell, 0.19 * 1.02, (f ? 0.092 : 0.105) * shell]);
    if (ts === 4 || ts === 5) {
      const len = ts === 4 ? 0.62 : 0.4;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(hw * 1.4, hw * (ts === 5 ? 2.9 : 2.0), len, 28, 1, true), topM); topM.side = THREE.DoubleSide;
      m.position.set(0, -len / 2 + 0.03, 0); m.castShadow = this.detail; m.scale.z = 0.8; hips.add(m);
    }
    if (ts === 2) { this.mesh(new THREE.TorusGeometry(0.08, 0.035, 10, 24), topM, chest, [0, 0.27, -0.04], [1.2, 1, 1]).rotation.x = Math.PI / 2.6; this.mesh(new THREE.BoxGeometry(0.2, 0.08, 0.03), topM, spine, [0, 0.0, 0.1]); }
    if (ts === 3 || ts === 6) { this.mesh(new THREE.TorusGeometry(0.065, 0.016, 8, 20, Math.PI * 1.5), topM, chest, [0, 0.29, 0.0], [1, 1, 1]).rotation.x = Math.PI / 2.1; for (let i = 0; i < 4; i++) this.mesh(new THREE.SphereGeometry(0.008, 8, 6), this.add(mat("#f4ecdc")), chest, [0, 0.22 - i * 0.1, 0.1]); }
    if (ts === 4) this.mesh(new THREE.TorusGeometry(0.07, 0.012, 8, 20), this.add(mat("#d9b36a", { metalness: 0.8, roughness: 0.3 })), chest, [0, 0.28, 0.01]).rotation.x = Math.PI / 2.1;
    // neck
    const neck = this.joint("neck", chest, [0, 0.28, 0]);
    this.mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.1, 14), skin, neck, [0, 0.03, 0]);
    const head = this.joint("head", neck, [0, 0.085, 0.005]);
    this.buildHead(head, skin, lipM, hairM);
    // arms
    for (const side of [1, -1]) {
      const sn = side === 1 ? "L" : "R";
      const sh = this.joint("sh" + sn, chest, [side * (sw + 0.035), 0.25, 0]);
      this.mesh(new THREE.SphereGeometry(0.052, 14, 10), ts === 5 && false ? skin : (sleeveLen > 0 ? topM : skin), sh);
      this.mesh(new THREE.CapsuleGeometry(0.043, 0.2, 6, 12), skin, sh, [0, -0.15, 0]);
      if (sleeveLen > 0) this.mesh(new THREE.CapsuleGeometry(0.052, longSleeve ? 0.2 : 0.07, 6, 14), topM, sh, [0, longSleeve ? -0.14 : -0.06, 0]);
      const el = this.joint("el" + sn, sh, [0, -0.29, 0]);
      this.mesh(new THREE.SphereGeometry(0.039, 12, 10), skin, el);
      this.mesh(new THREE.CapsuleGeometry(0.037, 0.2, 6, 12), skin, el, [0, -0.13, 0]);
      if (longSleeve) this.mesh(new THREE.CapsuleGeometry(0.047, ts === 4 ? 0.1 : 0.17, 6, 14), topM, el, [0, ts === 4 ? -0.07 : -0.11, 0]);
      const wr = this.joint("wr" + sn, el, [0, -0.275, 0]);
      this.buildHand(wr, skin, side);
      if (sn === "L" && a.accessories.includes(6)) { this.mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.025, 16), this.add(mat("#c9a35b", { metalness: 0.9, roughness: 0.25 })), el, [0, -0.25, 0]); this.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 16), this.add(mat("#20222e", { metalness: 0.5, roughness: 0.2 })), el, [0, -0.25, 0.034]).rotation.x = Math.PI / 2; }
    }
    // legs
    const bs = a.bottomStyle; const skirt = bs === 1 || bs === 4;
    if (skirt) {
      const len = bs === 1 ? 0.38 : 0.78; const m = new THREE.Mesh(new THREE.CylinderGeometry(hw * 1.5, hw * (bs === 1 ? 2.6 : 2.4), len, 28, 1, true), botM); botM.side = THREE.DoubleSide;
      m.position.set(0, -len / 2 - 0.02, 0); m.scale.z = 0.85; m.castShadow = this.detail; hips.add(m);
    }
    this.mesh(new THREE.SphereGeometry(1, 16, 12), bs === 3 || skirt ? skin : botM, hips, [0, -0.04, 0], [hw * 1.5, 0.1, 0.105]);
    if (!skirt) this.mesh(new THREE.CylinderGeometry(hw * 1.28, hw * 1.28, 0.1, 22), botM, hips, [0, 0.0, 0], [1, 1, 0.78]);
    for (const side of [1, -1]) {
      const sn = side === 1 ? "L" : "R";
      const hp = this.joint("hp" + sn, hips, [side * hw * 0.8, -0.05, 0]);
      this.mesh(new THREE.CapsuleGeometry(0.068, THIGH - 0.1, 6, 14), skin, hp, [0, -THIGH / 2 + 0.02, 0], [1, 1, 1.05]);
      const longPants = bs === 0 || bs === 2 || bs === 3;
      const pw = bs === 2 ? 0.082 : 0.074;
      if (longPants) this.mesh(new THREE.CapsuleGeometry(pw, bs === 3 ? 0.19 : THIGH - 0.1, 6, 14), botM, hp, [0, bs === 3 ? -0.12 : -THIGH / 2 + 0.02, 0], [1, 1, 1.05]);
      const kn = this.joint("kn" + sn, hp, [0, -THIGH, 0]);
      this.mesh(new THREE.SphereGeometry(0.06, 12, 10), bs === 3 || skirt ? skin : botM, kn);
      this.mesh(new THREE.CapsuleGeometry(0.055, SHIN - 0.12, 6, 14), skin, kn, [0, -SHIN / 2 + 0.01, -0.005]);
      if (bs === 0 || bs === 2) this.mesh(new THREE.CapsuleGeometry(bs === 2 ? 0.07 : 0.062, SHIN - 0.1, 6, 14), botM, kn, [0, -SHIN / 2 + 0.01, -0.005]);
      const an = this.joint("an" + sn, kn, [0, -SHIN, 0]);
      this.buildShoe(an, shoeM, soleM, skin, a.shoeStyle);
    }
    // accessories
    this.buildAcc(head, neck, chest, hairM);
    // phone for selfie
    this.phoneObj = new THREE.Group(); const ph = this.mesh(new THREE.BoxGeometry(0.07, 0.14, 0.01), this.add(mat("#15161f", { roughness: 0.2, metalness: 0.5 })), this.phoneObj, [0, 0.04, 0.045]);
    ph.castShadow = false; this.phoneObj.visible = false; this.J.wrR.add(this.phoneObj);
    this.body.traverse((o) => { if ((o as THREE.Mesh).isMesh) { (o as THREE.Mesh).receiveShadow = this.detail; } });
  }

  private buildHand(wr: THREE.Object3D, skin: THREE.Material, side: number) {
    const pg = new THREE.Group(); pg.rotation.y = side * Math.PI / 2; wr.add(pg);
    this.mesh(new THREE.BoxGeometry(0.082, 0.085, 0.032), skin, pg, [0, -0.045, 0]).geometry.translate(0, 0, 0);
    this.mesh(new THREE.SphereGeometry(0.04, 10, 8), skin, wr, [0, -0.01, 0], [1, 0.8, 0.85]);
    const arr: THREE.Object3D[][] = [];
    if (!this.detail) { (side === 1 ? this.fingers.l : this.fingers.r).push([]); return; }
    const lens = [0.07, 0.078, 0.072, 0.056];
    for (let i = 0; i < 4; i++) {
      const x = -0.03 + i * 0.02;
      const k1 = new THREE.Group(); k1.position.set(x, -0.09, 0); pg.add(k1);
      this.mesh(new THREE.CapsuleGeometry(0.0088, lens[i] * 0.5, 4, 8), skin, k1, [0, -lens[i] * 0.3, 0], [1, 1, 1], false);
      const k2 = new THREE.Group(); k2.position.set(0, -lens[i] * 0.6, 0); k1.add(k2);
      this.mesh(new THREE.CapsuleGeometry(0.0082, lens[i] * 0.45, 4, 8), skin, k2, [0, -lens[i] * 0.25, 0], [1, 1, 1], false);
      arr.push([k1, k2]);
    }
    const t1 = new THREE.Group(); t1.position.set(side === 1 ? 0.04 : -0.04, -0.05, 0.0); t1.rotation.z = side * -0.5; pg.add(t1);
    this.mesh(new THREE.CapsuleGeometry(0.0105, 0.03, 4, 8), skin, t1, [0, -0.02, 0], [1, 1, 1], false);
    const t2 = new THREE.Group(); t2.position.set(0, -0.045, 0); t1.add(t2); this.mesh(new THREE.CapsuleGeometry(0.0095, 0.025, 4, 8), skin, t2, [0, -0.015, 0], [1, 1, 1], false);
    arr.push([t1, t2]);
    (side === 1 ? this.fingers.l : this.fingers.r).push(...arr);
  }

  private buildShoe(an: THREE.Object3D, shoeM: THREE.Material, soleM: THREE.Material, skin: THREE.Material, style: number) {
    const g = new THREE.Group(); an.add(g);
    const heel = style === 3;
    this.mesh(new THREE.SphereGeometry(1, 16, 12), shoeM, g, [0, -0.045, 0.035], [0.048, 0.04, 0.115]);
    if (style !== 2 && style !== 3) this.mesh(new THREE.BoxGeometry(0.092, 0.018, 0.23), soleM, g, [0, -0.074, 0.03]);
    if (style === 1) this.mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.16, 14), shoeM, g, [0, 0.02, -0.003]);
    if (style === 3) { this.mesh(new THREE.ConeGeometry(0.012, 0.07, 8), shoeM, g, [0, -0.045, -0.045]); this.mesh(new THREE.SphereGeometry(0.035, 10, 8), skin, g, [0, -0.012, 0.02], [1, 0.4, 1.4]); }
    if (style === 0) { this.mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 12, Math.PI), soleM, g, [0, -0.015, 0.06]).rotation.set(Math.PI / 2, 0, 0); }
    if (style === 4) this.mesh(new THREE.BoxGeometry(0.095, 0.014, 0.05), this.add(mat("#d9b36a", { metalness: 0.8, roughness: 0.3 })), g, [0, -0.03, 0.06]);
  }

  private buildHead(head: THREE.Object3D, skin: THREE.Material, lipM: THREE.Material, hairM: THREE.Material) {
    const a = this.app, fw = a.faceWidth, R = 0.105, f = this.female;
    const hd = new THREE.Group(); hd.position.y = 0.105; head.add(hd);
    this.mesh(new THREE.SphereGeometry(R, 36, 28), skin, hd, [0, 0.015, 0], [fw * 0.93, 1.1, 1.0]);
    this.mesh(new THREE.SphereGeometry(R * 0.82, 28, 20), skin, hd, [0, -0.05, 0.022], [fw * (f ? 0.8 : 0.92), 0.85, 0.92]);
    for (const s of [1, -1]) { this.mesh(new THREE.SphereGeometry(0.02, 10, 8), skin, hd, [s * fw * 0.095, -0.005, -0.005], [0.5, 1.2, 0.9]); }
    // eyes
    const eyeW = this.add(mat("#f7f3ee", { roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.03 }));
    const irisM = this.add(mat(a.eyeColor, { roughness: 0.25, clearcoat: 0.9, clearcoatRoughness: 0.05, emissive: new THREE.Color(a.eyeColor).multiplyScalar(0.18) }));
    const pupilM = this.add(new THREE.MeshBasicMaterial({ color: "#07070a" })); const glintM = this.add(new THREE.MeshBasicMaterial({ color: "#ffffff" }));
    const browM = this.add(mat(a.hairColor, { roughness: 0.6 })); const lashM = this.add(new THREE.MeshBasicMaterial({ color: "#14100e" }));
    const es = a.eyeSize * (f ? 1.06 : 1);
    for (const s of [1, -1]) {
      const eg = new THREE.Group(); eg.position.set(s * fw * 0.043, 0.026, 0.083); hd.add(eg);
      this.mesh(new THREE.SphereGeometry(0.0165 * es, 20, 16), eyeW, eg, [0, 0, 0], [1, 0.92, 0.85], false);
      const ig = new THREE.Group(); eg.add(ig); this.eyes.push(ig);
      const ic = this.mesh(new THREE.SphereGeometry(0.0167 * es, 24, 8, 0, Math.PI * 2, 0, 0.62), irisM, ig, [0, 0, 0], [1, 0.92, 0.85], false); ic.rotation.x = Math.PI / 2;
      const pc = this.mesh(new THREE.SphereGeometry(0.0169 * es, 16, 6, 0, Math.PI * 2, 0, 0.3), pupilM, ig, [0, 0, 0], [1, 0.92, 0.85], false); pc.rotation.x = Math.PI / 2;
      this.mesh(new THREE.SphereGeometry(0.0028 * es, 8, 6), glintM, ig, [0.0034 * es, 0.0042 * es, 0.0141 * es], [1, 1, 0.4], false);
      this.mesh(new THREE.SphereGeometry(0.0014 * es, 6, 4), glintM, ig, [-0.003 * es, -0.0028 * es, 0.0148 * es], [1, 1, 0.4], false);
      // eyelid (upper)
      const lid = new THREE.Group(); eg.add(lid); this.lids.push(lid);
      const cap = this.mesh(new THREE.SphereGeometry(0.0182 * es, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), skin, lid, [0, 0, 0], [1, 0.95, 0.92], false); cap.rotation.x = -Math.PI / 2;
      if (f) { const lash = this.mesh(new THREE.TorusGeometry(0.0145 * es, 0.0014, 5, 20, Math.PI), lashM, eg, [0, 0.0005, 0.0086], [1, 0.95, 1], false); lash.rotation.z = 0.0; }
      else { const lash = this.mesh(new THREE.TorusGeometry(0.0145 * es, 0.0009, 5, 20, Math.PI), lashM, eg, [0, 0.0005, 0.0086], [1, 0.95, 1], false); lash.rotation.z = 0.0; }
      // brows
      const bg = new THREE.Group(); bg.position.set(s * fw * 0.043, 0.058, 0.088); hd.add(bg); this.brows.push(bg);
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-s * 0.018, 0, 0), new THREE.Vector3(0, 0.006 + (f ? 0.003 : 0), 0.004), new THREE.Vector3(s * 0.02, -0.001 - (f ? 0.001 : 0), -0.0005)]);
      const br = this.mesh(new THREE.TubeGeometry(curve, 10, 0.0035 * a.brow, 6, false), browM, bg, [0, 0, 0], [1, 1, 0.6], false);
      void br;
      // cheek blush
      const ch = new THREE.Mesh(new THREE.CircleGeometry(0.02, 16), new THREE.MeshBasicMaterial({ color: "#ff7a8a", transparent: true, opacity: 0.0, depthWrite: false }));
      ch.position.set(s * fw * 0.066, -0.022, 0.083); ch.lookAt(s * 0.3, -0.0, 0.5); hd.add(ch); this.cheeks.push(ch); this.mats.push(ch.material as THREE.Material);
    }
    // nose
    const ns = a.noseSize;
    this.mesh(new THREE.CapsuleGeometry(0.0075 * ns, 0.022, 4, 8), skin, hd, [0, 0.01, 0.092], [1, 1, 0.9], false).rotation.x = -0.25;
    this.mesh(new THREE.SphereGeometry(0.0125 * ns, 12, 10), skin, hd, [0, -0.0105, 0.1], [1, 0.85, 0.95], false);
    for (const s of [1, -1]) this.mesh(new THREE.SphereGeometry(0.0072 * ns, 8, 6), skin, hd, [s * 0.0105 * ns, -0.0135, 0.094], [1, 0.9, 0.9], false);
    // mouth
    const mg = new THREE.Group(); mg.position.set(0, -0.043, 0.102); hd.add(mg); this.mouth = mg;
    const inner = this.mesh(new THREE.CircleGeometry(0.014, 16), this.add(new THREE.MeshBasicMaterial({ color: "#3a0f16" })), mg, [0, 0, 0.0004], [1.3, 0.01, 1], false); this.mouthIn = inner;
    const lipUp = this.mesh(new THREE.TorusGeometry(0.0155, 0.0042 * (f ? 1.15 : 1), 8, 20, Math.PI * 0.75), lipM, mg, [0, 0, 0.0], [1, 1, 0.8], false); lipUp.rotation.z = Math.PI * 1.125; lipUp.name = "lip";
    const lipLo = this.mesh(new THREE.CapsuleGeometry(0.0046, 0.016, 4, 8), lipM, mg, [0, -0.0045, 0.0016], [1, 1, 0.8], false); lipLo.rotation.z = Math.PI / 2; lipLo.name = "lipLo";
    this.buildHair(hd, hairM);
  }

  private buildHair(hd: THREE.Object3D, hairM: THREE.Material) {
    const a = this.app, fw = a.faceWidth, R = 0.105; const hs = a.hairStyle;
    const capThick = hs === 7 ? 1.025 : 1.075; const alpha = (hs === 4 || hs === 5 || hs === 7 ? 0.5 : 0.545) * (hs === 6 ? 0.9 : 1);
    const cap = this.mesh(new THREE.SphereGeometry(R * capThick, 36, 20, 0, Math.PI * 2, 0, Math.PI * alpha), hairM, hd, [0, 0.016, -0.006], [fw * 0.94, 1.1, 1.03]);
    cap.rotation.x = -0.55; // tilt back: hairline above the brows, hair down over the nape
    const E = (g: THREE.BufferGeometry, pos: [number, number, number], sc: [number, number, number], rot: [number, number, number] = [0, 0, 0]) => { const m = this.mesh(g, hairM, hd, pos, sc); m.rotation.set(...rot); return m; };
    const sph = new THREE.SphereGeometry(1, 20, 14), cap2 = new THREE.CapsuleGeometry(1, 1, 6, 14);
    switch (hs) {
      case 0: // long waves
        E(sph, [0, -0.1, -0.055], [fw * 0.105, 0.19, 0.075]);
        for (const s of [1, -1]) { E(cap2, [s * fw * 0.1, -0.1, 0.0], [0.024, 0.07, 0.04], [0, 0, s * 0.06]); E(sph, [s * fw * 0.04, 0.085, 0.082], [0.06, 0.035, 0.03], [0.2, 0, s * -0.5]); }
        for (let i = 0; i < 3; i++) E(sph, [(i - 1) * 0.045, -0.255, -0.075 + (i % 2) * 0.01], [0.04, 0.09, 0.04]);
        break;
      case 1: // bob
        E(sph, [0, -0.04, -0.045], [fw * 0.108, 0.11, 0.085]);
        for (const s of [1, -1]) { E(sph, [s * fw * 0.1, -0.03, 0.005], [0.028, 0.09, 0.07]); E(sph, [s * fw * 0.04, 0.085, 0.082], [0.06, 0.035, 0.03], [0.2, 0, s * -0.5]); }
        break;
      case 2: // ponytail
        E(cap2, [0, -0.03, -0.13], [0.04, 0.13, 0.04], [0.45, 0, 0]);
        E(new THREE.TorusGeometry(0.03, 0.008, 6, 14), [0, 0.04, -0.1], [1, 1, 1], [0.3, 0, 0]).material = this.add(mat("#8a1f3d"));
        for (const s of [1, -1]) E(sph, [s * fw * 0.04, 0.085, 0.082], [0.06, 0.035, 0.03], [0.2, 0, s * -0.5]);
        break;
      case 3: // bun
        E(sph, [0, 0.135, -0.045], [0.05, 0.05, 0.05]);
        for (const s of [1, -1]) E(sph, [s * fw * 0.04, 0.085, 0.082], [0.06, 0.035, 0.03], [0.2, 0, s * -0.5]);
        break;
      case 4: // short crop
        E(sph, [0, 0.1, 0.06], [fw * 0.085, 0.03, 0.04], [0.3, 0, 0]);
        for (const s of [1, -1]) E(sph, [s * fw * 0.098, 0.0, -0.01], [0.012, 0.045, 0.05]);
        break;
      case 5: // quiff
        E(sph, [0, 0.135, 0.045], [fw * 0.085, 0.045, 0.075], [0.45, 0, 0]);
        E(sph, [0, 0.115, 0.095], [fw * 0.07, 0.03, 0.03], [0.6, 0, 0]);
        for (const s of [1, -1]) E(sph, [s * fw * 0.098, 0.0, -0.01], [0.012, 0.045, 0.05]);
        break;
      case 6: // curly
        for (let i = 0; i < 46; i++) { const back = i >= 28; const th = back ? 1.05 + Math.random() * 0.6 : Math.acos(1 - Math.random() * 0.5), ph = back ? Math.PI * (0.95 + Math.random() * 1.1) : Math.random() * Math.PI * 2; const r = R * 1.1; E(sph, [Math.sin(th) * Math.cos(ph) * r * fw * 0.95, 0.016 + Math.cos(th) * r * 1.1, Math.sin(th) * Math.sin(ph) * r - 0.006], [0.03, 0.03, 0.03]); }
        break;
      case 8: // side part
        E(sph, [fw * 0.03, 0.095, 0.075], [0.07, 0.04, 0.04], [0.3, 0, -0.35]);
        E(sph, [-fw * 0.07, 0.05, 0.075], [0.03, 0.05, 0.03], [0, 0, 0.3]);
        for (const s of [1, -1]) E(sph, [s * fw * 0.098, 0.0, -0.01], [0.012, 0.045, 0.05]);
        break;
    }
  }

  private buildAcc(head: THREE.Object3D, neck: THREE.Object3D, chest: THREE.Object3D, hairM: THREE.Material) {
    const acc = this.app.accessories; const gold = this.add(mat("#d9b36a", { metalness: 0.9, roughness: 0.25 }));
    const hd = head.children[0]; const fw = this.app.faceWidth;
    if (acc.includes(0)) {
      const fm = this.add(mat("#2a2230", { metalness: 0.6, roughness: 0.3 })); const lens = this.add(new THREE.MeshPhysicalMaterial({ color: "#cfe3ff", transparent: true, opacity: 0.18, roughness: 0.05, clearcoat: 1 }));
      for (const s of [1, -1]) { this.mesh(new THREE.TorusGeometry(0.024, 0.0023, 8, 24), fm, hd, [s * fw * 0.043, 0.026, 0.1], [1, 0.9, 1], false); this.mesh(new THREE.CircleGeometry(0.0235, 20), lens, hd, [s * fw * 0.043, 0.026, 0.1], [1, 0.9, 1], false); this.mesh(new THREE.BoxGeometry(0.004, 0.003, 0.09), fm, hd, [s * fw * 0.09, 0.03, 0.055], [1, 1, 1], false); }
      this.mesh(new THREE.TorusGeometry(0.008, 0.002, 6, 10, Math.PI), fm, hd, [0, 0.032, 0.1], [1, 1, 1], false);
    }
    if (acc.includes(1)) for (const s of [1, -1]) { this.mesh(new THREE.SphereGeometry(0.007, 10, 8), gold, hd, [s * fw * 0.098, -0.02, -0.004], [1, 1, 1], false); this.mesh(new THREE.SphereGeometry(0.0085, 10, 8), gold, hd, [s * fw * 0.098, -0.04, -0.004], [1, 1.4, 1], false); }
    if (acc.includes(2)) { this.mesh(new THREE.TorusGeometry(0.058, 0.0035, 8, 28), gold, chest, [0, 0.235, 0.025], [1, 1, 1.0], false).rotation.x = Math.PI / 2.35; this.mesh(new THREE.SphereGeometry(0.011, 10, 8), gold, chest, [0, 0.185, 0.085], [1, 1.3, 0.8], false); }
    if (acc.includes(3)) { const capM = this.add(mat("#7a1f3d", { roughness: 0.8 })); this.mesh(new THREE.SphereGeometry(0.112, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), capM, hd, [0, 0.064, -0.004], [fw * 0.96, 1.0, 1.05]); this.mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.012, 20, 1, false, -Math.PI / 2, Math.PI), capM, hd, [0, 0.078, 0.1], [1, 1, 1.0]).rotation.x = 0.1; }
    if (acc.includes(4)) { const sm = this.add(mat("#c8b6ee", { roughness: 0.9, bumpMap: fabric(), bumpScale: 1 })); this.mesh(new THREE.TorusGeometry(0.06, 0.028, 10, 22), sm, neck, [0, -0.02, 0.0], [1, 1, 1.0], false).rotation.x = Math.PI / 2; this.mesh(new THREE.CapsuleGeometry(0.026, 0.2, 4, 10), sm, chest, [0.04, 0.14, 0.095], [1, 1, 0.5], false); }
    if (acc.includes(5)) { const hb = this.add(mat("#d9b36a", { metalness: 0.7, roughness: 0.3 })); const t = this.mesh(new THREE.TorusGeometry(0.108, 0.0055, 8, 30, Math.PI * 1.1), hb, hd, [0, 0.03, -0.005], [fw * 0.95, 1.05, 1], false); t.rotation.set(Math.PI / 2 - 0.35, 0, Math.PI * 0.95 - 0.1); t.rotation.order = "YXZ"; t.rotation.set(0.9, 0, 0); void hairM; }
  }

  /** advance animation. beat = global beat counter for synced dancing. */
  update(dt: number, st: { anim: string; spd: number; expr: string; look?: THREE.Vector3 | null; talk?: boolean; time: number; beat: number }) {
    const anim = st.anim;
    if (anim !== this.prevAnim) { this.prevAnim = anim; }
    const sp = st.spd;
    const run = anim === "run";
    const A = run ? 0.8 : 0.42; const stride = 2 * 0.85 * Math.sin(A) * 0.9;
    if (anim === "walk" || anim === "run") this.phase += dt * Math.PI * Math.max(0.6, sp) / stride;
    const tgt = poseFor(anim, st.time, sp, this.phase, st.beat);
    // damp
    const k = 1 - Math.exp(-dt * (anim === "walk" || anim === "run" ? 14 : 10));
    for (const key of KEYS) { const t = tgt[key] ?? (key === "hipsY" ? STAND_Y : 0); const c0 = this.cur[key]; this.cur[key] = c0 === undefined ? t : c0 + (t - c0) * k; }
    const c = this.cur, J = this.J;
    // legs
    const legL = { f: c.lLf, k: c.lLk }, legR = { f: c.lRf, k: c.lRk };
    J.hpL.rotation.set(-legL.f, 0, 0.0); J.hpR.rotation.set(-legR.f, 0, 0.0); J.knL.rotation.x = legL.k; J.knR.rotation.x = legR.k;
    J.anL.rotation.x = legL.f - legL.k + c.lLa; J.anR.rotation.x = legR.f - legR.k + c.lRa;
    const reach = (l: { f: number; k: number }) => THIGH * Math.cos(l.f) + SHIN * Math.cos(l.f - l.k) + FOOT + 0.05;
    const auto = Math.max(reach(legL), reach(legR)) - 0.05;
    const man = c.manual ?? 0;
    const hipsY = auto * (1 - man) + (c.hipsY || STAND_Y) * man;
    J.hips.position.set(c.hipsX, hipsY - (man > 0.5 && anim !== "sit" && anim !== "ride" ? 0 : 0), 0);
    if (man > 0.5 && (anim === "sit" || anim === "ride")) J.hips.position.z = -0.12 * man;
    if (anim === "sit" || anim === "ride") { /* seated hips offset so feet reach ground */ }
    // keep feet planted while manual by dropping hips only down to reach (manual poses define their own height)
    J.hips.rotation.set(c.hipsRX, c.hipsRY, c.hipsRZ);
    J.spine.rotation.set(c.sx, c.sy, c.sz); J.chest.rotation.set(c.cx, c.cy, c.cz);
    J.neck.rotation.set(c.nx * 0.5, 0, 0);
    // head: pose + look target
    let ly = 0, lx = 0;
    if (st.look) { const loc = this.root.worldToLocal(st.look.clone()); ly = Math.max(-0.9, Math.min(0.9, Math.atan2(loc.x, loc.z))); lx = Math.max(-0.35, Math.min(0.35, -Math.atan2(loc.y - 1.5, Math.hypot(loc.x, loc.z)) * 0.6)); }
    this.lookT -= dt; if (this.lookT < 0) { this.lookT = 0.8 + Math.random() * 2.2; this.lookX = (Math.random() - 0.5) * 0.5; this.lookY = (Math.random() - 0.5) * 0.3; }
    const idleLook = (anim === "idle" ? 1 : 0.2);
    J.head.rotation.x += ((c.hx + lx + this.lookY * 0.3 * idleLook) - J.head.rotation.x) * Math.min(1, dt * 6);
    J.head.rotation.y += ((c.hy + ly * 0.8 + this.lookX * 0.5 * idleLook) - J.head.rotation.y) * Math.min(1, dt * 6);
    J.head.rotation.z = c.hz;
    // arms
    for (const sd of ["L", "R"]) {
      const sg = sd === "L" ? 1 : -1;
      J["sh" + sd].rotation.set(-c["a" + sd + "f"], 0, sg * c["a" + sd + "o"]);
      J["el" + sd].rotation.set(-c["a" + sd + "e"], 0, 0);
      J["wr" + sd].rotation.set(0, 0, 0); J["wr" + sd].rotation.x = -(c["a" + sd + "w"] || 0);
      const cu = c["curl" + sd]; const list = sd === "L" ? this.fingers.l : this.fingers.r;
      list.forEach((pair, i) => {
        if (pair.length < 2) return; const isThumb = i === 4; const isIndex = i === 0 && c.point > 0.5 && sd === "R";
        const cc = isIndex ? 0.05 : isThumb ? cu * 0.6 : cu;
        pair[0].rotation.x = isThumb ? 0.2 : cc * 1.35 + i * 0.03; pair[1].rotation.x = isThumb ? cc * 0.5 : cc * 1.5;
      });
    }
    this.phoneObj.visible = c.phone > 0.5;
    // spin (twirl) applied to body only
    if (c.spin > 0.5) this.spinA += dt * 2.2; else this.spinA *= 1 - Math.min(1, dt * 6);
    this.body.rotation.y = this.spinA;
    // chest breathing scale
    J.chest.scale.setScalar(1 + 0.012 * Math.sin(st.time * 1.9));
    this.face(dt, st);
  }

  private face(dt: number, st: { anim: string; expr: string; talk?: boolean; time: number }) {
    let expr = st.expr || "";
    if (!expr) { const a = st.anim; expr = a === "laugh" || a === "celebrate" ? "laugh" : a.startsWith("dance") || a === "cheer" ? "happy" : ["wave", "selfie", "greet", "highfive", "clap"].includes(a) ? "smile" : "neutral"; }
    if (st.talk && (expr === "neutral" || expr === "smile")) expr = "talk";
    const tg = { smile: 0.15, open: 0, brow: 0, wide: 0, squint: 0 };
    switch (expr) {
      case "smile": tg.smile = 0.75; tg.squint = 0.15; break;
      case "happy": tg.smile = 1; tg.open = 0.25; tg.brow = 0.4; tg.squint = 0.3; break;
      case "laugh": tg.smile = 1; tg.open = 0.55 + 0.4 * Math.abs(Math.sin(st.time * 14)); tg.squint = 0.75; tg.brow = 0.3; break;
      case "surprised": tg.smile = 0.0; tg.open = 0.8; tg.brow = 1; tg.wide = 1; break;
      case "talk": tg.smile = 0.4; tg.open = 0.25 + 0.35 * Math.abs(Math.sin(st.time * 11) * Math.sin(st.time * 5.3)); break;
    }
    const k = Math.min(1, dt * 10), e = this.ex;
    e.smile += (tg.smile - e.smile) * k; e.open += (tg.open - e.open) * k; e.brow += (tg.brow - e.brow) * k; e.wide += (tg.wide - e.wide) * k; e.squint += (tg.squint - e.squint) * k;
    // blink
    this.blinkT -= dt; if (this.blinkT < 0) { this.blinkT = 2 + Math.random() * 4; this.blinkV = 1; }
    this.blinkV = Math.max(0, this.blinkV - dt * 7);
    const blink = Math.sin(Math.min(1, this.blinkV) * Math.PI);
    const open = 1 - Math.max(blink, e.squint * 0.6) + e.wide * 0.15;
    for (const l of this.lids) l.rotation.x = Math.PI * (1 - Math.max(0, Math.min(1, open))) - e.wide * 0.12;
    this.eyes.forEach((g) => { g.position.x = Math.sin(this.lookX * 2) * 0.002; g.position.y = this.lookY * 0.004; });
    this.brows.forEach((b, i) => { b.position.y = 0.058 + e.brow * 0.009; b.rotation.z = (i === 0 ? 1 : -1) * -e.brow * 0.1; });
    this.mouth.scale.set(1 + (1 - e.open) * e.smile * 0.2 - e.open * 0.15, 1, 1);
    const lip = this.mouth.getObjectByName("lip"), lo = this.mouth.getObjectByName("lipLo");
    if (lip) { lip.scale.y = 0.3 + e.smile * 0.7; lip.position.y = 0.0155 * lip.scale.y - 0.0008; lip.rotation.z = Math.PI * 1.125; }
    if (lo) { lo.position.y = -0.0045 - e.open * 0.012; lo.scale.x = 1 + e.smile * 0.3; }
    this.mouthIn.scale.set(1.3 * (1 - e.open * 0.2), 0.01 + e.open * 1.1, 1); this.mouthIn.position.y = -e.open * 0.006;
    this.cheeks.forEach((c) => { (c.material as THREE.MeshBasicMaterial).opacity = 0.05 + e.smile * 0.2 + e.squint * 0.1; });
  }

  worldPos(out: THREE.Vector3) { return this.root.getWorldPosition(out); }
  dispose() { this.mats.forEach((m) => m.dispose()); this.root.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); }); }
}
