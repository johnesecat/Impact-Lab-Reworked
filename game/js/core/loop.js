// Fixed-timestep loop, 240 Hz physics sub-step (guide §5.4).
// One global timeScale multiplies ALL dynamics (0.25 = preview SLOW).
export class Loop {
  constructor(update, render, { hz = 240 } = {}) {
    this.update = update;
    this.render = render;
    this.step = 1 / hz;
    this.timeScale = 1;
    this.acc = 0;
    this.last = 0;
    this.running = false;
    this._frame = this._frame.bind(this);
  }
  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this._frame);
  }
  stop() { this.running = false; }
  // Drop accumulated time and restart the clock (sleep/wake, bfcache restore).
  resync() { this.last = performance.now(); this.acc = 0; }
  _frame(now) {
    if (!this.running) return;
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > 0.25) dt = 0.25; // tab-back clamp, no spiral of death
    this.acc += dt * this.timeScale;
    let n = 0;
    while (this.acc >= this.step && n < 32) {
      this.update(this.step);
      this.acc -= this.step;
      n++;
    }
    if (n === 32) this.acc = 0; // dropped time under extreme load
    this.render();
    requestAnimationFrame(this._frame);
  }
}
