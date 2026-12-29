import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { canvasTex, glowSprite, rng, sign, Screen, lerp } from "./util";

export interface Interact { id: string; pos: THREE.Vector3; r: number; label: string; kind: string; data?: Record<string, unknown>; hidden?: boolean; }
export interface Box { minx: number; maxx: number; minz: number; maxz: number; y0: number; y1: number; active: boolean }
export interface Floor { minx: number; maxx: number; minz: number; maxz: number; y: number }
export interface RideDef {
  id: string; name: string; dur: number; seats: THREE.Object3D[]; boardAt: THREE.Vector3; exit: THREE.Vector3;
  update(tr: number, running: boolean, idleT: number): void; sound?: string;
}

export const SPAWN = { rishika: [-2.5, 10], milind: [2.5, 10] } as const;
export const GATHER = new THREE.Vector3(0, 0, -92);
export const ROOF_Y = 34;
export const STAR_POS: [string, number, number, number][] = [
  ["s0", 6, 1.4, -23], ["s1", 3, 1.4, -56], ["s2", -186, 1.4, -52], ["s3", -125, 1.4, -57], ["s4", 150, 1.4, -26],
  ["s5", 0, 7.2, -165], ["s6", -118, ROOF_Y + 1.4, 70], ["s7", -110, 53.4, 62], ["s8", -270, 1.4, 272], ["s9", 270, 1.4, -272],
];
export const GIFT_POS: [string, number, number][] = [["g0", -100, -45], ["g1", 28, 2], ["g2", 76, -4], ["g3", -2, 82], ["g4", 50, -78], ["g5", -60, 80]];
export const SECRET_POS: [string, number, number, number, string][] = [
  ["m0", -140, 2.2, -5, "Halfway across the bridge: the best views are shared."],
  ["m1", -105, ROOF_Y, 62, "From up here the whole city looks like a little world made for two."],
  ["m2", 270, 0, -278, "You found the hidden photograph room. Some memories deserve a secret place."],
  ["m3", -270, 0, 278, "Secret arcade unlocked. High scores are better when they are shared."],
  ["m4", -185, 0, -46, "A hidden garden for the curious. Stay as long as you like."],
  ["m5", 0, 6, -168, "Fireworks look best when you're standing next to someone you like."],
];

export class VLight {
  intensity: number; constructor(public pos: THREE.Vector3, public color: THREE.Color, public base: number, public dist: number, public night: boolean) { this.intensity = night ? 0 : base; }
}

export class World {
  scene = new THREE.Scene();
  interacts: Interact[] = [];
  boxes: Box[] = [];
  floors: Floor[] = [];
  rides: Record<string, RideDef> = {};
  windowMats: THREE.MeshStandardMaterial[] = [];
  vlights: VLight[] = [];
  private matCache = new Map<string, THREE.MeshStandardMaterial>();
  nightSprites: { s: THREE.Sprite; base: number }[] = [];
  nightEmissive: { m: THREE.MeshStandardMaterial; base: number }[] = [];
  festive: THREE.Object3D[] = []; // animated decorations
  anim: ((t: number, dt: number, env: Env) => void)[] = [];
  screens: { count: Screen[]; year: Screen[]; main?: THREE.Mesh; cinema?: THREE.Mesh } = { count: [], year: [] };
  doors: { pivot: THREE.Object3D; box: Box; open: boolean; target: number }[] = [];
  starMeshes: Record<string, THREE.Object3D> = {};
  giftMeshes: Record<string, THREE.Object3D> = {};
  frames: THREE.Group[] = [];
  mapItems: { x: number; z: number; label: string; color: string }[] = [];
  lakeMat!: THREE.MeshPhysicalMaterial;
  treeMat!: THREE.MeshStandardMaterial;
  windTime = { value: 0 };
  R = rng(7);
  boundsR = 300;

  constructor() {
    this.buildGround(); this.buildRoads(); this.buildCity(); this.buildSquare(); this.buildPark(); this.buildEntertainment(); this.buildTower(); this.buildSecrets(); this.buildBackdrop(); this.buildPickups();
  }

