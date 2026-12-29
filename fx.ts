import * as THREE from "three";
import { Character } from "./character";
import { glowTex, canvasTex, rng } from "./util";
import { World } from "./world";
import { Appearance, DEFAULT_APP } from "@/shared/common";
import { audio } from "./audio";

export class Fireworks {
  readonly max = 7000;
  pos = new Float32Array(this.max * 3); vel = new Float32Array(this.max * 3); col = new Float32Array(this.max * 3); life = new Float32Array(this.max); maxLife = new Float32Array(this.max); base = new Float32Array(this.max * 3); grav = new Float32Array(this.max);
  head = 0; points: THREE.Points; geo = new THREE.BufferGeometry();
  rockets: { p: THREE.Vector3; v: THREE.Vector3; color: THREE.Color; kind: string; t: number; scale: number; fuse: number }[] = [];
  flash = 0; soundBudget = 0; camPos = new THREE.Vector3();
  constructor(scene: THREE.Scene) {
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(this.geo, new THREE.PointsMaterial({ size: 1.1, map: glowTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false }));
    this.points.frustumCulled = false; scene.add(this.points);
    for (let i = 0; i < this.max; i++) this.pos[i * 3 + 1] = -999;
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, c: THREE.Color, life: number, g = 9) {
    const i = this.head; this.head = (this.head + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.base[i * 3] = c.r; this.base[i * 3 + 1] = c.g; this.base[i * 3 + 2] = c.b; this.life[i] = life; this.maxLife[i] = life; this.grav[i] = g;
  }
  launch(x: number, z: number, h: number, color: string, kind: string, scale = 1) {
    const c = new THREE.Color(color);
    this.rockets.push({ p: new THREE.Vector3(x, 0.5, z), v: new THREE.Vector3((Math.random() - 0.5) * 3, h / 2.2, (Math.random() - 0.5) * 3), color: c, kind, t: 0, scale, fuse: 2.2 });
  }
  burst(p: THREE.Vector3, c: THREE.Color, kind: string, s: number) {
    this.flash = Math.min(1.4, this.flash + 0.5 * Math.min(1, s));
    const n = Math.floor(260 * Math.min(1.4, s)); const sp = 16 * s; const c2 = c.clone().offsetHSL(0.08, 0, 0.1);
    if (kind === "flower") {
      const petals = 5 + Math.floor(Math.random() * 3); const rotA = Math.random() * 6.28; const tilt = (Math.random() - 0.5) * 0.9;
      for (let i = 0; i < n * 1.4; i++) { const th = Math.random() * Math.PI * 2; const r = Math.abs(Math.cos(petals * th / 2)) * 0.75 + 0.25; const x = Math.cos(th + rotA) * r, y = Math.sin(th + rotA) * r; this.emit(p.x, p.y, p.z, x * sp * 0.7, y * sp * 0.7 * Math.cos(tilt) + 0.0, y * sp * 0.7 * Math.sin(tilt), Math.random() < 0.3 ? c2 : c, 2.4 + Math.random() * 0.8, 3); }
      for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28; this.emit(p.x, p.y, p.z, Math.cos(a) * sp * 0.15, Math.sin(a) * sp * 0.15, 0, new THREE.Color("#ffe9a0"), 2, 3); }
    } else if (kind === "ring") {
      const tilt = Math.random() * 1.2; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; this.emit(p.x, p.y, p.z, Math.cos(a) * sp * 0.8, Math.sin(a) * sp * 0.8 * Math.cos(tilt), Math.sin(a) * sp * 0.8 * Math.sin(tilt), c, 2.6, 4); }
    } else if (kind === "willow") {
      for (let i = 0; i < n * 1.2; i++) { const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(sp * (0.35 + Math.random() * 0.45)); this.emit(p.x, p.y, p.z, v.x, v.y, v.z, new THREE.Color("#ffcf6a"), 3.4 + Math.random(), 4.5); }
    } else if (kind === "heart") {
      for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); this.emit(p.x, p.y, p.z, x * sp * 0.05, y * sp * 0.05, 0, new THREE.Color("#ff6fa0"), 2.6, 3); }
    } else {
      for (let i = 0; i < n; i++) { const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(sp * (0.5 + Math.random() * 0.5)); this.emit(p.x, p.y, p.z, v.x, v.y, v.z, Math.random() < 0.25 ? c2 : c, 2 + Math.random() * 0.9, 6); }
    }
    const d = p.distanceTo(this.camPos);
    if (this.soundBudget > 0) { this.soundBudget--; setTimeout(() => { audio.sfx(Math.random() < 0.5 ? "boom" : "pop"); if (Math.random() < 0.6) audio.sfx("crackle"); }, Math.min(2200, d * 4)); }
  }
  update(dt: number) {
    this.flash *= Math.pow(0.02, dt); this.soundBudget = Math.min(2, this.soundBudget + dt * 2.2);
    for (let r = this.rockets.length - 1; r >= 0; r--) {
      const k = this.rockets[r]; k.t += dt; k.v.y -= 2.5 * dt; k.p.addScaledVector(k.v, dt);
      for (let i = 0; i < 3; i++) this.emit(k.p.x, k.p.y, k.p.z, (Math.random() - 0.5) * 1.2, -2 - Math.random() * 2, (Math.random() - 0.5) * 1.2, new THREE.Color("#ffd9a0"), 0.6 + Math.random() * 0.5, 2);
      if (k.t > k.fuse || k.v.y < 2) { this.burst(k.p, k.color, k.kind, k.scale); this.rockets.splice(r, 1); }
    }
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.col[i * 3] = this.col[i * 3 + 1] = this.col[i * 3 + 2] = 0; continue; }
      this.life[i] -= dt; const l = Math.max(0, this.life[i] / this.maxLife[i]);
      const dr = Math.pow(0.4, dt);
      this.vel[i * 3] *= dr; this.vel[i * 3 + 2] *= dr; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * dr - this.grav[i] * dt * 0.35;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const f = l * l * (0.6 + 0.4 * Math.sin(this.life[i] * 40 + i)); this.col[i * 3] = this.base[i * 3] * f * 1.6; this.col[i * 3 + 1] = this.base[i * 3 + 1] * f * 1.6; this.col[i * 3 + 2] = this.base[i * 3 + 2] * f * 1.6;
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
  }
  get active() { return this.rockets.length > 0; }
}

