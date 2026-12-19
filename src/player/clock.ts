// The show owns elapsed time. A presenter window only samples it for display.
export class PresenterClock {
  private start: number;
  private stopped?: number;

  constructor(now = performance.now()) {
    this.start = now;
  }

  get paused() {
    return this.stopped !== undefined;
  }

  seconds(now = performance.now()) {
    return Math.floor(((this.stopped ?? now) - this.start) / 1000);
  }

  toggle(now = performance.now()) {
    if (this.stopped === undefined) this.stopped = now;
    else {
      this.start += now - this.stopped;
      this.stopped = undefined;
    }
  }

  reset(now = performance.now()) {
    this.start = now;
    if (this.paused) this.stopped = now;
  }
}
