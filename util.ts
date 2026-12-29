import * as THREE from "three";

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const angDiff = (a: number, b: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const c = cv.getContext("2d")!; draw(c, w, h);
  const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

let glowT: THREE.CanvasTexture | null = null;
export function glowTex() {
  if (glowT) return glowT;
  glowT = canvasTex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,0.5)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  return glowT;
}
export function glowSprite(color: string | number, size: number) {
  const m = new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const s = new THREE.Sprite(m); s.scale.setScalar(size); return s;
}

/** Text sign plane */
export function sign(text: string, w: number, h: number, o: { bg?: string; fg?: string; font?: string; emissive?: boolean } = {}) {
  const t = canvasTex(512, Math.round(512 * h / w), (c, cw, ch) => {
    c.fillStyle = o.bg ?? "#3b1230"; c.fillRect(0, 0, cw, ch);
    c.strokeStyle = "rgba(255,220,160,0.7)"; c.lineWidth = 6; c.strokeRect(8, 8, cw - 16, ch - 16);
    c.fillStyle = o.fg ?? "#ffe3a8"; c.font = o.font ?? `600 ${Math.floor(ch * 0.42)}px Georgia, serif`; c.textAlign = "center"; c.textBaseline = "middle";
    const lines = text.split("\n"); lines.forEach((l, i) => c.fillText(l, cw / 2, ch / 2 + (i - (lines.length - 1) / 2) * ch * 0.42 / Math.max(1, lines.length * 0.7)));
  });
  const m = o.emissive === false ? new THREE.MeshStandardMaterial({ map: t }) : new THREE.MeshStandardMaterial({ map: t, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0.55 });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}

/** Canvas-driven display */
export class Screen {
  cv: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture; mesh: THREE.Mesh;
  constructor(public w: number, public h: number, px = 1024) {
    this.cv = document.createElement("canvas"); this.cv.width = px; this.cv.height = Math.round(px * h / w); this.ctx = this.cv.getContext("2d")!;
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
  }
  update() { this.tex.needsUpdate = true; }
}

export function gradientTex(stops: [number, string][], w = 4, h = 256) {
  return canvasTex(w, h, (c, cw, ch) => { const g = c.createLinearGradient(0, 0, 0, ch); stops.forEach(([o, col]) => g.addColorStop(o, col)); c.fillStyle = g; c.fillRect(0, 0, cw, ch); });
}

export const pad2 = (n: number) => String(n).padStart(2, "0");
export function fmtDate(d: string) {
  if (!d) return "";
  const dt = new Date(d + "T00:00:00Z"); if (isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