  // ---------- helpers ----------
  add<T extends THREE.Object3D>(o: T, p?: THREE.Object3D) { (p ?? this.scene).add(o); return o; }
  box(minx: number, maxx: number, minz: number, maxz: number, y0 = 0, y1 = 3) { const b = { minx, maxx, minz, maxz, y0, y1, active: true }; this.boxes.push(b); return b; }
  interact(i: Omit<Interact, "pos"> & { x: number; y?: number; z: number }) { this.interacts.push({ ...i, pos: new THREE.Vector3(i.x, i.y ?? 0, i.z) }); }
  mesh(g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, p?: THREE.Object3D, shadow = true) { const me = new THREE.Mesh(g, m); me.position.set(x, y, z); me.castShadow = shadow; me.receiveShadow = true; (p ?? this.scene).add(me); return me; }
  std(color: string | number, o: THREE.MeshStandardMaterialParameters = {}) { const key = "s" + color + JSON.stringify(o); let m = this.matCache.get(key); if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o }); this.matCache.set(key, m); } return m; }
  emissive(color: THREE.ColorRepresentation, k = 1.5) { const key = "e" + (color instanceof THREE.Color ? color.getHexString() : String(color)) + k; let m = this.matCache.get(key); if (!m) { m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.4 }); this.matCache.set(key, m); } return m; }
  nightEm(color: string | number, base = 2) { const key = "n" + color + base; let m = this.matCache.get(key); if (!m) { m = new THREE.MeshStandardMaterial({ color: "#222", emissive: color, emissiveIntensity: 0, roughness: 0.4 }); this.matCache.set(key, m); this.nightEmissive.push({ m, base }); } return m; }
  light(color: string | number, intensity: number, dist: number, x: number, y: number, z: number, night = true) {
    const l = new VLight(new THREE.Vector3(x, y, z), new THREE.Color(color), intensity, dist, night); this.vlights.push(l); return l;
  }
  glow(color: string | number, size: number, x: number, y: number, z: number, p?: THREE.Object3D) { const s = glowSprite(color, size); s.position.set(x, y, z); (p ?? this.scene).add(s); this.nightSprites.push({ s, base: 0.9 }); return s; }
  label(text: string, x: number, y: number, z: number, w = 8, h = 2, rotY = 0, o: Parameters<typeof sign>[3] = {}) { const s = sign(text, w, h, o); s.position.set(x, y, z); s.rotation.y = rotY; this.scene.add(s); return s; }

  winTex(color: string, lit = 0.45) {
    return canvasTex(128, 128, (c) => {
      c.fillStyle = color; c.fillRect(0, 0, 128, 128);
      const r = rng(color.length * 31 + Math.floor(lit * 100));
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        const on = r() < lit; c.fillStyle = on ? "#ffe2a6" : "#4b5a80"; c.fillRect(x * 32 + 6, y * 32 + 6, 20, 20);
        c.fillStyle = "rgba(255,255,255,0.25)"; c.fillRect(x * 32 + 6, y * 32 + 6, 20, 3);
      }
    });
  }
  private bmats = new Map<string, THREE.MeshStandardMaterial>();
  bmat(color: string, repX: number, repY: number) {
    const key = `${color}|${repX}|${repY}`; let m = this.bmats.get(key); if (m) return m;
    const t = this.winTex(color); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repX, repY);
    const em = canvasTex(128, 128, (c) => { c.fillStyle = "#000"; c.fillRect(0, 0, 128, 128); const r = rng(color.length * 17 + 3); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (r() < 0.45) { c.fillStyle = "#ffcf80"; c.fillRect(x * 32 + 6, y * 32 + 6, 20, 20); } });
    em.wrapS = em.wrapT = THREE.RepeatWrapping; em.repeat.set(repX, repY);
    m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: em, emissive: "#ffffff", emissiveIntensity: 0, roughness: 0.55, metalness: 0.05 });
    this.windowMats.push(m); this.bmats.set(key, m); return m;
  }
  building(cx: number, cz: number, w: number, d: number, h: number, color: string, o: { roof?: string; face?: number; collide?: boolean } = {}) {
    const g = new THREE.Group(); g.position.set(cx, 0, cz); g.userData.static = true; this.scene.add(g);
    const m = this.bmat(color, Math.max(1, Math.round(w / 4)), Math.max(1, Math.round(h / 3.5)));
    const side = this.mesh(new THREE.BoxGeometry(w, h, d), m, 0, h / 2, 0, g);
    void side;
    this.mesh(new THREE.BoxGeometry(w + 0.8, 0.6, d + 0.8), this.std(o.roof ?? "#f4ecdc"), 0, h + 0.3, 0, g);
    this.mesh(new THREE.BoxGeometry(w + 0.5, 0.4, d + 0.5), this.std("#e8dcc8"), 0, 0.2, 0, g);
    if (h > 12) { this.mesh(new THREE.CylinderGeometry(0.15, 0.15, 5, 6), this.std("#bbb"), w * 0.2, h + 3, 0, g); }
    if (o.collide !== false) this.box(cx - w / 2 - 0.3, cx + w / 2 + 0.3, cz - d / 2 - 0.3, cz + d / 2 + 0.3, 0, h);
    return g;
  }
  /** walk-in room: walls with doorway on a side ('n' = -z, 's' = +z) */
  room(cx: number, cz: number, w: number, d: number, h: number, side: "n" | "s" | "e" | "w", wallColor: string, o: { door?: boolean; doorW?: number; floor?: string; roofY?: number } = {}) {
    const g = new THREE.Group(); g.position.set(cx, 0, cz); g.userData.static = true; this.scene.add(g);
    const t = 0.5, dw = o.doorW ?? 4, wm = this.bmat(wallColor, Math.max(1, Math.round(w / 4)), Math.max(1, Math.round(h / 3.5))); const wallM = this.std(wallColor, { roughness: 0.8 });
    void wm;
    const fl = this.mesh(new THREE.BoxGeometry(w, 0.2, d), this.std(o.floor ?? "#4a2a40", { roughness: 0.35, metalness: 0.15 }), 0, 0.1, 0, g, false); fl.castShadow = false;
    const wallDefs: [string, number, number, number, number][] = [["n", 0, -d / 2, w, t], ["s", 0, d / 2, w, t], ["w", -w / 2, 0, t, d], ["e", w / 2, 0, t, d]];
    for (const [s, x, z, ww, dd] of wallDefs) {
      const horiz = s === "n" || s === "s";
      if (s === side) {
        const seg = ((horiz ? ww : dd) - dw) / 2;
        for (const sgn of [-1, 1]) {
          const off = sgn * (dw / 2 + seg / 2);
          const sx = horiz ? x + off : x, sz = horiz ? z : z + off; const sw = horiz ? seg : ww, sd = horiz ? dd : seg;
          this.mesh(new THREE.BoxGeometry(sw, h, sd), wallM, sx, h / 2, sz, g); this.box(cx + sx - sw / 2, cx + sx + sw / 2, cz + sz - sd / 2, cz + sz + sd / 2, 0, h);
        }
        this.mesh(new THREE.BoxGeometry(horiz ? dw : ww, h - 3.4, horiz ? dd : dw), wallM, x, 3.4 + (h - 3.4) / 2, z, g);
        if (o.door) {
          const pivot = new THREE.Group(); pivot.position.set(horiz ? x - dw / 2 : x, 0, horiz ? z : z - dw / 2); g.add(pivot);
          const dm = this.mesh(new THREE.BoxGeometry(horiz ? dw : 0.15, 3.3, horiz ? 0.15 : dw), this.std("#6b2d3c", { roughness: 0.5 }), horiz ? dw / 2 : 0, 1.65, horiz ? 0 : dw / 2, pivot);
          void dm;
          const b = this.box(cx + (horiz ? x - dw / 2 : x - 0.1), cx + (horiz ? x + dw / 2 : x + 0.1), cz + (horiz ? z - 0.1 : z - dw / 2), cz + (horiz ? z + 0.1 : z + dw / 2), 0, 3.3);
          this.doors.push({ pivot, box: b, open: false, target: 0 });
          this.interact({ id: `door${this.doors.length}`, x: cx + x, z: cz + z + (side === "s" ? 1.5 : side === "n" ? -1.5 : 0), r: 4, label: "Open / close door", kind: "door", data: { i: this.doors.length - 1 } });
        }
      } else { this.mesh(new THREE.BoxGeometry(ww, h, dd), wallM, x, h / 2, z, g); this.box(cx + x - ww / 2, cx + x + ww / 2, cz + z - dd / 2, cz + z + dd / 2, 0, h); }
    }
    this.mesh(new THREE.BoxGeometry(w + 0.8, 0.5, d + 0.8), this.std("#f4ecdc"), 0, h + 0.25, 0, g);
    return g;
  }
  bench(x: number, z: number, yaw: number, seatId?: string) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; g.userData.static = true; this.scene.add(g);
    const wood = this.std("#8a5a3b", { roughness: 0.8 }), metal = this.std("#2a2630", { metalness: 0.7, roughness: 0.4 });
    this.mesh(new THREE.BoxGeometry(2, 0.08, 0.5), wood, 0, 0.5, 0, g); this.mesh(new THREE.BoxGeometry(2, 0.5, 0.07), wood, 0, 0.8, -0.24, g);
    for (const s of [-0.9, 0.9]) this.mesh(new THREE.BoxGeometry(0.08, 0.5, 0.5), metal, s, 0.25, 0, g);
    this.box(x - 1.1, x + 1.1, z - 0.35, z + 0.35, 0, 0.9);
    if (seatId !== "") this.interact({ id: seatId ?? `bench${this.interacts.length}`, x, z, r: 2.2, label: "Sit on bench", kind: "sit", data: { yaw, y: 0.5, dx: Math.sin(yaw) * 0.0, anim: "sit", back: 0.0 } });
    return g;
  }
  lamp(x: number, z: number, h = 5) {
    this.mesh(new THREE.CylinderGeometry(0.08, 0.12, h, 8), this.std("#2a2630", { metalness: 0.6 }), x, h / 2, z);
    const b = this.mesh(new THREE.SphereGeometry(0.3, 12, 8), this.nightEm("#ffdca0", 3), x, h + 0.2, z, undefined, false); void b;
    this.glow("#ffd9a0", 3.4, x, h + 0.2, z);
  }
  tree(x: number, z: number, s = 1) { this.treeSpots.push([x, z, s]); }
  treeSpots: [number, number, number][] = [];
  flowerSpots: [number, number, string][] = [];

  // ---------- ground ----------
  buildGround() {
    const gt = canvasTex(256, 256, (c) => { c.fillStyle = "#79b36a"; c.fillRect(0, 0, 256, 256); const r = rng(3); for (let i = 0; i < 3000; i++) { c.fillStyle = `hsla(${95 + r() * 30},45%,${38 + r() * 18}%,0.35)`; c.fillRect(r() * 256, r() * 256, 2, 3); } });
    gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(120, 120);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; this.scene.add(g);
    const tiles = (x0: number, x1: number, z0: number, z1: number, a: string, b: string) => {
      const w = x1 - x0, d = z1 - z0; const t = canvasTex(128, 128, (c) => { c.fillStyle = a; c.fillRect(0, 0, 128, 128); c.fillStyle = b; c.fillRect(0, 0, 64, 64); c.fillRect(64, 64, 64, 64); c.strokeStyle = "rgba(0,0,0,0.08)"; c.strokeRect(0, 0, 128, 128); });
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 6, d / 6);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.05 })); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.03, (z0 + z1) / 2); m.receiveShadow = true; this.scene.add(m);
    };
    tiles(-55, 55, -55, 25, "#efe3cf", "#e6d5bd"); tiles(-55, 55, -137, -65, "#e9dcc8", "#f2e8d6"); tiles(-55, 55, 36, 92, "#e4d6c4", "#d8c8b4"); tiles(65, 200, -62, 24, "#e8d9ec", "#f1e4f1"); tiles(65, 200, 36, 100, "#dfe3ea", "#e9ecf1");
    tiles(-200, -66, 36, 92, "#e4d6c4", "#d8c8b4");
  }
  buildRoads() {
    const asphalt = new THREE.MeshStandardMaterial({ color: "#34323c", roughness: 0.85 }); const walk = this.std("#ddd0bc", { roughness: 0.7 });
    const road = (x: number, z: number, w: number, d: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), asphalt); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z); m.receiveShadow = true; this.scene.add(m);
      const horiz = w > d;
      for (const s of [-1, 1]) this.mesh(new THREE.BoxGeometry(horiz ? w : 2.4, 0.1, horiz ? 2.4 : d), walk, x + (horiz ? 0 : s * ((w + 2.4) / 2)), 0.05, z + (horiz ? s * ((d + 2.4) / 2) : 0), undefined, false);
      const dash = new THREE.MeshBasicMaterial({ color: "#f2e6c8" });
      const n = Math.floor((horiz ? w : d) / 6);
      for (let i = 0; i < n; i++) { const a = -(horiz ? w : d) / 2 + i * 6 + 3; const mm = new THREE.Mesh(new THREE.PlaneGeometry(horiz ? 2.5 : 0.25, horiz ? 0.25 : 2.5), dash); mm.rotation.x = -Math.PI / 2; mm.position.set(x + (horiz ? a : 0), 0.035, z + (horiz ? 0 : a)); this.scene.add(mm); }
    };
    road(0, 30, 520, 10); road(0, -60, 520, 10); road(-60, -50, 10, 280); road(60, -50, 10, 280);
    // crosswalks
    const cw = new THREE.MeshBasicMaterial({ color: "#f5f0e6" });
    for (const [cx, cz] of [[-60, 30], [60, 30], [-60, -60], [60, -60]] as const) for (const [dx, dz, hz] of [[0, 8, true], [0, -8, true], [8, 0, false], [-8, 0, false]] as const) for (let i = -4; i <= 4; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(hz ? 0.7 : 3, hz ? 3 : 0.7), cw); m.rotation.x = -Math.PI / 2; m.position.set(cx + dx + (hz ? i * 1.1 : 0), 0.04, cz + dz + (hz ? 0 : i * 1.1)); this.scene.add(m);
    }
    for (let x = -220; x <= 220; x += 24) { if (Math.abs(Math.abs(x) - 60) > 14) { this.lamp(x, 24.5); this.lamp(x + 12, 35.5); this.lamp(x, -65.5); this.lamp(x + 12, -54.5); } }
    for (let z = -170; z <= 80; z += 24) { if (Math.abs(z - 30) > 14 && Math.abs(z + 60) > 14) { this.lamp(-65.5, z); this.lamp(-54.5, z + 12); this.lamp(54.5, z); this.lamp(65.5, z + 12); } }
  }

  // ---------- city centre ----------
  buildCity() {
    const R = this.R;
    // fountain
    const fx = 0, fz = -15; const stone = this.std("#e9ded0", { roughness: 0.4 });
    this.mesh(new THREE.CylinderGeometry(6.2, 6.6, 0.9, 40), stone, fx, 0.45, fz); this.mesh(new THREE.CylinderGeometry(5.6, 5.6, 0.2, 40), new THREE.MeshPhysicalMaterial({ color: "#6fb4e8", roughness: 0.05, transmission: 0, metalness: 0.1, clearcoat: 1 }), fx, 0.85, fz, undefined, false);
    this.mesh(new THREE.CylinderGeometry(0.5, 0.8, 3, 16), stone, fx, 1.8, fz); this.mesh(new THREE.CylinderGeometry(2.2, 1.4, 0.4, 24), stone, fx, 3.2, fz);
    this.box(fx - 6.6, fx + 6.6, fz - 6.6, fz + 6.6, 0, 0.9);
    this.addFountainJets(fx, fz, 3.4, 7);
    this.light("#9fd0ff", 25, 24, fx, 4, fz);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; this.bench(Math.cos(a) * 11, fz + Math.sin(a) * 11, -a - Math.PI / 2 + Math.PI); }
    this.mapItems.push({ x: 0, z: -15, label: "Fountain", color: "#9fd0ff" });
    // buildings
    const cols = ["#f2d4d9", "#e3d9f1", "#f4ecdc", "#e8c4c8", "#d9e4f4"];
    const shop = (x: number, z: number, w: number, h: number, name: string, c: string, rz = 0) => { this.building(x, z, w, 12, h, c); this.label(name, x, 4.4, z + 6.2 * (rz ? -1 : 1) + (rz ? -0.02 : 0.02), Math.min(w - 2, 9), 1.6, rz ? Math.PI : 0); this.glow("#ffcf80", 5, x, 3, z + (rz ? -7 : 7)); };
    shop(-42, 16, 18, 11, "Starlight Gifts", cols[0], 0); shop(-16, 16, 16, 14, "Vinyl & Verse", cols[1]); shop(14, 16, 16, 12, "Blossom Florist", cols[2]); shop(42, 16, 18, 13, "Lavender Table", cols[3]);
    this.mapItems.push({ x: 0, z: 16, label: "Shops", color: "#f2d4d9" });
    this.building(-52, -22, 8, 30, 16, cols[4]); this.building(52, -22, 8, 30, 18, cols[1]);
    // cafes (walk-in)
    this.cafe(-32, -46, "Café Rosewood", "#e8c4c8"); this.cafe(32, -46, "Golden Crumb Bakery", "#f4ecdc");
    // clock tower
    this.building(0, -50, 8, 8, 24, "#e3d9f1", { roof: "#7a1f3d" });
    this.mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.5, 32), this.emissive("#fff3d6", 0.6), 0, 20, -45.8).rotation.x = Math.PI / 2;
    this.mesh(new THREE.ConeGeometry(5.6, 6, 4), this.std("#7a1f3d"), 0, 27.5, -50).rotation.y = Math.PI / 4;
    this.mapItems.push({ x: 0, z: -50, label: "Clock Tower", color: "#e3d9f1" });
    // street furniture
    for (let i = 0; i < 6; i++) { const x = -45 + i * 18; this.planter(x, -24); this.planter(x, 4); }
    for (const [x, z] of [[-24, -8], [24, -8], [-24, -28], [24, -28], [-44, 0], [44, 0], [0, 0]] as const) this.tree(x, z, 0.8);
    // vending machine, mailbox
    const vm = this.mesh(new THREE.BoxGeometry(1.2, 2.2, 1), this.nightEm("#ff6fa0", 0.8), -22, 1.1, 3, undefined); void vm;
    this.mesh(new THREE.BoxGeometry(0.9, 1.2, 0.05), this.emissive("#bfe6ff", 0.8), -22, 1.3, 3.53);
    this.interact({ id: "vend", x: -22, z: 4, r: 2.6, label: "Use vending machine", kind: "vend" });
    this.box(-22.7, -21.3, 2.4, 3.6, 0, 2.2);
    this.interact({ id: "cafe-menu-1", x: -32, z: -40, r: 3.5, label: "Order food at Café Rosewood", kind: "food", data: { place: "Café Rosewood" } });
    this.interact({ id: "cafe-menu-2", x: 32, z: -40, r: 3.5, label: "Order at the Bakery", kind: "food", data: { place: "Golden Crumb Bakery" } });
    this.interact({ id: "photo-spot-1", x: 14, z: -15, r: 2.5, label: "Take a photo", kind: "photo" });
    // zebra of flowers
    for (let i = 0; i < 40; i++) this.flowerSpots.push([-50 + R() * 100, -30 + R() * 3, ["#ff9ab8", "#ffd27a", "#c8b6ee", "#fff"][i % 4]]);
  }
  cafe(x: number, z: number, name: string, color: string) {
    this.room(x, z, 20, 12, 8, "s", color, { door: true, doorW: 4, floor: "#6b3a45" });
    this.label(name, x, 6.3, z + 6.35, 10, 1.7);
    this.mesh(new THREE.BoxGeometry(11, 0.2, 2.2), this.std("#c94b6a"), x, 3.6, z + 7.2).rotation.x = 0.25;
    this.glow("#ffcf80", 7, x, 3, z + 3); this.light("#ffcf90", 22, 22, x, 5, z + 1);
    // counter & tables inside, outside tables
    this.mesh(new THREE.BoxGeometry(8, 1.1, 1.2), this.std("#8a5a3b"), x, 0.65, z - 4); this.box(x - 4, x + 4, z - 4.7, z - 3.3, 0, 1.2);
    for (const [dx, dz] of [[-6, 0], [6, 0], [-6, 3], [6, 3]] as const) this.table(x + dx, z + dz);
    for (const dx of [-8, 0, 8]) this.table(x + dx, z + 12);
  }
  table(x: number, z: number) {
    this.mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.06, 20), this.std("#f4ecdc"), x, 0.85, z); this.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 8), this.std("#2a2630"), x, 0.42, z);
    this.box(x - 0.6, x + 0.6, z - 0.6, z + 0.6, 0, 1);
    for (const [dx, dz, yaw] of [[0, 1.2, Math.PI], [0, -1.2, 0]] as const) { this.mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 14), this.std("#c94b6a"), x + dx, 0.48, z + dz); this.mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.45, 6), this.std("#2a2630"), x + dx, 0.24, z + dz); this.interact({ id: `chair${x}_${z}_${dz}`, x: x + dx, z: z + dz, r: 1.4, label: "Sit at the table", kind: "sit", data: { yaw, y: 0.48, anim: "sit" } }); }
    this.mesh(new THREE.SphereGeometry(0.1, 8, 6), this.emissive("#ffd27a", 1.2), x, 0.98, z);
  }
  planter(x: number, z: number) {
    this.mesh(new THREE.BoxGeometry(3, 0.7, 1), this.std("#c9b9a2"), x, 0.35, z); this.box(x - 1.5, x + 1.5, z - 0.5, z + 0.5, 0, 0.7);
    for (let i = 0; i < 6; i++) this.flowerSpots.push([x - 1.2 + i * 0.5, z + (i % 2) * 0.2 - 0.1, ["#ff9ab8", "#ffd27a", "#c8b6ee"][i % 3]]);
  }
  addFountainJets(x: number, z: number, y: number, count: number) {
    const n = 90; const geo = new THREE.BufferGeometry(); const pos = new Float32Array(n * 3); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: "#cfe8ff", size: 0.16, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending })); pts.frustumCulled = false; this.scene.add(pts);
    const ph = Array.from({ length: n }, () => ({ t: Math.random(), a: Math.random() * Math.PI * 2, v: 0.6 + Math.random() * 0.4 }));
    this.anim.push((t, dt) => {
      for (let i = 0; i < n; i++) { const p = ph[i]; p.t += dt * 0.7 * p.v; if (p.t > 1) { p.t = 0; p.a = Math.random() * Math.PI * 2; } const u = p.t; const r = (i % count) / count * 0 + 3.2 * u; pos[i * 3] = x + Math.cos(p.a) * r * (0.4 + (i % 3) * 0.3); pos[i * 3 + 1] = y + 4 * u * (1 - u) * 4 * p.v; pos[i * 3 + 2] = z + Math.sin(p.a) * r * (0.4 + (i % 3) * 0.3); }
      geo.attributes.position.needsUpdate = true; void t;
    });
  }

  // ---------- celebration square ----------
  buildSquare() {
    const cx = 0;
    // stage
    const stageM = this.std("#2a1030", { roughness: 0.35, metalness: 0.3 });
    this.mesh(new THREE.BoxGeometry(34, 1, 12), stageM, cx, 0.5, -126); this.floors.push({ minx: -17, maxx: 17, minz: -132, maxz: -120, y: 1 });
    this.mesh(new THREE.BoxGeometry(34, 0.2, 0.4), this.emissive("#ffd98a", 1.2), cx, 1.05, -119.8);
    // giant screen
    const scr = new Screen(28, 15.75, 1280); scr.mesh.position.set(cx, 10.2, -131.2); this.scene.add(scr.mesh); this.screens.main = scr.mesh; (scr.mesh as unknown as { screen: Screen }).screen = scr;
    this.mesh(new THREE.BoxGeometry(29.2, 16.9, 0.6), this.std("#15101c", { metalness: 0.6, roughness: 0.3 }), cx, 10.2, -131.6);
    for (const s of [-1, 1]) { this.mesh(new THREE.BoxGeometry(1, 20, 1), this.std("#15101c"), s * 15.5, 10, -131.4); this.mesh(new THREE.BoxGeometry(0.2, 14.5, 0.2), this.emissive("#ffd98a", 1.5), s * 14.8, 10.2, -131); }
    // year display above
    const year = new Screen(30, 6, 1024); year.mesh.position.set(cx, 22.5, -131); this.scene.add(year.mesh); this.screens.year.push(year);
    this.mesh(new THREE.BoxGeometry(31, 7, 0.5), this.std("#15101c"), cx, 22.5, -131.4);
    // countdown towers
    for (const s of [-1, 1]) {
      const x = s * 40, z = -108;
      this.mesh(new THREE.BoxGeometry(8, 26, 8), this.std("#201428", { metalness: 0.5, roughness: 0.3 }), x, 13, z); this.box(x - 4.3, x + 4.3, z - 4.3, z + 4.3, 0, 26);
      const sc = new Screen(6.6, 9, 512); sc.mesh.position.set(x, 17, z + 4.05); this.scene.add(sc.mesh); this.screens.count.push(sc);
      this.mesh(new THREE.TorusGeometry(4.2, 0.12, 8, 4), this.emissive("#ffd98a", 1.6), x, 26.2, z).rotation.x = Math.PI / 2;
      this.glow("#ffd98a", 12, x, 27, z);
    }
    // central countdown plinth
    const sc0 = new Screen(14, 5, 1024); sc0.mesh.position.set(0, 9, -72); this.scene.add(sc0.mesh); this.screens.count.push(sc0);
    this.mesh(new THREE.BoxGeometry(15, 6, 0.6), this.std("#15101c"), 0, 9, -72.4); for (const s of [-1, 1]) this.mesh(new THREE.BoxGeometry(0.8, 9, 0.8), this.std("#15101c"), s * 7, 4.5, -72.4);
    this.box(-7.8, 7.8, -73, -71.5, 0, 9);
    // glowing trees
    const glowTrees: [number, number][] = [[-48, -72], [48, -72], [-48, -128], [48, -128], [-30, -135], [30, -135], [-50, -100], [50, -100], [-26, -70], [26, -70]];
    for (const [x, z] of glowTrees) {
      this.mesh(new THREE.CylinderGeometry(0.4, 0.6, 5, 8), this.std("#5a3a2b"), x, 2.5, z);
      const fm = this.nightEm("#ffb6d0", 0.9); this.mesh(new THREE.SphereGeometry(3.6, 16, 12), fm, x, 7, z); this.glow("#ffc2dc", 14, x, 7, z); this.box(x - 0.7, x + 0.7, z - 0.7, z + 0.7, 0, 5);
      this.light("#ffc0dc", 14, 20, x, 6, z);
    }
    // fountains
    for (const s of [-1, 1]) { const x = s * 24, z = -86; this.mesh(new THREE.CylinderGeometry(4.5, 4.8, 0.8, 32), this.std("#efe6d6"), x, 0.4, z); this.mesh(new THREE.CylinderGeometry(4, 4, 0.2, 32), new THREE.MeshPhysicalMaterial({ color: "#7ac0f0", roughness: 0.05, clearcoat: 1 }), x, 0.75, z, undefined, false); this.addFountainJets(x, z, 1, 5); this.box(x - 5, x + 5, z - 5, z + 5, 0, 0.8); this.light("#ffd98a", 20, 20, x, 3, z); }
    // lantern strings
    const lanternM = this.nightEm("#ffb347", 2.2); const lg = new THREE.SphereGeometry(0.28, 10, 8);
    for (let k = 0; k < 5; k++) {
      const z = -76 - k * 12; const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 16; i++) { const u = i / 16; pts.push(new THREE.Vector3(-52 + u * 104, 11 - 2.8 * Math.sin(u * Math.PI) + (k % 2) * 0.8, z)); }
      this.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: "#4a3a2b" })));
      const im = new THREE.InstancedMesh(lg, lanternM, 17); pts.forEach((p, i) => { const m = new THREE.Matrix4().makeTranslation(p.x, p.y - 0.4, p.z); im.setMatrixAt(i, m); }); this.scene.add(im);
      pts.forEach((p, i) => { if (i % 2 === 0) { const s = glowSprite(i % 4 === 0 ? "#ffb347" : "#ff8fb4", 2.4); s.position.set(p.x, p.y - 0.4, p.z); this.scene.add(s); this.nightSprites.push({ s, base: 0.8 }); } });
    }
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) this.mesh(new THREE.CylinderGeometry(0.15, 0.2, 12, 8), this.std("#3a2a30"), s * 52, 6, -76 - k * 12);
    // photo booths
    for (const s of [-1, 1]) {
      const x = s * 48, z = -90; this.mesh(new THREE.BoxGeometry(5, 4.4, 4), this.std("#7a1f3d"), x, 2.2, z); this.mesh(new THREE.BoxGeometry(3.6, 3.2, 0.2), this.std("#f4d6e2", { emissive: "#f4d6e2", emissiveIntensity: 0.3 }), x - s * 0.0, 1.9, z + 2.05); this.box(x - 2.6, x + 2.6, z - 2.1, z + 2.1, 0, 4.4);
      this.label("PHOTO", x, 4.8, z + 2.1, 3.6, 0.9); this.glow("#ffd0e0", 8, x, 2, z + 3);
      this.interact({ id: `booth${s}`, x, z: z + 3.5, r: 3, label: "Photo booth: take a photo", kind: "photo" });
    }
    // flower arrangements & confetti decor
    const fc = ["#ff9ab8", "#ffd27a", "#c8b6ee", "#ffffff", "#ff7aa0"];
    for (let i = 0; i < 90; i++) { const a = this.R() * Math.PI * 2; this.flowerSpots.push([Math.cos(a) * (30 + this.R() * 6) * 0.9, -98 + Math.sin(a) * 30 * 0.9 + (this.R() - 0.5), fc[i % 5]]); }
    // gather ring
    const ring = new THREE.Mesh(new THREE.RingGeometry(5, 5.4, 64), new THREE.MeshBasicMaterial({ color: "#ffd98a", transparent: true, opacity: 0.8, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.set(GATHER.x, 0.06, GATHER.z); this.scene.add(ring);
    this.anim.push((t) => { (ring.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.35 * Math.sin(t * 2); });
    this.mesh(new THREE.CircleGeometry(5, 48), this.emissive("#ffd98a", 0.12), GATHER.x, 0.05, GATHER.z, undefined, false).rotation.x = -Math.PI / 2;
    this.label("NEW YEAR\nCELEBRATION SQUARE", 0, 2.4, -62.5, 12, 3, Math.PI, {});
    this.mapItems.push({ x: 0, z: -100, label: "Celebration Square", color: "#ffd98a" });
    // spot lights rotating (cone visuals)
    for (let i = 0; i < 6; i++) {
      const s = i < 3 ? -1 : 1; const g = new THREE.Group(); g.position.set(s * (8 + (i % 3) * 7), 0.5, -125); this.scene.add(g);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.4, 40, 20, 1, true), new THREE.MeshBasicMaterial({ color: ["#ff9ad0", "#9ad0ff", "#ffd98a"][i % 3], transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      cone.position.y = 20; g.add(cone); this.festive.push(cone);
      this.anim.push((t) => { g.rotation.z = Math.sin(t * 0.8 + i) * 0.5; g.rotation.x = Math.cos(t * 0.6 + i * 2) * 0.5; });
    }
    // surprise fireworks hill
    const hill = new THREE.Mesh(new THREE.SphereGeometry(22, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), this.std("#82bd72", { roughness: 0.95 })); hill.scale.y = 0.27; hill.position.set(0, 0, -168); hill.receiveShadow = true; this.scene.add(hill);
    this.bench(-4, -166, 0, "hillbench1"); this.bench(4, -166, 0, "hillbench2");
    this.mapItems.push({ x: 0, z: -168, label: "Fireworks Hill", color: "#9ad0ff" });
  }
  hillHeight(x: number, z: number) { const d = Math.hypot(x, z + 168); if (d >= 22) return 0; const k = Math.sqrt(1 - (d / 22) ** 2); return 22 * 0.27 * k; }

  // ---------- park ----------
  buildPark() {
    const R = this.R;
    const L = { x: -140, z: -5, rx: 26, rz: 18 };
    const lt = canvasTex(256, 256, (c) => { c.fillStyle = "#8080ff"; c.fillRect(0, 0, 256, 256); const r = rng(9); for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(${120 + r() * 20},${120 + r() * 20},255,0.5)`; c.beginPath(); c.arc(r() * 256, r() * 256, 3 + r() * 10, 0, 7); c.fill(); } }, false);
    lt.wrapS = lt.wrapT = THREE.RepeatWrapping; lt.repeat.set(4, 4);
    this.lakeMat = new THREE.MeshPhysicalMaterial({ color: "#4a9bd8", roughness: 0.06, metalness: 0.1, clearcoat: 1, normalMap: lt, normalScale: new THREE.Vector2(0.4, 0.4), transparent: true, opacity: 0.88 });
    const lake = new THREE.Mesh(new THREE.CircleGeometry(1, 48), this.lakeMat); lake.rotation.x = -Math.PI / 2; lake.scale.set(L.rx, L.rz, 1); lake.position.set(L.x, 0.1, L.z); this.scene.add(lake);
    const bank = new THREE.Mesh(new THREE.RingGeometry(1, 1.07, 48), this.std("#b8a88c")); bank.rotation.x = -Math.PI / 2; bank.scale.set(L.rx, L.rz, 1); bank.position.set(L.x, 0.06, L.z); this.scene.add(bank);
    this.anim.push((t) => { lt.offset.set(t * 0.02, t * 0.013); });
    // bridge
    const bm = this.std("#cdb89a", { roughness: 0.6 }); const bx = L.x;
    const pts: THREE.Vector3[] = []; for (let i = 0; i <= 24; i++) { const u = i / 24; const z = L.z - 23 + u * 46; pts.push(new THREE.Vector3(bx, this.bridgeH(bx, z), z)); }
    for (let i = 0; i < 24; i++) { const a = pts[i], b = pts[i + 1]; const len = a.distanceTo(b); const m = this.mesh(new THREE.BoxGeometry(4.2, 0.35, len + 0.05), bm, bx, (a.y + b.y) / 2 - 0.15, (a.z + b.z) / 2); m.rotation.x = -Math.atan2(b.y - a.y, b.z - a.z); for (const s of [-1, 1]) { const r = this.mesh(new THREE.BoxGeometry(0.15, 0.9, len + 0.05), this.std("#8a6a5a"), bx + s * 2, (a.y + b.y) / 2 + 0.4, (a.z + b.z) / 2); r.rotation.x = m.rotation.x; } }
    for (let i = 0; i <= 24; i += 4) for (const s of [-1, 1]) { this.mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.4, 6), this.std("#2a2630"), bx + s * 2, pts[i].y + 0.5, pts[i].z); this.glow("#ffd9a0", 2.2, bx + s * 2, pts[i].y + 1.2, pts[i].z); }
    this.mapItems.push({ x: -140, z: -5, label: "Lake", color: "#6fb4e8" });
    // park paths
    const path = this.std("#e3d3b4", { roughness: 0.9 });
    const ribbon = (p: [number, number][], w: number) => { const c = new THREE.CatmullRomCurve3(p.map(([x, z]) => new THREE.Vector3(x, 0.045, z))); const n = 60; const verts: number[] = [], idx: number[] = []; for (let i = 0; i <= n; i++) { const pt = c.getPoint(i / n), tg = c.getTangent(i / n); const nx = -tg.z, nz = tg.x; verts.push(pt.x + nx * w, pt.y, pt.z + nz * w, pt.x - nx * w, pt.y, pt.z - nz * w); if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, path); m.receiveShadow = true; this.scene.add(m); };
    ribbon([[-66, -10], [-85, -14], [-104, -30], [-125, -42], [-150, -40], [-175, -30], [-190, -10]], 1.6);
    ribbon([[-85, -14], [-95, 5], [-105, 22], [-125, 28], [-150, 28], [-175, 22]], 1.6); ribbon([[-140, -26], [-140, -40], [-130, -42]], 1.4);
    // park fountain
    this.mesh(new THREE.CylinderGeometry(4, 4.3, 0.8, 32), this.std("#efe6d6"), -100, 0.4, -24); this.mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.2, 32), new THREE.MeshPhysicalMaterial({ color: "#7ac0f0", roughness: 0.05, clearcoat: 1 }), -100, 0.75, -24, undefined, false); this.addFountainJets(-100, -24, 1, 5); this.box(-104.4, -95.6, -28.4, -19.6, 0, 0.8);
    for (const [x, z, y] of [[-108, -24, Math.PI / 2], [-92, -24, -Math.PI / 2], [-100, -32, 0]] as const) this.bench(x, z, y);
    // benches by lake
    for (const [x, z, y] of [[-113, 8, -Math.PI / 2], [-165, 8, Math.PI / 2], [-120, -26, 0], [-160, -26, 0], [-120, 17, Math.PI], [-160, 17, Math.PI]] as const) this.bench(x, z, y);
    this.interact({ id: "ducks1", x: -112, z: -6, r: 4, label: "Feed the ducks", kind: "duck" }); this.interact({ id: "ducks2", x: -140, z: -24, r: 4, label: "Feed the ducks", kind: "duck" });
    // ducks
    const duckM = this.std("#fff6d8"), beak = this.std("#ff9a30"); const ducks: THREE.Group[] = [];
    for (let i = 0; i < 4; i++) { const d = new THREE.Group(); this.mesh(new THREE.SphereGeometry(0.3, 10, 8), duckM, 0, 0.3, 0, d).scale.set(1, 0.8, 1.3); this.mesh(new THREE.SphereGeometry(0.17, 10, 8), duckM, 0, 0.65, 0.3, d); this.mesh(new THREE.ConeGeometry(0.06, 0.18, 6), beak, 0, 0.62, 0.5, d).rotation.x = Math.PI / 2; this.scene.add(d); ducks.push(d); }
    this.anim.push((t) => ducks.forEach((d, i) => { const a = t * 0.12 * (i % 2 ? 1 : -1) + i * 1.7; const x = L.x + Math.cos(a) * (14 + i * 2), z = L.z + Math.sin(a) * (9 + i); d.position.set(x, 0.1, z); d.rotation.y = -a + (i % 2 ? Math.PI : 0) + Math.PI / 2 * (i % 2 ? -1 : 1) + Math.PI; d.position.y = 0.1 + Math.sin(t * 2 + i) * 0.02; }));
    // swings
    const sx = -100, sz = 16; const fm = this.std("#c94b6a", { metalness: 0.4 });
    for (const s of [-3.2, 3.2]) { for (const d of [-1, 1]) { const l = this.mesh(new THREE.CylinderGeometry(0.1, 0.1, 4.2, 6), fm, sx + s, 2, sz + d * 1.2); l.rotation.x = -d * 0.2; } }
    this.mesh(new THREE.CylinderGeometry(0.12, 0.12, 7.4, 8), fm, sx, 4, sz).rotation.z = Math.PI / 2;
    const swings: THREE.Group[] = [];
    for (const s of [-1.6, 1.6]) { const g = new THREE.Group(); g.position.set(sx + s, 4, sz); this.scene.add(g); this.mesh(new THREE.BoxGeometry(0.7, 0.07, 0.35), this.std("#8a5a3b"), 0, -3.2, 0, g); for (const k of [-0.3, 0.3]) this.mesh(new THREE.CylinderGeometry(0.015, 0.015, 3.2, 4), this.std("#555"), k, -1.6, 0, g); swings.push(g); this.interact({ id: `swing${s}`, x: sx + s, z: sz + 1.4, r: 1.8, label: "Sit on the swing", kind: "swing", data: { y: 0.82, i: swings.length - 1, px: sx + s, pz: sz } }); }
    this.anim.push((t) => swings.forEach((g, i) => { g.rotation.x = Math.sin(t * 1.6 + i) * 0.28; }));
    this.swingGroups = swings;
    this.mapItems.push({ x: -100, z: 16, label: "Swings", color: "#c94b6a" });
    // picnic spots
    for (const [x, z, c] of [[-100, -50, "#e9a8bd"], [-122, 22, "#b7a6e6"], [-168, 12, "#ffd27a"]] as const) { this.mesh(new THREE.BoxGeometry(4, 0.04, 3.4), this.std(c), x, 0.04, z, undefined, false); this.mesh(new THREE.BoxGeometry(0.8, 0.5, 0.6), this.std("#a5703f"), x + 0.5, 0.3, z - 0.3); this.mesh(new THREE.SphereGeometry(0.18, 8, 6), this.std("#d33"), x - 0.4, 0.2, z + 0.2); this.interact({ id: `picnic${x}`, x, z: z + 0.8, r: 2.6, label: "Sit at the picnic", kind: "sit", data: { yaw: 0, y: 0.06, anim: "sit", ground: true } }); this.mapItems.push({ x, z, label: "Picnic", color: c }); }
    // sunset viewing terrace
    this.mesh(new THREE.BoxGeometry(14, 0.5, 10), this.std("#d9c4a8"), -190, 0.25, -8); this.floors.push({ minx: -197, maxx: -183, minz: -13, maxz: -3, y: 0.5 });
    this.bench(-193, -11, Math.PI / 2 * 1, "sunsetA"); this.bench(-193, -5, Math.PI / 2, "sunsetB");
    this.label("SUNSET VIEW", -188, 2, -13.2, 6, 1.2, 0); this.mapItems.push({ x: -190, z: -8, label: "Sunset View", color: "#ff9a6a" });
    // hidden flower garden (hedged)
    const hedge = this.std("#2f7a3c", { roughness: 0.95 });
    for (const [x, z, w, d] of [[-185, -62, 16, 1.4], [-185, -38, 16, 1.4], [-193, -50, 1.4, 24], [-177, -57, 1.4, 10], [-177, -43, 1.4, 6]] as const) { this.mesh(new THREE.BoxGeometry(w, 2.4, d), hedge, x, 1.2, z); this.box(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 0, 2.4); }
    for (let i = 0; i < 70; i++) this.flowerSpots.push([-191 + R() * 13, -60 + R() * 20, ["#ff7aa0", "#ffd27a", "#c8b6ee", "#ffffff", "#ff9a6a"][i % 5]]);
    this.label("A little secret garden", -185, 2.2, -37.2, 7, 1.2, 0);
    this.mapItems.push({ x: -185, z: -50, label: "Secret Garden?", color: "#ff7aa0" });
    // memory garden
    this.buildMemoryGarden(-125, -52);
    // trees
    for (let i = 0; i < 150; i++) { const x = -200 + R() * 134, z = -62 + R() * 150; const inLake = ((x - L.x) / (L.rx + 5)) ** 2 + ((z - L.z) / (L.rz + 5)) ** 2 < 1; if (inLake) continue; if (z > 36 && z < 95 && x > -200) continue; if (Math.hypot(x + 100, z + 24) < 8 || Math.hypot(x + 100, z - 16) < 9 || Math.hypot(x + 125, z + 52) < 20 || (x < -176 && x > -198 && z < -36 && z > -64) || (x < -180 && z > -16 && z < 2) || (x > -135 && x < -145 && z > -30 && z < 20)) continue; if (z > 30 && z < 36) continue; this.tree(x, z, 0.8 + R() * 0.9); }
    for (let i = 0; i < 260; i++) { const x = -198 + R() * 130, z = -60 + R() * 90; if (((x - L.x) / (L.rx + 3)) ** 2 + ((z - L.z) / (L.rz + 3)) ** 2 < 1) continue; this.flowerSpots.push([x, z, ["#ff9ab8", "#ffd27a", "#c8b6ee", "#ffffff", "#ff7aa0"][i % 5]]); }
    this.mapItems.push({ x: -130, z: -20, label: "Central Park", color: "#79b36a" });
    // string lights park
    for (let i = 0; i < 8; i++) this.lamp(-70 - i * 16, -2 + (i % 2) * 16 - 8, 4);
  }
  swingGroups: THREE.Group[] = [];
  bridgeH(x: number, z: number) { const dx = Math.abs(x - -140); if (dx > 2.3) return 0; const u = (z - -5) / 23; if (Math.abs(u) > 1) return 0; return 2.4 * (1 - u * u); }
  buildMemoryGarden(cx: number, cz: number) {
    const base = new THREE.Mesh(new THREE.CircleGeometry(18, 48), this.std("#d9c8a8", { roughness: 0.8 })); base.rotation.x = -Math.PI / 2; base.position.set(cx, 0.05, cz); this.scene.add(base);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.15 + 0.7 * (i / 8)); const x = cx + Math.cos(a) * 14 * -1, z = cz + Math.sin(a) * 14 * -1 * -1 - 6;
      const g = new THREE.Group(); g.position.set(x, 0, z); g.lookAt(cx, 0, cz - 2); this.scene.add(g);
      this.mesh(new THREE.CylinderGeometry(0.2, 0.3, 1.4, 8), this.std("#d9c8a8"), 0, 0.7, 0, g);
      const fr = new THREE.Group(); fr.position.set(0, 2.5, 0); g.add(fr);
      const border = this.mesh(new THREE.BoxGeometry(3.4, 2.6, 0.12), this.emissive("#ffd98a", 1.1), 0, 0, -0.04, fr); border.castShadow = false;
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: "#2a1830", toneMapped: false })); pic.position.z = 0.03; pic.scale.set(3, 2.2, 1); fr.add(pic); (fr as unknown as { pic: THREE.Mesh; box: THREE.Mesh }).pic = pic; (fr as unknown as { pic: THREE.Mesh; box: THREE.Mesh }).box = border;
      this.glow("#ffd98a", 7, 0, 2.5, 0.4, g); this.frames.push(fr as unknown as THREE.Group);
      fr.userData = { max: [3, 2.2] };
    }
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; this.tree(cx + Math.cos(a) * 20, cz + Math.sin(a) * 20, 0.9); }
    const heart = this.emissive("#ff6fa0", 0.9); this.mesh(new THREE.SphereGeometry(1.1, 16, 12), heart, cx - 0.9, 1.1, cz - 2, undefined, false); this.mesh(new THREE.SphereGeometry(1.1, 16, 12), heart, cx + 0.9, 1.1, cz - 2, undefined, false); this.mesh(new THREE.ConeGeometry(1.75, 2.4, 4), heart, cx, 0.5, cz - 2, undefined, false).rotation.set(Math.PI, Math.PI / 4, 0);
    this.glow("#ff9ac0", 9, cx, 1.5, cz - 2); this.light("#ffb0d0", 20, 26, cx, 4, cz - 2);
    this.label("OUR MEMORY GARDEN", cx, 6.5, cz + 6, 11, 2, Math.PI, {});
    this.interact({ id: "memgarden", x: cx, z: cz + 2, r: 4.5, label: "Open memories together", kind: "panel", data: { panel: "gallery" } });
    this.mapItems.push({ x: cx, z: cz, label: "Memory Garden", color: "#ff9ac0" });
  }

  // ---------- entertainment ----------
  buildEntertainment() {
    // lounge
    this.room(-35, 62, 26, 20, 9, "n", "#d9c4e8", { floor: "#3a2440" });
    this.label("MUSIC LOUNGE", -35, 6.6, 51.6, 12, 2, Math.PI, {}); this.light("#c8a6ff", 24, 30, -35, 6, 62);
    this.mesh(new THREE.BoxGeometry(2, 3, 1.2), this.nightEm("#ff6fa0", 1.2), -35, 1.6, 70.5); this.box(-36, -34, 69.8, 71.2, 0, 3);
    this.interact({ id: "jukebox", x: -35, z: 68.5, r: 3.5, label: "Open music lounge", kind: "panel", data: { panel: "music" } });
    for (const [x, z, y] of [[-44, 66, Math.PI / 2], [-26, 66, -Math.PI / 2], [-44, 58, Math.PI / 2], [-26, 58, -Math.PI / 2]] as const) { this.mesh(new THREE.BoxGeometry(2.6, 0.6, 1.1), this.std("#7a1f3d", { roughness: 0.9 }), x, 0.4, z).rotation.y = y; this.mesh(new THREE.BoxGeometry(2.6, 0.9, 0.3), this.std("#7a1f3d", { roughness: 0.9 }), x + (x < -35 ? -0.5 : 0.5), 0.9, z).rotation.y = y; this.interact({ id: `sofa${x}${z}`, x: x + (x < -35 ? 1.2 : -1.2), z, r: 1.8, label: "Sit and listen", kind: "sit", data: { yaw: x < -35 ? Math.PI / 2 : -Math.PI / 2, y: 0.5, anim: "sit" } }); this.box(x - 0.8, x + 0.8, z - 1.4, z + 1.4, 0, 1); }
    this.vizBars = []; for (let i = 0; i < 16; i++) { const m = this.mesh(new THREE.BoxGeometry(0.5, 1, 0.3), this.emissive(new THREE.Color().setHSL(0.8 - i * 0.02, 0.8, 0.6), 1.6), -43 + i * 1.15, 3, 71.4, undefined, false); m.userData.keep = true; this.vizBars.push(m); }
    this.mapItems.push({ x: -35, z: 62, label: "Music Lounge", color: "#c8a6ff" });
    // dance club
    this.room(3, 62, 26, 22, 10, "n", "#2a1840", { floor: "#120a1c" });
    this.label("DANCE CLUB", 3, 7.2, 50.6, 12, 2, Math.PI, { bg: "#14061f", fg: "#ff7ad0" });
    this.tiles = []; const tg = new THREE.BoxGeometry(2.1, 0.1, 2.1);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const m = new THREE.MeshStandardMaterial({ color: "#222", emissive: "#ff4fa0", emissiveIntensity: 0.6 }); const t = new THREE.Mesh(tg, m); t.position.set(3 - 8.4 + i * 2.2, 0.22, 62 - 8 + j * 2.2 + 0); this.scene.add(t); this.tiles.push(t); }
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 2), new THREE.MeshStandardMaterial({ color: "#fff", metalness: 1, roughness: 0.1, flatShading: true, emissive: "#ffffff", emissiveIntensity: 0.15 })); ball.position.set(3, 8.2, 62); this.scene.add(ball); this.anim.push((t) => { ball.rotation.y = t * 0.8; });
    this.mesh(new THREE.BoxGeometry(6, 1.2, 2), this.std("#15101c", { metalness: 0.5 }), 3, 0.7, 71, undefined); this.mesh(new THREE.BoxGeometry(5.6, 0.1, 1.6), this.nightEm("#9ad0ff", 1.4), 3, 1.36, 71, undefined, false); this.box(0, 6, 70, 72, 0, 1.4);
    this.interact({ id: "dj", x: 3, z: 68.6, r: 3, label: "DJ booth: choose music", kind: "panel", data: { panel: "music" } });
    this.interact({ id: "dancefloor", x: 3, z: 62, r: 7, label: "Dance together", kind: "dance" });
    this.clubLights = []; for (let i = 0; i < 3; i++) this.clubLights.push(this.light(["#ff4fa0", "#4fa0ff", "#a04fff"][i], 0, 34, -2 + i * 5, 7, 62, false));
    for (let i = 0; i < 6; i++) { const nm = this.emissive(["#ff4fa0", "#4fa0ff", "#a04fff"][i % 3], 2); this.mesh(new THREE.BoxGeometry(0.15, 3, 0.15), nm, -9 + i * 3.6, 5, 51.8, undefined, false); }
    this.mapItems.push({ x: 3, z: 62, label: "Dance Club", color: "#ff4fa0" });
    // cinema
    this.room(38, 62, 26, 22, 10, "n", "#e8c4c8", { floor: "#2b1626" });
    this.label("MEMORY CINEMA", 38, 7.2, 50.6, 13, 2, Math.PI, {});
    const cs = new Screen(16, 9, 1024); cs.mesh.position.set(38, 6, 72.2); cs.mesh.rotation.y = Math.PI; this.scene.add(cs.mesh); this.screens.cinema = cs.mesh; (cs.mesh as unknown as { screen: Screen }).screen = cs;
    this.mesh(new THREE.BoxGeometry(17, 10, 0.4), this.std("#0d0a12"), 38, 6, 72.5);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { const x = 38 - 7.5 + c * 3, z = 56 + r * 3; if (c === 2 || c === 3) { } this.mesh(new THREE.BoxGeometry(1.8, 0.7, 1.2), this.std("#7a1f3d", { roughness: 0.9 }), x, 0.55 + r * 0.0, z); this.mesh(new THREE.BoxGeometry(1.8, 0.9, 0.3), this.std("#7a1f3d", { roughness: 0.9 }), x, 1.1, z - 0.6); this.interact({ id: `seat${r}${c}`, x, z, r: 1.4, label: "Watch the memories", kind: "sit", data: { yaw: 0, y: 0.6, anim: "sit", panel: "cinema" } }); }
    this.interact({ id: "cinemactl", x: 38, z: 53.8, r: 3.2, label: "Cinema controls", kind: "panel", data: { panel: "gallery" } });
    this.light("#ffc0d0", 18, 26, 38, 7, 60);
    this.mapItems.push({ x: 38, z: 62, label: "Memory Cinema", color: "#e8c4c8" });
    // arcade hall
    this.room(79, 62, 22, 18, 8, "n", "#c8b6ee", { floor: "#241a38" });
    this.label("ARCADE", 79, 6, 52.6, 9, 1.8, Math.PI, { bg: "#1a0f2a", fg: "#7ad0ff" });
    for (let i = 0; i < 6; i++) { const x = 71 + i * 3, c = ["#ff4fa0", "#4fa0ff", "#ffd24f", "#a04fff", "#4fffd0", "#ff9a4f"][i]; this.mesh(new THREE.BoxGeometry(1.8, 3, 1.4), this.std("#20142e"), x, 1.5, 69.5); this.mesh(new THREE.BoxGeometry(1.4, 1.1, 0.05), this.emissive(c, 1.4), x, 2, 68.78); this.box(x - 1, x + 1, 68.7, 70.3, 0, 3); }
    this.interact({ id: "arcademenu", x: 79, z: 66.5, r: 5, label: "Arcade games", kind: "panel", data: { panel: "games", tab: "Arcade" } });
    this.light("#9ad0ff", 18, 24, 79, 6, 62); this.mapItems.push({ x: 79, z: 62, label: "Arcade", color: "#7ad0ff" });
    // sports park
    const sports: [number, number, string, string, string][] = [
      [112, 50, "Basketball", "basketball2", "hoop"], [130, 50, "Football Penalties", "penalty", "goal"], [148, 50, "Badminton", "badminton", "net"], [166, 50, "Mini Golf", "golf", "flag"],
      [112, 74, "Bowling", "bowling", "pins"], [130, 74, "Obstacle Course", "obstacle", "hurdle"], [148, 74, "Kart Racing", "kart", "kart"], [166, 74, "Boat Racing", "boat", "boat"], [184, 50, "Fishing", "fishing", "fish"], [184, 74, "Puzzle Hunt", "riddle", "puzzle"],
    ];
    for (const [x, z, name, game, deco] of sports) this.station(x, z, name, game, deco);
    this.mapItems.push({ x: 148, z: 62, label: "Sports Park", color: "#7ad07a" });
    this.label("SPORTS PARK", 148, 5, 38, 12, 2, 0, {});
    // hide & seek flag
    this.interact({ id: "hideseek", x: 100, z: 40, r: 3, label: "Play Hide & Seek", kind: "hide" }); this.mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 6), this.std("#aaa"), 100, 1.6, 40); this.mesh(new THREE.PlaneGeometry(1.4, 0.9), this.emissive("#ff6fa0", 0.9), 100.7, 2.8, 40);
    for (let i = 0; i < 14; i++) { const x = 98 + this.R() * 100, z = 90 + this.R() * 4; this.tree(x, z, 1.1); }
    for (let i = 0; i < 16; i++) { const x = -190 + this.R() * 120, z = 62 + this.R() * 28; if (Math.hypot(x + 110, z - 62) < 14) continue; this.tree(x, z, 1); }
    this.mapItems.push({ x: -110, z: 62, label: "Rooftop Tower", color: "#9ad0ff" });
  }
  vizBars: THREE.Mesh[] = []; tiles: THREE.Mesh[] = []; clubLights: VLight[] = [];
  station(x: number, z: number, name: string, game: string, deco: string) {
    const pad = new THREE.Mesh(new THREE.CircleGeometry(6.5, 32), this.std("#b9d9a8", { roughness: 0.95 })); pad.rotation.x = -Math.PI / 2; pad.position.set(x, 0.06, z); this.scene.add(pad);
    const wood = this.std("#f4ecdc"), pink = this.std("#c94b6a");
    if (deco === "hoop") { this.mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.4, 8), pink, x, 1.7, z - 3); this.mesh(new THREE.BoxGeometry(1.8, 1.1, 0.08), wood, x, 3.3, z - 2.7); this.mesh(new THREE.TorusGeometry(0.4, 0.04, 8, 20), this.std("#ff7a3a"), x, 3.05, z - 2.2).rotation.x = Math.PI / 2; }
    else if (deco === "goal") { for (const s of [-1, 1]) this.mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.2, 8), wood, x + s * 2, 1.1, z - 3); this.mesh(new THREE.CylinderGeometry(0.07, 0.07, 4, 8), wood, x, 2.2, z - 3).rotation.z = Math.PI / 2; this.mesh(new THREE.SphereGeometry(0.3, 14, 10), this.std("#fff"), x, 0.3, z + 1); }
    else if (deco === "net") { this.mesh(new THREE.PlaneGeometry(5, 1.2), this.std("#fff", { transparent: true, opacity: 0.6, side: THREE.DoubleSide }), x, 1.5, z); for (const s of [-1, 1]) this.mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 6), wood, x + s * 2.5, 0.9, z); }
    else if (deco === "flag") { this.mesh(new THREE.CylinderGeometry(0.04, 0.04, 2, 6), wood, x + 2, 1, z - 2); this.mesh(new THREE.PlaneGeometry(0.8, 0.5), this.emissive("#ff6fa0", 0.8), x + 2.4, 1.8, z - 2); this.mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 12), this.std("#111"), x + 2, 0.08, z - 2); }
    else if (deco === "pins") { for (let r = 0; r < 4; r++) for (let c = 0; c <= r; c++) this.mesh(new THREE.CapsuleGeometry(0.1, 0.3, 4, 8), this.std("#fff"), x + (c - r / 2) * 0.35, 0.3, z - 3 - r * 0.3); this.mesh(new THREE.SphereGeometry(0.25, 12, 10), this.std("#7a1f3d"), x, 0.25, z + 1); }
    else if (deco === "hurdle") { for (let i = 0; i < 3; i++) { this.mesh(new THREE.BoxGeometry(2, 0.1, 0.1), pink, x - 2 + i * 2, 0.6, z - 1 + i); this.mesh(new THREE.BoxGeometry(0.1, 0.6, 0.1), wood, x - 3 + i * 2, 0.3, z - 1 + i); this.mesh(new THREE.BoxGeometry(0.1, 0.6, 0.1), wood, x - 1 + i * 2, 0.3, z - 1 + i); } }
    else if (deco === "kart") { this.mesh(new THREE.BoxGeometry(1.2, 0.4, 2), this.std("#ff4f6a"), x, 0.4, z); for (const [dx, dz] of [[-0.6, -0.7], [0.6, -0.7], [-0.6, 0.7], [0.6, 0.7]] as const) this.mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.2, 10), this.std("#111"), x + dx, 0.25, z + dz).rotation.z = Math.PI / 2; }
    else if (deco === "boat") { this.mesh(new THREE.BoxGeometry(1.4, 0.5, 3), this.std("#4fa0ff"), x, 0.5, z); this.mesh(new THREE.ConeGeometry(0.7, 1.2, 4), this.std("#4fa0ff"), x, 0.5, z - 2).rotation.set(-Math.PI / 2, 0, Math.PI / 4); }
    else if (deco === "fish") { this.mesh(new THREE.CylinderGeometry(0.05, 0.05, 3, 6), wood, x - 1, 1.5, z).rotation.z = 0.6; this.mesh(new THREE.CylinderGeometry(2.8, 2.8, 0.2, 24), new THREE.MeshPhysicalMaterial({ color: "#4a9bd8", roughness: 0.05, clearcoat: 1 }), x, 0.1, z - 2); }
    else this.mesh(new THREE.BoxGeometry(1.4, 1.4, 0.2), this.emissive("#ffd27a", 0.7), x, 1.2, z - 2);
    this.label(name, x, 3.9, z + 3.3, 4.6, 0.9, 0, { font: "600 38px Georgia" }); this.mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 6), wood, x - 2.4, 1.7, z + 3.3);
    this.interact({ id: `st-${game}`, x, z: z + 2, r: 3.6, label: `Play ${name}`, kind: "game", data: { game } });
  }

  // ---------- rooftop tower ----------
  buildTower() {
    const cx = -110, cz = 62, w = 18, d = 18;
    this.room(cx, cz, w, d, ROOF_Y, "n", "#c9d4ea", { floor: "#3a2c44", doorW: 4 });
    this.label("THE ROOFTOP", cx, 6.2, cz - d / 2 - 0.35, 10, 1.8, Math.PI, {});
    // elevator in lobby
    this.mesh(new THREE.BoxGeometry(3, 3.6, 0.3), this.std("#cfcfd8", { metalness: 0.8, roughness: 0.25 }), cx, 1.8, cz + 8.5);
    this.mesh(new THREE.BoxGeometry(0.1, 0.3, 0.05), this.emissive("#7affb0", 2), cx + 2.2, 2.2, cz + 8.3);
    this.interact({ id: "elevup", x: cx, z: cz + 6.8, r: 3, label: "Take the elevator to the rooftop", kind: "teleport", data: { to: [cx, ROOF_Y + 0.15, cz - 2], yaw: Math.PI } });
    this.light("#fff0d8", 14, 16, cx, 4.5, cz);
    // roof deck
    this.floors.push({ minx: cx - w / 2, maxx: cx + w / 2, minz: cz - d / 2, maxz: cz + d / 2, y: ROOF_Y + 0.5 });
    this.mesh(new THREE.BoxGeometry(w + 0.8, 0.5, d + 0.8), this.std("#8a6a5a", { roughness: 0.6 }), cx, ROOF_Y + 0.25, cz);
    const rail = this.std("#d9d9e4", { metalness: 0.8, roughness: 0.2 });
    for (const [x, z, ww, dd] of [[cx, cz - d / 2, w, 0.12], [cx, cz + d / 2, w, 0.12], [cx - w / 2, cz, 0.12, d], [cx + w / 2, cz, 0.12, d]] as const) { this.mesh(new THREE.BoxGeometry(ww, 1.2, dd), new THREE.MeshPhysicalMaterial({ color: "#cfe3ff", transparent: true, opacity: 0.25, roughness: 0.05 }), x, ROOF_Y + 1.1, z, undefined, false); this.mesh(new THREE.BoxGeometry(ww + (ww > 1 ? 0 : 0), 0.1, dd), rail, x, ROOF_Y + 1.7, z, undefined, false); this.box(x - ww / 2 - 0.2, x + ww / 2 + 0.2, z - dd / 2 - 0.2, z + dd / 2 + 0.2, ROOF_Y, ROOF_Y + 2); }
    for (const [x, z, y] of [[cx - 5, cz - 3, Math.PI], [cx + 1, cz - 3, Math.PI]] as const) { this.mesh(new THREE.BoxGeometry(3, 0.6, 1.2), this.std("#7a1f3d", { roughness: 0.9 }), x, ROOF_Y + 0.8, z).rotation.y = y; this.mesh(new THREE.BoxGeometry(3, 1, 0.3), this.std("#7a1f3d", { roughness: 0.9 }), x, ROOF_Y + 1.2, z - 0.55); this.interact({ id: `roofsofa${x}`, x, z: z + 0.2, r: 2, label: "Sit and enjoy the view", kind: "sit", data: { yaw: 0, y: ROOF_Y + 0.95, anim: "sit" } }); }
    // string lights
    const pts: THREE.Vector3[] = []; for (let i = 0; i <= 20; i++) { const u = i / 20; pts.push(new THREE.Vector3(cx - 8.5 + u * 17, ROOF_Y + 3.6 - Math.sin(u * Math.PI * 4) * 0.35 - 0.6 * Math.sin(u * Math.PI), cz + 7)); }
    this.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: "#222" })));
    pts.forEach((p, i) => { const s = glowSprite(i % 2 ? "#ffd27a" : "#ff9ac0", 1.5); s.position.copy(p); this.scene.add(s); this.nightSprites.push({ s, base: 0.9 }); });
    for (const x of [cx - 8.5, cx + 8.5]) this.mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 6), this.std("#222"), x, ROOF_Y + 2.3, cz + 7);
    // telescope
    const tp = new THREE.Group(); tp.position.set(cx + 5, ROOF_Y + 0.5, cz + 4); this.scene.add(tp);
    this.mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 6), this.std("#222"), 0, 0.65, 0, tp); const tube = this.mesh(new THREE.CylinderGeometry(0.16, 0.12, 1.4, 12), this.std("#d9b36a", { metalness: 0.8, roughness: 0.3 }), 0, 1.4, 0, tp); tube.rotation.z = Math.PI / 2.6;
    this.interact({ id: "telescope", x: cx + 5, y: ROOF_Y + 0.5, z: cz + 3, r: 2.4, label: "Look through the telescope", kind: "telescope" });
    // secret ladder to observation deck
    this.interact({ id: "ladder", x: cx + 8, y: ROOF_Y + 0.5, z: cz + 8, r: 1.8, label: "Climb the service ladder", kind: "teleport", data: { to: [cx, 53, cz], yaw: Math.PI } });
    this.mesh(new THREE.BoxGeometry(0.3, 3, 0.1), rail, cx + 8.6, ROOF_Y + 2, cz + 8.5, undefined, false);
    // observation deck
    this.mesh(new THREE.CylinderGeometry(4, 4, 0.4, 24), this.std("#d9c4a8"), cx, 52.8, cz); this.floors.push({ minx: cx - 3.6, maxx: cx + 3.6, minz: cz - 3.6, maxz: cz + 3.6, y: 53.0 });
    this.interact({ id: "ladderdown", x: cx, y: 53, z: cz + 2, r: 2, label: "Climb back down", kind: "teleport", data: { to: [cx + 7, ROOF_Y + 0.65, cz + 6], yaw: 0 } });
    this.label("SECRET OBSERVATION DECK", cx, 55, cz - 3.4, 6, 1, 0, {}); this.light("#ffe0b0", 10, 14, cx, 56, cz);
    this.mesh(new THREE.CylinderGeometry(0.4, 0.4, 19, 8), this.std("#cfcfd8"), cx, 43, cz);
    // skyline towers
    const R = this.R; const cols = ["#e8c4c8", "#c9d4ea", "#e3d9f1", "#f4ecdc"];
    for (let i = 0; i < 22; i++) { const x = -230 + R() * 460, z = 110 + R() * 90; this.building(x, z, 10 + R() * 12, 10 + R() * 10, 20 + R() * 50, cols[i % 4]); }
    for (let i = 0; i < 14; i++) { const x = -230 + R() * 460, z = -230 - R() * 60; this.building(x, z, 12 + R() * 12, 12 + R() * 10, 20 + R() * 40, cols[i % 4]); }
    for (let i = 0; i < 12; i++) { const z = -200 + R() * 400; this.building(-250 - R() * 40, z, 14, 14, 15 + R() * 40, cols[i % 4]); this.building(250 + R() * 40, z, 14, 14, 15 + R() * 40, cols[(i + 1) % 4]); }
  }

  // ---------- secrets ----------
  buildSecrets() {
    // Hidden photograph room (270,-270)
    this.secretRoom(270, -270, "#3a1530", "HIDDEN PHOTOGRAPH ROOM", "#ff9ac0", true);
    this.interact({ id: "portal-photo", x: 38, z: 77, r: 2.4, label: "A faint glow behind the cinema… step through", kind: "teleport", data: { to: [270, 0.2, -262], yaw: Math.PI }, hidden: false });
    this.portalMesh(38, 77, "#ff9ac0");
    this.interact({ id: "portal-photo-back", x: 270, z: -255, r: 2.4, label: "Return to the city", kind: "teleport", data: { to: [38, 0.2, 80], yaw: 0 } }); this.portalMesh(270, -255, "#ff9ac0");
    // Secret arcade (-270,270)
    this.secretRoom(-270, 270, "#1a1038", "SECRET ARCADE", "#7ad0ff", false);
    this.interact({ id: "portal-arcade", x: 3, z: 77, r: 2.4, label: "A neon door behind the club… open it", kind: "teleport", data: { to: [-270, 0.2, 262], yaw: Math.PI } }); this.portalMesh(3, 77, "#7ad0ff");
    this.interact({ id: "portal-arcade-back", x: -270, z: 285, r: 2.4, label: "Return to the city", kind: "teleport", data: { to: [3, 0.2, 80], yaw: 0 } }); this.portalMesh(-270, 285, "#7ad0ff");
    this.interact({ id: "secret-arcade-games", x: -270, z: 275, r: 4, label: "Secret arcade games", kind: "panel", data: { panel: "games", tab: "Arcade" } });
  }
  portalMesh(x: number, z: number, c: string) {
    const m = this.mesh(new THREE.TorusGeometry(1.4, 0.12, 10, 32), this.emissive(c, 2.2), x, 1.8, z, undefined, false); m.userData.keep = true; this.glow(c, 7, x, 1.8, z); this.mesh(new THREE.CircleGeometry(1.3, 24), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.25, side: THREE.DoubleSide }), x, 1.8, z, undefined, false);
    this.anim.push((t) => { m.rotation.z = t * 0.8; m.scale.setScalar(1 + Math.sin(t * 3) * 0.04); });
  }
  secretRoom(cx: number, cz: number, color: string, title: string, accent: string, frames: boolean) {
    const g = new THREE.Group(); g.position.set(cx, 0, cz); this.scene.add(g);
    this.mesh(new THREE.BoxGeometry(30, 0.3, 30), this.std("#1d1022", { roughness: 0.3, metalness: 0.3 }), 0, 0, 0, g, false);
    this.mesh(new THREE.BoxGeometry(30, 12, 30), new THREE.MeshStandardMaterial({ color, side: THREE.BackSide, roughness: 0.9 }), 0, 6, 0, g, false);
    this.box(cx - 15.5, cx - 15, cz - 15, cz + 15, 0, 12); this.box(cx + 15, cx + 15.5, cz - 15, cz + 15, 0, 12); this.box(cx - 15, cx + 15, cz - 15.5, cz - 15, 0, 12); this.box(cx - 15, cx + 15, cz + 15, cz + 15.5, 0, 12);
    const l = this.light(accent, 40, 40, cx, 8, cz); void l;
    this.label(title, cx, 7, cz - 14.8, 12, 2, 0, {});
    for (let i = 0; i < 40; i++) { const s = glowSprite(accent, 0.8 + Math.random() * 0.8); s.position.set((Math.random() - 0.5) * 28, 1 + Math.random() * 9, (Math.random() - 0.5) * 28); g.add(s); }
    if (frames) for (let i = 0; i < 6; i++) {
      const fr = new THREE.Group(); const side = i < 3 ? -1 : 1; fr.position.set(side * 14.6, 3.4, -9 + (i % 3) * 9); fr.rotation.y = -side * Math.PI / 2; this.scene.add(fr); fr.position.add(new THREE.Vector3(cx, 0, cz));
      this.mesh(new THREE.BoxGeometry(4.2, 3.2, 0.14), this.emissive("#ffd98a", 1.1), 0, 0, 0, fr, false);
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: "#2a1830", toneMapped: false })); pic.position.z = 0.09; pic.scale.set(3.8, 2.8, 1); fr.add(pic);
      (fr as unknown as { pic: THREE.Mesh }).pic = pic; fr.userData = { max: [3.8, 2.8] }; this.frames.push(fr);
    }
  }

  // ---------- backdrop ----------
  buildBackdrop() {
    const m = this.std("#9aa6c8", { roughness: 1, fog: true } as THREE.MeshStandardMaterialParameters);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; const r = 520 + (i % 3) * 40; const h = 60 + (i * 37 % 80); const c = new THREE.Mesh(new THREE.ConeGeometry(70 + (i * 13 % 50), h, 6), m); c.position.set(Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r); this.scene.add(c); }
  }

  // ---------- pickups ----------
  buildPickups() {
    for (const [id, x, y, z] of STAR_POS) {
      const g = new THREE.Group(); g.position.set(x, y, z); this.scene.add(g);
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), this.emissive("#ffd24a", 2)); g.add(star); this.glow("#ffd98a", 4, 0, 0, 0, g); g.userData.id = id; this.starMeshes[id] = g;
      this.anim.push((t) => { g.rotation.y = t * 1.6; g.position.y = y + Math.sin(t * 2 + x) * 0.15; });
    }
    for (const [id, x, z] of GIFT_POS) {
      const g = new THREE.Group(); g.position.set(x, 0, z); this.scene.add(g);
      this.mesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), this.std("#c94b6a", { roughness: 0.4 }), 0, 0.35, 0, g); this.mesh(new THREE.BoxGeometry(0.95, 0.12, 0.2), this.std("#ffd98a", { metalness: 0.6 }), 0, 0.5, 0, g); this.mesh(new THREE.BoxGeometry(0.2, 0.12, 0.95), this.std("#ffd98a", { metalness: 0.6 }), 0, 0.5, 0, g);
      this.mesh(new THREE.SphereGeometry(0.16, 8, 6), this.std("#ffd98a", { metalness: 0.6 }), 0, 0.82, 0, g); this.glow("#ff9ac0", 3, 0, 0.7, 0, g); this.giftMeshes[id] = g;
      this.interact({ id, x, z, r: 2, label: "Open the mystery gift", kind: "gift" });
    }
    for (const [id, x, y, z, text] of SECRET_POS) {
      const note = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), this.emissive("#fff3c8", 0.9)); note.position.set(x, y + 1.1, z); this.scene.add(note); this.glow("#fff3c8", 2.6, x, y + 1.1, z);
      this.anim.push((t) => { note.rotation.y = t * 0.9; });
      this.interact({ id, x, y, z, r: 2.2, label: "Read the glowing note", kind: "secret", data: { text } });
    }
  }

  /** merge static meshes that share a material into spatial chunks (fewer draw calls) */
  mergeStatic() {
    const groups = new Map<string, THREE.Mesh[]>();
    this.scene.updateMatrixWorld(true);
    const cands: THREE.Mesh[] = []; this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.parent && (m.parent === this.scene || m.parent.userData.static)) cands.push(m); });
    for (const m of cands) {
      if ((m as THREE.InstancedMesh).isInstancedMesh || m.userData.keep || Array.isArray(m.material)) continue;
      const mat = m.material as THREE.Material; if (mat.transparent) continue; const g = m.geometry; if (!g.attributes.uv || !g.attributes.normal) continue;
      const p = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld); const key = `${mat.uuid}|${m.castShadow ? 1 : 0}|${Math.floor(p.x / 90)}|${Math.floor(p.z / 90)}`;
      let l = groups.get(key); if (!l) groups.set(key, (l = [])); l.push(m);
    }
    for (const list of groups.values()) {
      if (list.length < 3) continue;
      const geos = list.map((m) => { const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(m.matrixWorld); for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") g.deleteAttribute(k); return g; });
      const merged = mergeGeometries(geos, false); if (!merged) continue;
      const mm = new THREE.Mesh(merged, list[0].material); mm.castShadow = list[0].castShadow; mm.receiveShadow = true; mm.userData.merged = true;
      for (const m of list) { m.parent?.remove(m); m.geometry.dispose(); } geos.forEach((g) => g.dispose()); this.scene.add(mm);
    }
  }

  /** build instanced trees & flowers (call once after construction) */
  finalizeInstances(wind: { value: number }) {
    const n = this.treeSpots.length; const R = rng(21);
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.3, 3, 7), this.std("#6b4a36"), n); trunk.castShadow = true;
    const fol = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85 });
    fol.onBeforeCompile = (sh) => { sh.uniforms.uWind = wind; sh.vertexShader = "uniform float uWind;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vec4 wp = instanceMatrix * vec4(position,1.0); transformed.x += sin(uWind*1.4 + wp.x*0.2 + wp.z*0.3) * 0.08 * (position.y+1.5); transformed.z += cos(uWind*1.1 + wp.z*0.25) * 0.06 * (position.y+1.5);"); };
    this.treeMat = fol;
    const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.6, 1), fol, n * 2); crown.castShadow = true;
    const crown2 = crown; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    const greens = ["#4f9a52", "#5fb05a", "#3f8a4e", "#7bc26a", "#e9a0b8"]; let ci = 0;
    this.treeSpots.forEach(([x, z, sc], i) => {
      const hh = this.hillHeight(x, z);
      m4.compose(p.set(x, 1.5 * sc + hh, z), q.identity(), s.set(sc, sc, sc)); trunk.setMatrixAt(i, m4);
      for (let k = 0; k < 2; k++) { const col = new THREE.Color(greens[Math.floor(R() * (R() < 0.06 ? 5 : 4))]); m4.compose(p.set(x + (k ? 0.5 : -0.2) * sc, (3.6 + k * 1.1) * sc + hh, z + (k ? -0.3 : 0.2) * sc), q.identity(), s.set(sc * (k ? 0.8 : 1.1), sc * (k ? 0.8 : 0.95), sc * (k ? 0.8 : 1.1))); crown2.setMatrixAt(ci, m4); crown2.setColorAt(ci, col); ci++; }
      this.box(x - 0.4 * sc, x + 0.4 * sc, z - 0.4 * sc, z + 0.4 * sc, 0, 4);
    });
    this.scene.add(trunk, crown2);
    const fn = this.flowerSpots.length; const fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 6, 5), new THREE.MeshStandardMaterial({ roughness: 0.6 }), fn);
    this.flowerSpots.forEach(([x, z, c], i) => { m4.compose(p.set(x, 0.18, z), q.identity(), s.set(1, 1, 1)); fl.setMatrixAt(i, m4); fl.setColorAt(i, new THREE.Color(c)); }); this.scene.add(fl);
    const st = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 3), this.std("#3f8a4e"), fn); this.flowerSpots.forEach(([x, z], i) => { m4.compose(p.set(x, 0.08, z), q.identity(), s.set(1, 1, 1)); st.setMatrixAt(i, m4); }); this.scene.add(st);
  }

  // ---------- queries ----------
  height(x: number, z: number, py: number): number {
    let h = Math.max(this.bridgeH(x, z), this.hillHeight(x, z));
    for (const f of this.floors) if (x > f.minx && x < f.maxx && z > f.minz && z < f.maxz && py >= f.y - 0.8) h = Math.max(h, f.y);
    return h;
  }
  inLake(x: number, z: number) { return ((x + 140) / 26) ** 2 + ((z + 5) / 18) ** 2 < 1 && Math.abs(x + 140) > 2.6; }
  /** resolve circle vs boxes; returns adjusted position */
  collide(p: THREE.Vector3, r: number) {
    for (const b of this.boxes) {
      if (!b.active || p.y > b.y1 - 0.3 || p.y + 1.7 < b.y0) continue;
      const cx = Math.max(b.minx, Math.min(p.x, b.maxx)), cz = Math.max(b.minz, Math.min(p.z, b.maxz));
      const dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-6) { const d = Math.sqrt(d2); p.x = cx + (dx / d) * r; p.z = cz + (dz / d) * r; }
        else { const l = p.x - b.minx, rr = b.maxx - p.x, t = p.z - b.minz, bo = b.maxz - p.z; const m = Math.min(l, rr, t, bo); if (m === l) p.x = b.minx - r; else if (m === rr) p.x = b.maxx + r; else if (m === t) p.z = b.minz - r; else p.z = b.maxz + r; }
      }
    }
    if (p.y < 1.2 && this.inLake(p.x, p.z)) { // push out of the lake
      const nx = (p.x + 140) / 26, nz = (p.z + 5) / 18; const len = Math.hypot(nx, nz) || 1; p.x = -140 + (nx / len) * 26.4; p.z = -5 + (nz / len) * 18.4;
    }
    p.x = Math.max(-this.boundsR, Math.min(this.boundsR, p.x)); p.z = Math.max(-this.boundsR, Math.min(this.boundsR, p.z));
  }
  zoneAt(x: number, z: number): string {
    if (z < -62 && Math.abs(x) < 62) return "square";
    if (x < -66 && z < 36 && z > -70) return "park";
    if (x > 66 && z < 28 && z > -64) return "fun";
    if (z > 36 && z < 90 && x > -50 && x < 18) return "club";
    if (z > 36 && z < 90 && x > 18 && x < 52) return "cinema";
    if (z > 36 && z < 90 && x > -62 && x < -50) return "lounge";
    if (z > 36 && z < 90 && x > 65 && x < 200) return "sports";
    if (z > 36 && z < 90 && x < -65) return "tower";
    return "city";
  }
}

export interface Env { night: number; weather: number; festive: number; beat: number; levels: Uint8Array; dance: boolean; clubOn: boolean }

void lerp;
