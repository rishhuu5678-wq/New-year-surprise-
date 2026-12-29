import { PreviewState, TARGET_UTC } from "@/shared/common";

/** Server-synchronised clock. All countdown logic is derived from server time, never from a hard-coded timer. */
export class Clock {
  offset = 0; // serverNow - clientNow
  synced = false;
  preview: PreviewState | null = null;
  best = Infinity;
  /** feed a server timestamp measured around a request */
  sample(serverNow: number, sentAt: number, recvAt: number) {
    const rtt = recvAt - sentAt;
    if (rtt < this.best + 80 || !this.synced) { this.offset = serverNow + rtt / 2 - recvAt; this.best = Math.min(this.best, rtt); this.synced = true; }
    else this.offset += (serverNow + rtt / 2 - recvAt - this.offset) * 0.1;
  }
  now() { return Date.now() + this.offset; }
  /** the time the event system sees: real server time, or the shared preview clock */
  virtual() {
    const n = this.now();
    if (this.preview) return TARGET_UTC - this.preview.remainingMs + (n - this.preview.startAt);
    return n;
  }
  /** ms until midnight 1 Jan 2027 IST (negative once it has passed) */
  remaining() { return TARGET_UTC - this.virtual(); }
  realRemaining() { return TARGET_UTC - this.now(); }
}

export function split(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}