/** Falling confetti or petals around a moving centre */
export class Falling {
  mesh: THREE.InstancedMesh; n: number; st: Float32Array; level = 0; center = new THREE.Vector3();
  constructor(scene: THREE.Scene, n: number, petals: boolean) {
    this.n = n; const g = petals ? new THREE.CircleGeometry(0.12, 6) : new THREE.PlaneGeometry(0.16, 0.09);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), n); this.mesh.frustumCulled = false; this.mesh.count = 0;
    const cols = petals ? ["#ffb3c9", "#ffd9e4", "#ffffff", "#ff8fb4", "#e8c4ff"] : ["#ffd98a", "#ff6fa0", "#b79cff", "#6fb4ff", "#f2f2f8", "#ffd24a"];
    for (let i = 0; i < n; i++) this.mesh.setColorAt(i, new THREE.Color(cols[i % cols.length]));
    this.st = new Float32Array(n * 6); for (let i = 0; i < n; i++) { this.st[i * 6] = (Math.random() - 0.5) * 70; this.st[i * 6 + 1] = Math.random() * 30; this.st[i * 6 + 2] = (Math.random() - 0.5) * 70; this.st[i * 6 + 3] = Math.random() * 6; this.st[i * 6 + 4] = 0.6 + Math.random() * 1.0; this.st[i * 6 + 5] = Math.random() * 6; }
    scene.add(this.mesh);
  }
  update(dt: number, t: number, level: number) {
    this.level += (level - this.level) * Math.min(1, dt * 0.8);
    const cnt = Math.floor(this.n * this.level); this.mesh.count = cnt; if (cnt === 0) return;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    for (let i = 0; i < cnt; i++) {
      const o = i * 6; this.st[o + 1] -= this.st[o + 4] * dt; if (this.st[o + 1] < 0) { this.st[o + 1] = 26 + Math.random() * 6; this.st[o] = (Math.random() - 0.5) * 70; this.st[o + 2] = (Math.random() - 0.5) * 70; }
      p.set(this.center.x + this.st[o] + Math.sin(t * 0.8 + this.st[o + 3]) * 1.5, this.st[o + 1], this.center.z + this.st[o + 2] + Math.cos(t * 0.7 + this.st[o + 5]) * 1.5);
      e.set(t * 2 + this.st[o + 3], t * 1.5 + this.st[o + 5], 0); q.setFromEuler(e); m.compose(p, q, s); this.mesh.setMatrixAt(i, m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class Rain {
  lines: THREE.LineSegments; pos: Float32Array; n = 1400; level = 0;
  constructor(scene: THREE.Scene) {
    this.pos = new Float32Array(this.n * 6);
    for (let i = 0; i < this.n; i++) { const x = (Math.random() - 0.5) * 50, y = Math.random() * 25, z = (Math.random() - 0.5) * 50; this.pos.set([x, y, z, x, y - 0.6, z], i * 6); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: "#bcd4ee", transparent: true, opacity: 0.35 })); this.lines.frustumCulled = false; this.lines.visible = false; scene.add(this.lines);
  }
  update(dt: number, cam: THREE.Vector3, level: number) {
    this.level += (level - this.level) * Math.min(1, dt); this.lines.visible = this.level > 0.05; if (!this.lines.visible) return;
    (this.lines.material as THREE.LineBasicMaterial).opacity = 0.35 * this.level;
    for (let i = 0; i < this.n; i++) { const o = i * 6; this.pos[o + 1] -= 28 * dt; this.pos[o + 4] = this.pos[o + 1] - 0.7; if (this.pos[o + 1] < -1) { const x = (Math.random() - 0.5) * 50, z = (Math.random() - 0.5) * 50; this.pos[o] = this.pos[o + 3] = x; this.pos[o + 2] = this.pos[o + 5] = z; this.pos[o + 1] = 22; } }
    this.lines.position.set(Math.round(cam.x), Math.max(0, cam.y - 8), Math.round(cam.z));
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}

export class Sky {
  mesh: THREE.Mesh; uniforms: Record<string, { value: unknown }>; stars: THREE.Points; sun: THREE.Sprite; moon: THREE.Sprite; clouds: THREE.Sprite[] = [];
  constructor(scene: THREE.Scene) {
    this.uniforms = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, glow: { value: 1 } };
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.uniforms as never,
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: "varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform float glow; void main(){ float h = clamp(vP.y,-0.1,1.0); vec3 c = mix(hor, mid, smoothstep(0.0,0.25,h)); c = mix(c, top, smoothstep(0.2,0.9,h)); float s = max(dot(normalize(vP), normalize(sunDir)),0.0); c += sunCol * (pow(s,8.0)*0.35 + pow(s,200.0)*1.5) * glow; gl_FragColor = vec4(c,1.0); }" }));
    this.mesh.renderOrder = -10; scene.add(this.mesh);
    const n = 1400; const p = new Float32Array(n * 3); const r = rng(5);
    for (let i = 0; i < n; i++) { const th = r() * Math.PI * 2, ph = Math.acos(r() * 0.98); p[i * 3] = 800 * Math.sin(ph) * Math.cos(th); p[i * 3 + 1] = 800 * Math.cos(ph); p[i * 3 + 2] = 800 * Math.sin(ph) * Math.sin(th); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 3, map: glowTex(), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, color: "#ffffff" })); scene.add(this.stars);
    this.sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#fff2c8", fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.sun.scale.setScalar(120); scene.add(this.sun);
    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(128, 128, (c) => { const g2 = c.createRadialGradient(64, 64, 20, 64, 64, 64); g2.addColorStop(0, "rgba(255,255,240,1)"); g2.addColorStop(0.42, "rgba(255,255,240,1)"); g2.addColorStop(0.5, "rgba(200,220,255,0.35)"); g2.addColorStop(1, "rgba(200,220,255,0)"); c.fillStyle = g2; c.fillRect(0, 0, 128, 128); c.fillStyle = "rgba(180,190,210,0.5)"; for (const [x, y, rr] of [[52, 54, 7], [72, 70, 5], [60, 76, 4]]) { c.beginPath(); c.arc(x, y, rr, 0, 7); c.fill(); } }), fog: false, transparent: true, depthWrite: false })); this.moon.scale.setScalar(70); scene.add(this.moon);
    const ct = canvasTex(128, 64, (c) => { for (let i = 0; i < 9; i++) { const g2 = c.createRadialGradient(20 + i * 11, 34 + Math.sin(i) * 6, 2, 20 + i * 11, 34 + Math.sin(i) * 6, 22); g2.addColorStop(0, "rgba(255,255,255,0.9)"); g2.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g2; c.fillRect(0, 0, 128, 64); } });
    for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct, transparent: true, opacity: 0.8, depthWrite: false, fog: false })); const a = r() * Math.PI * 2, d = 150 + r() * 450; s.position.set(Math.cos(a) * d, 90 + r() * 90, Math.sin(a) * d); s.scale.set(160 + r() * 140, 70 + r() * 40, 1); scene.add(s); this.clouds.push(s); }
  }
}

