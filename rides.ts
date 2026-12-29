import * as THREE from "three";
import { World, RideDef } from "./world";
import { glowSprite, canvasTex } from "./util";

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function seatAnchors(parent: THREE.Object3D, pos: [number, number, number][], ry = 0) {
  return pos.map(([x, y, z]) => { const o = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.y = ry; parent.add(o); return o; });
}

export function buildRides(w: World) {
  const std = (c: string, o: THREE.MeshStandardMaterialParameters = {}) => w.std(c, o);
  const lights = (cx: number, cy: number, cz: number, r: number, n: number, axis: "y" | "z", colors = ["#ff9ac0", "#ffd27a", "#9ad0ff"]) => {
    const g = new THREE.Group(); g.position.set(cx, cy, cz);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const s = glowSprite(colors[i % colors.length], 1.3); if (axis === "y") s.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); else s.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); g.add(s); w.nightSprites.push({ s, base: 0.9 }); }
    w.scene.add(g); return g;
  };
  const addRide = (def: RideDef, mapColor: string) => {
    w.rides[def.id] = def; w.interact({ id: `ride-${def.id}`, x: def.boardAt.x, z: def.boardAt.z, y: def.boardAt.y, r: 3.2, label: `Ride the ${def.name} together`, kind: "ride", data: { id: def.id } });
    w.mapItems.push({ x: def.boardAt.x, z: def.boardAt.z, label: def.name, color: mapColor });
  };

  // park gate & signs
  const gate = new THREE.Group(); gate.position.set(68, 0, -15); w.scene.add(gate);
  for (const s of [-1, 1]) w.mesh(new THREE.BoxGeometry(1.6, 9, 1.6), std("#c94b6a"), 0, 4.5, s * 7, gate);
  w.mesh(new THREE.BoxGeometry(1.6, 1.8, 16), std("#7a1f3d"), 0, 9, 0, gate); const gs = w.label("AMUSEMENT PARK", 69, 9, -15, 13, 1.8, Math.PI / 2, {}); void gs;
  w.mesh(new THREE.BoxGeometry(1.6, 1.8, 16), std("#7a1f3d"), 0, 9, 0, gate);
  const gl = lights(68, 10.4, -15, 7.5, 16, "z", ["#ffd27a", "#ff9ac0"]); gl.rotation.y = Math.PI / 2;
  w.label("AMUSEMENT PARK", 66.9, 9, -15, 13, 1.8, -Math.PI / 2, {});
  w.box(66.5, 69.5, -23, -21.5, 0, 9); w.box(66.5, 69.5, -8.5, -7, 0, 9);
  w.lamp(75, -22, 6); w.lamp(75, -8, 6);

  // ---- Merry-go-round ----
  { const cx = 95, cz = 12; const g = new THREE.Group(); g.position.set(cx, 0.4, cz); w.scene.add(g);
    const plat = w.mesh(new THREE.CylinderGeometry(7, 7, 0.4, 32), std("#e9a8bd", { metalness: 0.3 }), 0, 0, 0, g);
    w.mesh(new THREE.ConeGeometry(8, 3.2, 24), std("#c94b6a"), cx, 8.6, cz); w.mesh(new THREE.CylinderGeometry(7.4, 7.4, 0.3, 32), std("#ffd98a", { metalness: 0.6 }), cx, 7, cz);
    w.mesh(new THREE.CylinderGeometry(0.8, 0.8, 7, 12), std("#ffd98a", { metalness: 0.7, roughness: 0.3 }), 0, 3.5, 0, g);
    const horses: THREE.Object3D[] = []; const n = 10;
    const hm = [std("#fff"), std("#ffcfe0"), std("#e3d9f1"), std("#ffe9b0")];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const h = new THREE.Group(); h.position.set(Math.cos(a) * 5, 1.2, Math.sin(a) * 5); h.rotation.y = Math.PI - a; g.add(h);
      w.mesh(new THREE.CylinderGeometry(0.04, 0.04, 6, 6), std("#ffd98a", { metalness: 0.8 }), Math.cos(a) * 5, 3.5, Math.sin(a) * 5, g, false);
      w.mesh(new THREE.CapsuleGeometry(0.3, 0.8, 6, 10), hm[i % 4], 0, 0.4, 0, h).rotation.x = Math.PI / 2; w.mesh(new THREE.CapsuleGeometry(0.17, 0.4, 4, 8), hm[i % 4], 0, 0.95, 0.6, h).rotation.x = 0.5; w.mesh(new THREE.BoxGeometry(0.08, 0.5, 0.3), std("#7a1f3d"), 0, 0.85, 0.2, h); horses.push(h); }
    const seatPos: [number, number, number][] = [[0, 0.95, 0], [0, 0.95, 0]];
    const s0 = new THREE.Object3D(), s1 = new THREE.Object3D(); horses[0].add(s0); horses[1].add(s1); s0.position.set(0, 0.8, -0.05); s1.position.set(0, 0.8, -0.05); void seatPos;
    const rl = lights(cx, 7.1, cz, 7.2, 24, "y"); void rl; w.light("#ffb0d0", 16, 22, cx, 6, cz);
    addRide({ id: "merry", name: "Merry-Go-Round", dur: 40000, seats: [s0, s1], boardAt: V3(cx + 8.6, 0, cz), exit: V3(cx + 9, 0, cz),
      update(tr, run, idle) { const t = run ? tr : idle * 0.15; const ramp = run ? Math.min(1, tr / 3) * Math.min(1, (40 - tr) / 3 + 0.2) : 0.2; plat.parent!.rotation.y += 0; g.rotation.y = run ? (tr * 0.5 * ramp) : idle * 0.1; horses.forEach((h, i) => { h.position.y = 1.2 + Math.sin(t * 3 + i * 0.8) * 0.45; }); } }, "#e9a8bd");
  }
  // ---- Bumper cars ----
  { const cx = 95, cz = -14; w.mesh(new THREE.BoxGeometry(16, 0.2, 14), std("#2a2c4a", { metalness: 0.5, roughness: 0.3 }), cx, 0.1, cz, undefined, false);
    w.mesh(new THREE.BoxGeometry(16.6, 0.9, 0.3), std("#ff9a4f"), cx, 0.5, cz - 7); w.mesh(new THREE.BoxGeometry(16.6, 0.9, 0.3), std("#ff9a4f"), cx, 0.5, cz + 7); w.mesh(new THREE.BoxGeometry(0.3, 0.9, 14), std("#ff9a4f"), cx - 8, 0.5, cz); w.mesh(new THREE.BoxGeometry(0.3, 0.9, 14), std("#ff9a4f"), cx + 8, 0.5, cz);
    w.mesh(new THREE.BoxGeometry(16, 0.1, 14), new THREE.MeshBasicMaterial({ color: "#fff", transparent: true, opacity: 0.0 }), cx, 6, cz); w.light("#80a0ff", 14, 20, cx, 6, cz);
    const cars: THREE.Group[] = []; const cc = ["#ff4f7a", "#4fa0ff", "#ffd24f", "#a04fff", "#4fffd0", "#ff9a4f"];
    for (let i = 0; i < 6; i++) { const c = new THREE.Group(); w.mesh(new THREE.CapsuleGeometry(0.55, 0.9, 6, 12), std(cc[i], { roughness: 0.3, metalness: 0.4 }), 0, 0.5, 0, c).rotation.x = Math.PI / 2; w.mesh(new THREE.SphereGeometry(0.4, 10, 8), std("#fff", { roughness: 0.2 }), 0, 0.85, -0.2, c); w.mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 4), std("#555"), 0, 1.8, -0.6, c); w.scene.add(c); cars.push(c); }
    const s = seatAnchors(cars[0], [[-0.25, 0.7, -0.15], [0.25, 0.7, -0.15]]);
    const pos = (i: number, t: number) => { const ph = i * 1.9; return [cx + 5.6 * Math.sin(t * (0.55 + i * 0.07) + ph), cz + 4.6 * Math.sin(t * (0.8 + i * 0.05) + ph * 1.3), 5.6 * (0.55 + i * 0.07) * Math.cos(t * (0.55 + i * 0.07) + ph), 4.6 * (0.8 + i * 0.05) * Math.cos(t * (0.8 + i * 0.05) + ph * 1.3)] as const; };
    addRide({ id: "bumper", name: "Bumper Cars", dur: 45000, seats: s, boardAt: V3(cx, 0, cz + 8.6), exit: V3(cx, 0, cz + 9.5),
      update(tr, run, idle) { const t = run ? tr : idle * 0.5; cars.forEach((c, i) => { const p = pos(i, t + (run ? 0 : 0)); c.position.set(p[0], 0.2, p[1]); c.rotation.y = Math.atan2(p[2], p[3]); }); } }, "#ff9a4f");
  }
  // ---- Boat ride ----
  { const cx = 122, cz = -14; w.mesh(new THREE.CylinderGeometry(10.5, 10.5, 0.3, 40), new THREE.MeshPhysicalMaterial({ color: "#4a9bd8", roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.9 }), cx, 0.12, cz, undefined, false);
    w.mesh(new THREE.TorusGeometry(10.5, 0.4, 8, 40), std("#c9b9a2"), cx, 0.3, cz, undefined, false).rotation.x = Math.PI / 2;
    const boat = new THREE.Group(); w.scene.add(boat); w.mesh(new THREE.CapsuleGeometry(0.7, 2.2, 6, 12), std("#ffffff"), 0, 0.35, 0, boat).rotation.x = Math.PI / 2; w.mesh(new THREE.BoxGeometry(1.7, 0.1, 2.4), std("#ff6fa0"), 0, 0.7, 0, boat); w.mesh(new THREE.ConeGeometry(0.6, 1.2, 8), std("#fff"), 0, 0.35, 1.8, boat).rotation.x = Math.PI / 2;
    const s = seatAnchors(boat, [[-0.45, 0.76, -0.1], [0.45, 0.76, -0.1]]);
    w.mesh(new THREE.TorusGeometry(9.5, 0.05, 6, 40), std("#fff"), cx, 0.35, cz, undefined, false).rotation.x = Math.PI / 2;
    addRide({ id: "boat", name: "Swan Boat Ride", dur: 50000, seats: s, boardAt: V3(cx - 11.5, 0, cz), exit: V3(cx - 12, 0, cz),
      update(tr, run, idle) { const t = run ? tr : idle * 0.4; const a = Math.PI + t * 0.16; const r = 6.8; boat.position.set(cx + Math.cos(a) * r, 0.1 + Math.sin(t * 2) * 0.05, cz + Math.sin(a) * r); boat.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a)); boat.rotation.z = Math.sin(t * 1.5) * 0.04; } }, "#6fb4e8");
  }
  // ---- wheels ----
  const wheel = (id: string, name: string, cx: number, cz: number, R: number, cabins: number, speed: number, closed: boolean, color: string, dur: number) => {
    const cy = R + 1.6; const g = new THREE.Group(); g.position.set(cx, cy, cz); w.scene.add(g);
    const rim = std("#f4ecdc", { metalness: 0.5, roughness: 0.3 });
    for (const dz of [-0.9, 0.9]) w.mesh(new THREE.TorusGeometry(R, 0.18, 8, 48), rim, 0, 0, dz, g);
    for (let i = 0; i < cabins; i++) { const a = (i / cabins) * Math.PI * 2; const sp = w.mesh(new THREE.BoxGeometry(R, 0.08, 0.1), rim, Math.cos(a) * R / 2, Math.sin(a) * R / 2, 0, g, false); sp.rotation.z = a; }
    w.mesh(new THREE.CylinderGeometry(0.7, 0.7, 2.2, 14), std("#c94b6a"), 0, 0, 0, g).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) for (const dz of [-2.4, 2.4]) { const l = w.mesh(new THREE.CylinderGeometry(0.2, 0.3, cy + 0.5, 8), std("#c94b6a"), cx + s * 0.0 + (dz ? 0 : 0), cy / 2, cz + dz); l.rotation.z = s * 0.25; l.position.x = cx + s * (cy * 0.125); }
    const cabs: THREE.Group[] = [];
    for (let i = 0; i < cabins; i++) { const c = new THREE.Group(); g.add(c);
      if (closed) { w.mesh(new THREE.CapsuleGeometry(0.9, 1.4, 6, 14), new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity: 0.4, roughness: 0.05, clearcoat: 1 }), 0, -1.4, 0, c, false).rotation.z = Math.PI / 2; w.mesh(new THREE.BoxGeometry(2.6, 0.12, 1.4), std("#7a1f3d"), 0, -1.9, 0, c); }
      else { w.mesh(new THREE.BoxGeometry(1.8, 0.1, 1.2), std(color), 0, -1.7, 0, c); w.mesh(new THREE.BoxGeometry(1.8, 0.9, 0.08), std(color), 0, -1.25, -0.6, c); w.mesh(new THREE.BoxGeometry(1.8, 0.9, 0.08), std(color), 0, -1.25, 0.6, c); w.mesh(new THREE.BoxGeometry(0.08, 0.9, 1.2), std(color), -0.9, -1.25, 0, c); w.mesh(new THREE.BoxGeometry(0.08, 0.9, 1.2), std(color), 0.9, -1.25, 0, c); w.mesh(new THREE.BoxGeometry(2, 0.12, 1.5), std("#ffd98a", { metalness: 0.5 }), 0, -0.55, 0, c); }
      w.mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 4), std("#888"), 0, -0.9, 0, c); cabs.push(c); }
    const rl = lights(0, 0, 1.0, R, cabins * 2, "z"); g.add(rl); const rl2 = lights(0, 0, -1.0, R, cabins * 2, "z"); g.add(rl2);
    w.light(color, 14, 28, cx, cy, cz + 3);
    const seats = seatAnchors(cabs[0], [[-0.45, -1.62, 0], [0.45, -1.62, 0]], Math.PI / 2);
    const place = (ang: number) => { g.rotation.z = ang; cabs.forEach((c, i) => { const a = (i / cabins) * Math.PI * 2; c.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); c.rotation.z = -ang; }); };
    addRide({ id, name, dur, seats, boardAt: V3(cx, 0, cz + 5.2), exit: V3(cx, 0, cz + 6),
      update(tr, run, idle) { const ramp = run ? Math.min(1, tr / 4) : 1; place((run ? tr : idle) * speed * ramp * 1 - (run ? 0 : 0) + (run ? 0 : 0)); } }, color);
    place(0);
    // Make cabin 0 start at bottom: rotate so index0 is at -pi/2
    cabs.forEach((c, i) => { void i; void c; });
    const base = w.rides[id].update; w.rides[id].update = (tr, run, idle) => { base(tr, run, idle); g.rotation.z -= Math.PI / 2 * 0; };
    // shift so cabin 0 sits at bottom at tr=0: offset cabin angles by -pi/2
    cabs.forEach((c, i) => { const a = (i / cabins) * Math.PI * 2 - Math.PI / 2; c.userData.a = a; });
    const place2 = (ang: number) => { g.rotation.z = ang; cabs.forEach((c) => { const a = c.userData.a as number; c.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); c.rotation.z = -ang; }); };
    w.rides[id].update = (tr, run, idle) => { const ramp = run ? Math.min(1, tr / 4) : 1; place2((run ? tr : idle) * speed * ramp); };
    place2(0);
  };
  wheel("ferris", "Ferris Wheel", 152, -14, 12, 12, 0.17, false, "#ff9ac0", 60000);
  wheel("obs", "Sky Observation Wheel", 180, -14, 14, 8, 0.1, true, "#9ad0ff", 70000);

  // ---- generic path ride ----
  const pathRide = (o: { id: string; name: string; dur: number; curve: THREE.CatmullRomCurve3; vehicle: THREE.Object3D; seats: [number, number, number][]; board: THREE.Vector3; exit: THREE.Vector3; profile?: (h: number) => number; color: string; idleSpeed?: number }) => {
    const L = o.curve.getLength(); const table: number[] = []; const dt = 0.05; let s = 0; const N = Math.ceil(o.dur / 1000 / dt);
    for (let i = 0; i <= N; i++) { table.push(s); const t = i * dt; const h = o.curve.getPointAt((s / L) % 1).y; let v = o.profile ? o.profile(h) : L / (o.dur / 1000); const T = o.dur / 1000; v *= Math.min(1, t / 2.5 + 0.05) * Math.min(1, (T - t) / 2.5 + 0.05); s += Math.max(0.3, v) * dt; }
    const k = L / table[N]; for (let i = 0; i <= N; i++) table[i] *= k;
    const veh = o.vehicle; w.scene.add(veh); const seats = seatAnchors(veh, o.seats);
    const set = (sd: number) => { const u = ((sd / L) % 1 + 1) % 1; const p = o.curve.getPointAt(u); const tg = o.curve.getTangentAt(u); veh.position.copy(p); veh.lookAt(p.x + tg.x, p.y + tg.y, p.z + tg.z); };
    set(0);
    addRide({ id: o.id, name: o.name, dur: o.dur, seats, boardAt: o.board, exit: o.exit,
      update(tr, run, idle) { if (run) { const f = Math.min(N, tr / dt); const i = Math.floor(f); set(table[i] + (table[Math.min(N, i + 1)] - table[i]) * (f - i)); } else set(idle * (o.idleSpeed ?? 0)); } }, o.color);
  };
  // roller coaster
  { const pts: THREE.Vector3[] = []; const cx = 135, cz = -47; const n = 28;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 - Math.PI / 2; const hill = Math.pow(Math.max(0, Math.sin(a * 3 + 1.2)), 1.2); const big = Math.max(0, Math.sin(a * 1 + Math.PI * 0.2)); pts.push(V3(cx + Math.cos(a) * 46, 1.4 + hill * 7 + big * big * 12, cz + Math.sin(a) * 7.5 + Math.sin(a * 2) * 1.5)); }
    const curve = new THREE.CatmullRomCurve3(pts, true, "centripetal"); const track = std("#ff4f7a", { metalness: 0.5, roughness: 0.35 });
    for (const off of [-0.55, 0.55]) { const cp = curve.getPoints(240).map((p) => p.clone().add(V3(0, 0.05, off))); w.scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cp, true), 360, 0.09, 6, true), track)); }
    const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.1, 1.3), std("#3a2a30"), 160); const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion();
    for (let i = 0; i < 160; i++) { const u = i / 160; const p = curve.getPointAt(u), tg = curve.getTangentAt(u); q.setFromUnitVectors(V3(0, 0, 1), V3(-tg.z, 0, tg.x).normalize()); m4.compose(p, q, V3(1, 1, 1)); ties.setMatrixAt(i, m4); }
    w.scene.add(ties);
    const sup = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.2, 1, 6), std("#f4ecdc"), 64); for (let i = 0; i < 64; i++) { const p = curve.getPointAt(i / 64); m4.compose(V3(p.x, p.y / 2 - 0.1, p.z), new THREE.Quaternion(), V3(1, Math.max(0.1, p.y), 1)); sup.setMatrixAt(i, m4); } w.scene.add(sup);
    const cart = new THREE.Group(); w.mesh(new THREE.BoxGeometry(1.6, 0.5, 3), std("#ffd27a", { metalness: 0.4 }), 0, 0.45, 0, cart); w.mesh(new THREE.BoxGeometry(1.6, 0.7, 0.2), std("#c94b6a"), 0, 0.9, -1.3, cart); w.mesh(new THREE.BoxGeometry(1.6, 0.35, 1.0), std("#c94b6a"), 0, 0.85, 0.9, cart); w.mesh(new THREE.BoxGeometry(1.5, 0.35, 0.2), std("#c94b6a"), 0, 0.85, -0.1, cart); w.mesh(new THREE.SphereGeometry(0.3, 8, 6), w.emissive("#ffd27a", 2), 0, 0.5, 1.6, cart, false);
    const p0 = curve.getPointAt(0);
    w.mesh(new THREE.BoxGeometry(8, 0.4, 5), std("#d9c4a8"), p0.x, 0.2, p0.z + 3, undefined, false); w.label("ROLLER COASTER", p0.x, 5, p0.z + 5.6, 8, 1.4, 0, {});
    pathRide({ id: "coaster", name: "Roller Coaster", dur: 55000, curve, vehicle: cart, seats: [[-0.4, 0.55, -0.55], [0.4, 0.55, -0.55]], board: V3(p0.x, 0.4, p0.z + 3), exit: V3(p0.x, 0.4, p0.z + 5), idleSpeed: 4, color: "#ff4f7a",
      profile: (h) => Math.min(24, Math.max(7, Math.sqrt(Math.max(0, 50 + 2 * 9.8 * (14 - h))) * 0.95)) });
  }
  // small train (park loop)
  { const pts = [V3(76, 0.2, -58), V3(190, 0.2, -58), V3(196, 0.2, -52), V3(196, 0.2, 16), V3(190, 0.2, 22), V3(76, 0.2, 22), V3(70, 0.2, 16), V3(70, 0.2, -52)];
    const curve = new THREE.CatmullRomCurve3(pts, true, "catmullrom", 0.1); w.scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 300, 0.1, 6, true), std("#3a3440", { metalness: 0.7 })));
    const train = new THREE.Group(); w.mesh(new THREE.BoxGeometry(1.8, 1.4, 3), std("#c94b6a"), 0, 1.0, 1.5, train); w.mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.6, 12), std("#2a2630", { metalness: 0.6 }), 0, 1.0, 2.5, train).rotation.x = Math.PI / 2; w.mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.8, 8), std("#2a2630"), 0, 1.9, 2.8, train);
    w.mesh(new THREE.BoxGeometry(1.9, 0.3, 3.6), std("#ffd27a"), 0, 0.5, -2.2, train); w.mesh(new THREE.BoxGeometry(1.9, 0.9, 0.12), std("#7a1f3d"), 0, 1.1, -3.9, train); for (const sx of [-0.95, 0.95]) w.mesh(new THREE.BoxGeometry(0.1, 0.8, 3.6), std("#7a1f3d"), sx, 1.0, -2.2, train);
    w.mesh(new THREE.BoxGeometry(1.9, 0.3, 3.6), std("#9ad0ff"), 0, 0.5, -7, train); for (const sx of [-0.95, 0.95]) w.mesh(new THREE.BoxGeometry(0.1, 0.8, 3.6), std("#4fa0ff"), sx, 1.0, -7, train);
    w.mesh(new THREE.BoxGeometry(6, 0.4, 3), std("#d9c4a8"), 76, 0.2, 18, undefined, false); w.label("PARK TRAIN", 78, 3, 19.8, 6, 1.2, 0, {});
    pathRide({ id: "train", name: "Park Train", dur: 70000, curve, vehicle: train, seats: [[-0.4, 0.72, -2.4], [0.4, 0.72, -2.4]], board: V3(79, 0.4, 20), exit: V3(79, 0, 19), idleSpeed: 3, color: "#c94b6a" });
  }
  // water ride (log flume)
  { const cx = 168, cz = 8; const pts: THREE.Vector3[] = []; const n = 16; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const h = 0.8 + 5 * Math.max(0, Math.sin(a * 1 - 0.3)) ** 1.5 * (a > 0.2 && a < 3.4 ? 1 : 0.2); pts.push(V3(cx + Math.cos(a) * 10, h, cz + Math.sin(a) * 6.5)); }
    const curve = new THREE.CatmullRomCurve3(pts, true, "centripetal"); const ch = new THREE.Mesh(new THREE.TubeGeometry(curve, 200, 1.1, 8, true), new THREE.MeshPhysicalMaterial({ color: "#6fb4e8", roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.55, side: THREE.DoubleSide })); ch.scale.y = 0.4; ch.position.y = -0.6; ch.scale.y = 0.45; w.scene.add(ch);
    const log = new THREE.Group(); w.mesh(new THREE.CapsuleGeometry(0.7, 2.2, 6, 12), std("#a5703f"), 0, 0.45, 0, log).rotation.x = Math.PI / 2; w.mesh(new THREE.BoxGeometry(1.5, 0.1, 2.2), std("#7a1f3d"), 0, 0.75, 0, log);
    const p0 = curve.getPointAt(0); w.label("LOG FLUME", cx + 10, 4, cz + 8, 6, 1.2, 0, {});
    for (let i = 0; i < 24; i++) { const p = curve.getPointAt(i / 24); if (p.y > 1.4) w.mesh(new THREE.CylinderGeometry(0.15, 0.15, p.y, 6), std("#8a6a5a"), p.x, p.y / 2 - 0.6, p.z, undefined, false); }
    pathRide({ id: "flume", name: "Log Flume", dur: 48000, curve, vehicle: log, seats: [[-0.35, 0.9, -0.3], [0.35, 0.9, -0.3]], board: V3(p0.x + 1.5, 0, p0.z + 5), exit: V3(p0.x + 1.5, 0, p0.z + 6), idleSpeed: 2, color: "#6fb4e8" });
  }
  // haunted house (ghost train inside)
  { const cx = 190, cz = 12; w.building(cx, cz, 14, 12, 11, "#6b5a7a", { roof: "#2a1c38", collide: true });
    w.mesh(new THREE.ConeGeometry(9, 5, 4), std("#2a1c38"), cx, 13.8, cz).rotation.y = Math.PI / 4; w.label("FRIENDLY HAUNTED HOUSE", cx, 6.6, cz + 6.3, 11, 1.6, 0, { bg: "#1c1028", fg: "#9affb0" });
    const eyeM = w.emissive("#9affb0", 2); for (const s of [-1, 1]) w.mesh(new THREE.SphereGeometry(0.5, 10, 8), eyeM, cx + s * 2.2, 4.3, cz + 6.3, undefined, false); w.light("#7aff9a", 12, 18, cx, 4, cz + 8, true);
    const pts = [V3(cx - 4, 0.7, cz + 3), V3(cx + 4, 0.7, cz + 3), V3(cx + 4.5, 0.7, cz - 3), V3(cx - 4.5, 0.7, cz - 3)];
    const curve = new THREE.CatmullRomCurve3(pts, true, "catmullrom", 0.6);
    const cart = new THREE.Group(); w.mesh(new THREE.BoxGeometry(1.6, 0.5, 2.4), std("#8a3fb0"), 0, 0.5, 0, cart); w.mesh(new THREE.BoxGeometry(1.6, 0.8, 0.2), std("#5a2a80"), 0, 0.9, -1.1, cart);
    const ghosts: THREE.Sprite[] = []; const gt = canvasTex(64, 64, (c) => { c.fillStyle = "#fff"; c.beginPath(); c.arc(32, 26, 18, Math.PI, 0); c.lineTo(50, 56); for (let i = 0; i < 4; i++) c.lineTo(50 - (i + 1) * 9, i % 2 ? 56 : 48); c.closePath(); c.fill(); c.fillStyle = "#222"; c.beginPath(); c.arc(25, 26, 3, 0, 7); c.arc(39, 26, 3, 0, 7); c.fill(); c.beginPath(); c.ellipse(32, 36, 4, 5, 0, 0, 7); c.fill(); });
    for (let i = 0; i < 4; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, transparent: true, opacity: 0.85 })); s.scale.set(1.8, 1.8, 1); s.position.set(cx + [-5, 5, 5.5, -5][i], 2.2, cz + [0, 1, -4, -4][i]); w.scene.add(s); ghosts.push(s); }
    const hl = w.light("#8affb0", 20, 14, cx, 4, cz, false); w.anim.push((t) => { hl.intensity = 6 + Math.sin(t * 17) * 6 * (Math.sin(t * 2.3) > 0.4 ? 1 : 0.2); ghosts.forEach((g, i) => { g.position.y = 2.2 + Math.sin(t * 1.5 + i) * 0.4; }); });
    w.mesh(new THREE.BoxGeometry(14, 0.1, 12), std("#241a30"), cx, 0.15, cz, undefined, false);
    pathRide({ id: "haunted", name: "Haunted House", dur: 30000, curve, vehicle: cart, seats: [[-0.4, 0.78, -0.2], [0.4, 0.78, -0.2]], board: V3(cx, 0, cz + 8), exit: V3(cx, 0, cz + 8.5), idleSpeed: 0.8, color: "#8a3fb0" });
  }
  // swing ride
  { const cx = 118, cz = 12; const top = new THREE.Group(); top.position.set(cx, 11, cz); w.scene.add(top); w.mesh(new THREE.CylinderGeometry(0.6, 0.9, 11, 12), std("#9ad0ff"), cx, 5.5, cz); w.mesh(new THREE.CylinderGeometry(5.2, 5.2, 0.5, 24), std("#ff9ac0", { metalness: 0.4 }), 0, 0, 0, top); w.mesh(new THREE.ConeGeometry(3, 2, 20), std("#ffd27a"), 0, 1.2, 0, top);
    const chairs: THREE.Group[] = []; const n = 10; const rl = lights(0, -0.1, 0, 5.1, 20, "y"); top.add(rl);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const ch = new THREE.Group(); ch.position.set(Math.cos(a) * 4.8, -0.2, Math.sin(a) * 4.8); ch.rotation.y = Math.PI - a; top.add(ch); const sw = new THREE.Group(); ch.add(sw); for (const dx of [-0.35, 0.35]) w.mesh(new THREE.CylinderGeometry(0.02, 0.02, 4.6, 4), std("#ddd"), dx, -2.3, 0, sw, false); w.mesh(new THREE.BoxGeometry(0.9, 0.1, 0.7), std(["#ff4f7a", "#4fa0ff", "#ffd24f"][i % 3]), 0, -4.6, 0, sw); w.mesh(new THREE.BoxGeometry(0.9, 0.7, 0.08), std(["#ff4f7a", "#4fa0ff", "#ffd24f"][i % 3]), 0, -4.25, -0.32, sw); chairs.push(sw); }
    const s0 = new THREE.Object3D(), s1 = new THREE.Object3D(); s0.position.set(0, -4.55, 0); s1.position.set(0, -4.55, 0); chairs[0].add(s0); chairs[1].add(s1);
    w.light("#ffb0d0", 14, 22, cx, 8, cz);
    addRide({ id: "swing", name: "Swing Ride", dur: 40000, seats: [s0, s1], boardAt: V3(cx, 0, cz + 7.5), exit: V3(cx, 0, cz + 8.5),
      update(tr, run, idle) { const ramp = run ? Math.min(1, tr / 6) * Math.min(1, (40 - tr) / 5 + 0.1) : 0.1; const ang = run ? tr * 1.3 * ramp + tr * 0.2 : idle * 0.2; top.rotation.y = ang; top.position.y = 11 + (run ? Math.min(1, tr / 4) * 1.5 : 0); chairs.forEach((c) => { c.rotation.x = -0.75 * ramp; }); } }, "#ff9ac0");
    w.mapItems.push({ x: cx, z: cz, label: "Swing Ride", color: "#ff9ac0" });
  }
  // drop tower
  { const cx = 144, cz = 12; w.mesh(new THREE.BoxGeometry(2, 28, 2), std("#4fa0ff", { metalness: 0.5 }), cx, 14, cz); w.mesh(new THREE.ConeGeometry(2, 3, 4), std("#ffd27a"), cx, 29.5, cz); w.glow("#9ad0ff", 10, cx, 28, cz);
    const ring = new THREE.Group(); ring.position.set(cx, 1, cz); w.scene.add(ring); w.mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.4, 20), std("#ff4f7a"), 0, 0, 0, ring); w.mesh(new THREE.TorusGeometry(2.6, 0.12, 6, 24), std("#fff"), 0, 0.9, 0, ring).rotation.x = Math.PI / 2;
    const s = seatAnchors(ring, [[-1.9, 0.4, 0], [1.9, 0.4, 0]]); s[0].rotation.y = -Math.PI / 2; s[1].rotation.y = Math.PI / 2;
    for (let i = 0; i < 12; i++) w.glow("#ff9ac0", 1.2, cx, 3 + i * 2.3, cz + 1.1);
    const prof = (tr: number) => { if (tr < 6) return 1 + 21 * (1 - Math.pow(1 - tr / 6, 2)); if (tr < 9) return 22 + Math.sin(tr * 5) * 0.08; if (tr < 11.2) { const u = (tr - 9) / 2.2; return 22 - 21 * u * u; } if (tr < 13) { const u = (tr - 11.2) / 1.8; return 1 + 6 * Math.sin(u * Math.PI) * (1 - u); } if (tr < 15) return 1 + 3 * Math.sin((tr - 13) / 2 * Math.PI) * 0.4; return 1; };
    addRide({ id: "drop", name: "Drop Tower", dur: 17000, seats: s, boardAt: V3(cx, 0, cz + 5), exit: V3(cx, 0, cz + 6),
      update(tr, run, idle) { ring.position.y = run ? prof(tr) : 1 + 0 * idle; ring.rotation.y = run ? tr * 0.05 : 0; } }, "#4fa0ff");
  }
  w.light("#ffd0e0", 20, 40, 140, 8, 14, true);
  void gl;
}
