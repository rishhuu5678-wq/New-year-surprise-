import * as THREE from "three";
import { PhotoMeta } from "@/shared/common";

/** Loads and caches photo textures (authorised via room token). Keeps original aspect ratio. */
export class PhotoLib {
  metas: PhotoMeta[] = [];
  private cache = new Map<number, { tex: THREE.Texture; aspect: number } | Promise<{ tex: THREE.Texture; aspect: number } | null>>();
  private loader = new THREE.TextureLoader();
  constructor(public code: string, public token: string, public maxAniso = 4) {}
  url(id: number) { return `/api/rooms/${this.code}/photos/${id}?t=${encodeURIComponent(this.token)}`; }
  async refresh(): Promise<PhotoMeta[]> {
    try {
      const r = await fetch(`/api/rooms/${this.code}/photos?t=${encodeURIComponent(this.token)}`, { cache: "no-store" });
      if (r.ok) { const j = await r.json(); this.metas = j.photos; }
    } catch { /* offline */ }
    return this.metas;
  }
  /** chronological story order: dated photos first (ascending), then undated by upload order */
  story(album = "All", finaleOnly = false): PhotoMeta[] {
    let l = this.metas.filter((p) => (album === "All" || p.album === album) && (!finaleOnly || p.inFinale));
    l = l.slice().sort((a, b) => (a.takenOn && b.takenOn ? a.takenOn.localeCompare(b.takenOn) : a.takenOn ? -1 : b.takenOn ? 1 : a.id - b.id));
    return l;
  }
  get(id: number): { tex: THREE.Texture; aspect: number } | null {
    const c = this.cache.get(id);
    if (c && !(c instanceof Promise)) return c;
    if (!c) {
      const p = new Promise<{ tex: THREE.Texture; aspect: number } | null>((res) => {
        this.loader.load(this.url(id), (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = this.maxAniso; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
          const im = tex.image as { width: number; height: number };
          const v = { tex, aspect: im.width / im.height }; this.cache.set(id, v); res(v);
        }, undefined, () => { this.cache.delete(id); res(null); });
      });
      this.cache.set(id, p);
    }
    return null;
  }
  forget(ids: Set<number>) { for (const [k, v] of this.cache) if (!ids.has(k) && !(v instanceof Promise)) { v.tex.dispose(); this.cache.delete(k); } }
}

/** Scales a unit (1x1) plane to a photo's aspect ratio inside a max box */
export function fitPlane(mesh: THREE.Mesh, aspect: number, maxW: number, maxH: number) {
  let w = maxW, h = maxW / aspect; if (h > maxH) { h = maxH; w = maxH * aspect; }
  mesh.scale.set(w, h, 1);
}
