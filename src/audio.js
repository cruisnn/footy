// Short, non-musical feedback synthesized after user interaction.
export function sounds(settings) {
  let ctx, hum, volume
  function unlock() {
    if (!settings.sound || !window.AudioContext) return
    if (!ctx) {
      ctx = new AudioContext()
      volume = ctx.createGain()
      volume.gain.value = 0
      hum = ctx.createOscillator()
      hum.type = 'triangle'
      hum.frequency.value = 73
      hum.connect(volume).connect(ctx.destination)
      hum.start()
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  }
  function throttle(power) {
    if (!ctx) return
    volume.gain.setTargetAtTime(settings.sound ? 0.072 * power : 0, ctx.currentTime, 0.036)
    hum.frequency.setTargetAtTime(58 + power * 49, ctx.currentTime, 0.06)
  }
  function lock(streak) {
    if (!ctx || !settings.sound) return
    const chirp = ctx.createOscillator()
    const envelope = ctx.createGain()
    const t = ctx.currentTime
    chirp.frequency.setValueAtTime(560, t)
    chirp.frequency.exponentialRampToValueAtTime(870 + Math.min(streak, 12) * 52, t + 0.053)
    envelope.gain.setValueAtTime(0, t)
    envelope.gain.linearRampToValueAtTime(0.087, t + 0.009)
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + 0.32)
    chirp.connect(envelope).connect(ctx.destination)
    chirp.start(t)
    chirp.stop(t + 0.34)
  }
  return { unlock, throttle, lock }
}