/** Traffic along the 4 ring roads */
export class Traffic {
  cars: { g: THREE.Group; axis: "x" | "z"; fixed: number; dir: number; t: number; speed: number; v: number; lights: THREE.Sprite[] }[] = [];
  constructor(w: World) {
    const lanes: [("x" | "z"), number, number][] = [["x", 28, 1], ["x", 32, -1], ["x", -62, 1], ["x", -58, -1], ["z", -62, 1], ["z", -58, -1], ["z", 58, 1], ["z", 62, -1]];
    const cols = ["#e9a8bd", "#b7a6e6", "#f4ecdc", "#7f8fc4", "#d9b36a", "#7a1f3d", "#9ad0ff", "#ffb08a"]; const r = rng(31);
    lanes.forEach(([axis, fixed, dir], i) => { for (let k = 0; k < 2; k++) {
      const g = new THREE.Group(); const body = new THREE.MeshPhysicalMaterial({ color: cols[(i + k * 3) % 8], roughness: 0.25, metalness: 0.4, clearcoat: 1 });
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.7, 4.2), body); b.position.y = 0.75; b.castShadow = true; g.add(b);
      const c = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.6, 2.2), new THREE.MeshPhysicalMaterial({ color: "#1d2438", roughness: 0.05, metalness: 0.6 })); c.position.set(0, 1.35, -0.2); g.add(c);
      for (const [x, z] of [[-0.9, 1.3], [0.9, 1.3], [-0.9, -1.3], [0.9, -1.3]]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12), new THREE.MeshStandardMaterial({ color: "#151515" })); wh.rotation.z = Math.PI / 2; wh.position.set(x, 0.38, z); g.add(wh); }
      const lights: THREE.Sprite[] = []; for (const x of [-0.6, 0.6]) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#fff0c0", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); s.scale.setScalar(2.2); s.position.set(x, 0.8, 2.2); g.add(s); lights.push(s); }
      w.scene.add(g); this.cars.push({ g, axis, fixed, dir, t: r() * 400 - 200 + k * 200, speed: 8 + r() * 4, v: 0, lights }); } });
  }
  update(dt: number, player: THREE.Vector3, night: number) {
    for (const c of this.cars) {
      const along = c.axis === "x" ? player.x : player.z, lat = c.axis === "x" ? player.z : player.x;
      const ahead = (along - c.t) * c.dir; const block = Math.abs(lat - c.fixed) < 3 && ahead > 0 && ahead < 10 && player.y < 2;
      c.v += ((block ? 0 : c.speed) - c.v) * Math.min(1, dt * (block ? 4 : 1.2)); c.t += c.dir * c.v * dt; if (c.t > 240) c.t = -240; if (c.t < -240) c.t = 240;
      if (c.axis === "x") { c.g.position.set(c.t, 0, c.fixed); c.g.rotation.y = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2; } else { c.g.position.set(c.fixed, 0, c.t); c.g.rotation.y = c.dir > 0 ? 0 : Math.PI; }
      c.lights.forEach((l) => { (l.material as THREE.SpriteMaterial).opacity = night * 0.9; });
    }
  }
}

