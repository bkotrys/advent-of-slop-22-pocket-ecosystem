// Synthesized in the visitor's browser. No sound is started without a gesture.
export class Soundscape {
  ctx?: AudioContext;
  master?: GainNode;
  drones: OscillatorNode[] = [];
  filter?: BiquadFilterNode;
  enabled = false;
  pitch = 110;
  tuning = -1;
  async toggle(realm: number, layer: number) {
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext());
      this.master = c.createGain();
      this.master.gain.value = 0;
      this.master.connect(c.destination);
      for (const i of [1, 2, 3]) {
        const osc = c.createOscillator(),
          level = c.createGain(),
          lfo = c.createOscillator(),
          pulse = c.createGain();
        level.gain.value = 0.085 / i;
        lfo.frequency.value = 0.065 * i;
        pulse.gain.value = 0.037 / i;
        lfo.connect(pulse).connect(level.gain);
        osc.connect(level).connect(this.master);
        osc.start();
        lfo.start();
        this.drones.push(osc);
      }
      const air = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
      const arr = air.getChannelData(0);
      for (let i = 0; i < arr.length; i++) arr[i] = (Math.random() - 0.5) * 0.51;
      const wind = c.createBufferSource();
      wind.buffer = air;
      wind.loop = true;
      this.filter = c.createBiquadFilter();
      this.filter.type = 'bandpass';
      this.filter.Q.value = 0.82;
      wind.connect(this.filter).connect(this.master);
      wind.start();
    }
    this.enabled = !this.enabled;
    if (this.enabled) {
      await this.ctx.resume();
      this.change(realm, layer);
    }
    this.master!.gain.setTargetAtTime(this.enabled ? 0.47 : 0, this.ctx.currentTime, 0.12);
    if (!this.enabled)
      setTimeout(() => {
        if (!this.enabled) void this.ctx?.suspend();
      }, 620);
  }
  change(realm: number, layer: number) {
    if (!this.enabled || !this.ctx || this.tuning === 10 * realm + layer) return;
    this.tuning = 10 * realm + layer;
    this.pitch = layer ? [97.999, 130.81, 82.407][realm]! : 73.416;
    this.filter!.frequency.setTargetAtTime([160, 610, 1010, 312, 252][layer]!, this.ctx.currentTime, 0.66);
    this.drones.forEach((v, i) =>
      v.frequency.setTargetAtTime(
        this.pitch * [0.5, 1.501, layer === 3 ? 2.666 : 2.007][i]!,
        this.ctx!.currentTime,
        0.45,
      ),
    );
    this.ring([2, 3, 4]);
  }
  ring(seq: number[]) {
    const c = this.ctx;
    if (!c || !this.enabled) return;
    seq.forEach((n, i) => {
      const at = c.currentTime + 0.147 * i;
      const tone = c.createOscillator(),
        level = c.createGain();
      tone.frequency.value = this.pitch * n;
      level.gain.setValueAtTime(0.0001, at);
      level.gain.exponentialRampToValueAtTime(0.147, at + 0.035);
      level.gain.exponentialRampToValueAtTime(0.0001, at + 1.94);
      tone.connect(level).connect(this.master!);
      tone.start(at);
      tone.stop(at + 2);
    });
  }
}
