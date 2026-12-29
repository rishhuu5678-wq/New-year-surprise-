import { PlayerNet, Slot, SyncResponse } from "@/shared/common";
import { Clock } from "./clock";

export interface Session { code: string; token: string; slot: Slot }

/** Polling sync loop (HTTP) against the authoritative server room. */
export class Net {
  private queue: Record<string, unknown>[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private chatId = 0; private evId = -1;
  online = true; fails = 0; busy = false; last: SyncResponse | null = null;
  constructor(
    public s: Session, public clock: Clock, private getMe: () => PlayerNet,
    private onSync: (r: SyncResponse, fresh: { chat: number; ev: number }) => void,
    private onStatus: (ok: boolean, lost: boolean) => void,
  ) {}
  send(a: Record<string, unknown>) { this.queue.push(a); }
  start() { this.stopped = false; this.loop(); }
  stop() { this.stopped = true; if (this.timer) clearTimeout(this.timer); }
  private async loop() {
    if (this.stopped) return;
    const t0 = performance.now();
    await this.tick();
    const gap = this.fails > 0 ? Math.min(3000, 400 * this.fails) : 110;
    this.timer = setTimeout(() => this.loop(), Math.max(30, gap - (performance.now() - t0)));
  }
  async tick() {
    if (this.busy) return; this.busy = true;
    const actions = this.queue.splice(0, 20);
    const sent = Date.now();
    try {
      const r = await fetch(`/api/rooms/${this.s.code}/sync`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: this.s.token, me: this.getMe(), cursor: { chat: this.chatId, ev: this.evId }, actions }) });
      const recv = Date.now();
      if (r.status === 401) { this.onStatus(false, true); this.stopped = true; return; }
      if (!r.ok) throw new Error("bad");
      const j: SyncResponse = await r.json();
      this.clock.sample(j.now, sent, recv);
      this.clock.preview = j.shared.preview;
      const prevChat = this.chatId, prevEv = this.evId;
      this.chatId = j.chatId; this.evId = j.evId; this.last = j;
      if (this.fails > 0 || !this.online) this.onStatus(true, false);
      this.fails = 0; this.online = true;
      this.onSync(j, { chat: j.chatId - prevChat, ev: prevEv < 0 ? 0 : j.evId - prevEv });
    } catch {
      this.queue.unshift(...actions.filter((a) => a.type !== "ping"));
      this.fails++; if (this.fails === 3) { this.online = false; this.onStatus(false, false); }
    } finally { this.busy = false; }
  }
}