export class Crowd {
  npcs: { ch: Character; wp: THREE.Vector3[]; i: number; wait: number; speed: number }[] = [];
  constructor(scene: THREE.Scene) {
    const r = rng(99); const skins = ["#f0c4a0", "#d9a07c", "#b87a5a", "#8d5a3c", "#e8b796"]; const hairs = ["#17110f", "#3a2418", "#6b3a20", "#a06a3a", "#2a1812"]; const tops = ["#e9a8bd", "#7f8fc4", "#d9b36a", "#b7a6e6", "#f4ecdc", "#7a1f3d", "#4f9a8a"];
    const routes: [number, number][][] = [[[-30, 3], [30, 3]], [[-50, -30], [-50, 12]], [[-20, -35], [20, -35]], [[-100, -14], [-70, -14]], [[-110, 24], [-160, 24]], [[75, 6], [180, 6]], [[100, -30], [100, 20]], [[20, 40], [-20, 40]], [[-30, -80], [30, -80]], [[-40, -70], [40, -100]]];
    routes.forEach((rt, i) => {
      const f = i % 2 === 0; const app: Appearance = { ...DEFAULT_APP[f ? "rishika" : "milind"], skin: skins[Math.floor(r() * 5)], hairColor: hairs[Math.floor(r() * 5)], hairStyle: f ? [0, 1, 2, 3, 8][Math.floor(r() * 5)] : [4, 5, 6, 7][Math.floor(r() * 4)], topColor: tops[Math.floor(r() * 7)], topStyle: f ? [0, 1, 5][Math.floor(r() * 3)] : [1, 2, 6][Math.floor(r() * 3)], bottomStyle: f ? [0, 1, 4][Math.floor(r() * 3)] : [0, 2][Math.floor(r() * 2)], accessories: [], height: 0.92 + r() * 0.14 };
      const ch = new Character(app, f, false); ch.root.position.set(rt[0][0], 0, rt[0][1]); scene.add(ch.root);
      this.npcs.push({ ch, wp: rt.map(([x, z]) => new THREE.Vector3(x, 0, z)), i: 1, wait: 0, speed: 1.1 + r() * 0.4 });
    });
  }
  update(dt: number, t: number, players: THREE.Vector3[], beat: number) {
    for (const n of this.npcs) {
      const p = n.ch.root.position; let anim = "walk"; let look: THREE.Vector3 | null = null;
      let near: THREE.Vector3 | null = null; for (const pl of players) if (pl.distanceTo(p) < 6 && (!near || pl.distanceTo(p) < near.distanceTo(p))) near = pl;
      if (n.wait > 0) { n.wait -= dt; anim = near ? "wave" : "idle"; } else {
        const tg = n.wp[n.i]; const d = tg.clone().sub(p); d.y = 0; const L = d.length();
        if (L < 0.4) { n.i = (n.i + 1) % n.wp.length; n.wait = 2 + Math.random() * 4; } else { d.normalize(); p.addScaledVector(d, n.speed * dt); const ry = Math.atan2(d.x, d.z); let df = ry - n.ch.root.rotation.y; df = Math.atan2(Math.sin(df), Math.cos(df)); n.ch.root.rotation.y += df * Math.min(1, dt * 5); }
      }
      if (near) look = near.clone().add(new THREE.Vector3(0, 1.5, 0));
      n.ch.update(dt, { anim, spd: n.speed, expr: "", look, time: t, beat });
    }
  }
}

