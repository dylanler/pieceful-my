// The ambience and foley are entirely synthesised. No streaming, audio files
// or permission prompts. The first user gesture unlocks the audio graph.
export class Kopitiam {
  private ctx?: AudioContext
  private master?: GainNode
  private noise?: AudioBuffer
  private bar = 0
  private beat?: number
  enabled = true

  unlock() {
    if (!this.enabled || !window.AudioContext) return
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext())
      const master = (this.master = ctx.createGain())
      master.gain.value = 0.7
      master.connect(ctx.destination)
      const noise = (this.noise = ctx.createBuffer(2, ctx.sampleRate * 5, ctx.sampleRate))
      for (let ch = 0; ch < 2; ch++) {
        const data = noise.getChannelData(ch)
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      }
      this.rain()
      this.chord()
      this.beat = window.setInterval(this.chord, 4600)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
  }
  toggle() {
    this.enabled = !this.enabled
    if (this.enabled) this.unlock()
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.enabled ? 0.7 : 0, this.ctx.currentTime, 0.045)
    }
  }
  visibility(hidden: boolean) {
    if (!this.ctx) return
    if (hidden) void this.ctx.suspend()
    else if (this.enabled) void this.ctx.resume()
  }
  private tone(hz: number, delay: number, length: number, volume: number, rise = 0.003, end = hz) {
    if (!this.ctx || !this.master || !this.enabled) return
    const c = this.ctx,
      t = c.currentTime + delay
    const o = c.createOscillator(),
      gain = c.createGain()
    o.frequency.setValueAtTime(hz, t)
    o.frequency.exponentialRampToValueAtTime(end, t + length)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(volume, t + rise)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
    o.connect(gain).connect(this.master)
    o.start(t)
    o.stop(t + length + 0.01)
  }
  private rain() {
    const c = this.ctx!
    const source = c.createBufferSource()
    source.buffer = this.noise!
    source.loop = true
    for (const [freq, q, volume] of [
      [430, 0.6, 0.072],
      [3600, 0.6, 0.026],
      [1200, 2, 0.025],
    ]) {
      const f = c.createBiquadFilter(),
        g = c.createGain()
      f.type = 'bandpass'
      f.frequency.value = freq
      f.Q.value = q
      g.gain.value = volume
      source.connect(f).connect(g).connect(this.master!)
    }
    source.start()
  }
  private chord = () => {
    if (!this.enabled || document.hidden) return
    const chords = [
      [41, 53, 57, 60, 64, 67],
      [40, 52, 55, 59, 62, 67],
      [38, 50, 53, 57, 60, 64],
      [36, 50, 52, 55, 59, 62],
      [41, 53, 57, 60, 64, 69],
      [43, 50, 53, 57, 59, 62],
      [45, 52, 55, 60, 64, 71],
      [48, 52, 55, 59, 62, 67],
    ]
    const chord = chords[this.bar++ % chords.length]
    chord.forEach((m, i) => {
      const hz = 440 * 2 ** ((m - 69) / 12)
      const t = i * 0.055
      this.tone(hz, t, 6.5, i === 0 ? 0.105 : 0.047, 0.042)
      this.tone(hz * 2.002, t, 2, 0.009, 0.012)
      this.tone(hz * 3.996, t, 1, 0.004, 0.009)
      if (i > 3) this.tone(hz * (i === 4 ? 1 : 2), 2.28 + (i - 4) * 0.64, 2.7, 0.027, 0.007)
    })
    for (let i = 0; i < 21; i++) {
      const hz = 800 + Math.random() * 1800
      this.tone(hz, Math.random() * 4.6, 0.052, 0.002 + Math.random() * 0.004, 0.002, hz * 0.87)
    }
  }
  click = (pick = false) => {
    const speed = (pick ? 1.27 : 0.92) + Math.random() * 0.095
    this.tone(365 * speed, 0, 0.085, 0.145, 0.002, 211 * speed)
    this.tone(835 * speed, 0.004, 0.053, 0.072, 0.001, 580 * speed)
    this.tone(1685 * speed, 0, 0.031, 0.037)
  }
  clack = (finish = false) => {
    this.click()
    this.tone(249, 0.02, 0.105, 0.15, 0.001, 139)
    this.tone(1318, 0.016, 0.24, 0.072)
    this.tone(2017, 0.017, 0.26, 0.029)
    this.tone(3305, 0.015, 0.11, 0.013)
    if (finish)
      [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98].forEach((hz, i) => {
        this.tone(hz, 0.11 + i * 0.125, 1.8, 0.098, 0.016)
        this.tone(hz * 2.001, 0.11 + i * 0.125, 0.59, 0.026, 0.012)
      })
  }
  destroy() {
    window.clearInterval(this.beat)
    void this.ctx?.close()
  }
}