export class Birds {
  birds: { g: THREE.Group; wl: THREE.Mesh; wr: THREE.Mesh; c: THREE.Vector3; r: number; a: number; s: number; h: number }[] = [];
  constructor(scene: THREE.Scene) {
    const r = rng(8); const mat = new THREE.MeshBasicMaterial({ color: "#3a3446", side: THREE.DoubleSide });
    const wing = new THREE.BufferGeometry(); wing.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0.2, 1.1, 0, 0.1, 0.1, 0, -0.3]), 3)); wing.computeVertexNormals();
    const centers = [new THREE.Vector3(-130, 0, 0), new THREE.Vector3(0, 0, -20), new THREE.Vector3(140, 0, -10), new THREE.Vector3(0, 0, -100)];
    for (let i = 0; i < 16; i++) { const g = new THREE.Group(); const wl = new THREE.Mesh(wing, mat), wr = new THREE.Mesh(wing, mat); wr.scale.x = -1; g.add(wl, wr); g.scale.setScalar(0.7); scene.add(g); this.birds.push({ g, wl, wr, c: centers[i % 4], r: 20 + r() * 35, a: r() * 6.28, s: 0.25 + r() * 0.2, h: 24 + r() * 18 }); }
  }
  update(dt: number, t: number, night: number) {
    for (const b of this.birds) { b.a += b.s * dt; b.g.visible = night < 0.7; b.g.position.set(b.c.x + Math.cos(b.a) * b.r, b.h + Math.sin(t + b.r) * 2, b.c.z + Math.sin(b.a) * b.r); b.g.rotation.y = -b.a; const f = Math.sin(t * 9 + b.r) * 0.6; b.wl.rotation.z = f; b.wr.rotation.z = -f; }
  }
}

export function puff(fw: Fireworks, p: THREE.Vector3, color: string, n = 24, speed = 3, up = 2) {
  const c = new THREE.Color(color);
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, r = Math.random(); fw.emit(p.x, p.y, p.z, Math.cos(a) * speed * r, up + Math.random() * 2, Math.sin(a) * speed * r, c, 0.9 + Math.random() * 0.6, 4); }
}
