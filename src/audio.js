// Continuous stereo wind and short, event-driven Web Audio effects.
let ctx, master, noise, wind, windFilter, rollFilter, rolling, pan
export function enable(on) {
  if (!window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = 0
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -9
    limiter.knee.value = 6
    limiter.ratio.value = 8
    master.connect(limiter).connect(ctx.destination)
    noise = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate)
    for (let channel = 0; channel < 2; channel++) {
      const samples = noise.getChannelData(channel)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    }
    const source = ctx.createBufferSource()
    source.buffer = noise
    source.loop = true
    wind = ctx.createGain()
    rolling = ctx.createGain()
    wind.gain.value = rolling.gain.value = 0
    windFilter = ctx.createBiquadFilter()
    rollFilter = ctx.createBiquadFilter()
    rollFilter.type = 'bandpass'
    rollFilter.Q.value = 2
    pan = ctx.createStereoPanner()
    source.connect(windFilter).connect(wind).connect(pan).connect(master)
    source.connect(rollFilter).connect(rolling).connect(master)
    source.start()
  }
  if (ctx.state === 'suspended') ctx.resume()
  master.gain.setTargetAtTime(on ? 0.55 : 0, ctx.currentTime, 0.012)
}

export function roll(speed, air = 0, lateral = 0, approach = 0) {
  if (!ctx) return
  const t = ctx.currentTime
  const rush = Math.max(0, (speed - 32) / 23)
  windFilter.frequency.setTargetAtTime(320 + 910 * rush + air * 160 + approach * 1800, t, 0.045)
  wind.gain.setTargetAtTime(speed ? 0.21 + 0.17 * rush + approach * 0.22 : 0, t, 0.04)
  pan.pan.setTargetAtTime(-lateral * 0.024, t, 0.06)
  rollFilter.frequency.setTargetAtTime(40 + speed * 2.9, t, 0.05)
  rolling.gain.setTargetAtTime(speed && air === 0 ? 0.92 : 0, t, 0.04)
}

// Both pitched transients and filtered air bursts share a short attack and exponential decay.
function sweep(from, to, duration, level, type = 'sine', delay = 0) {
  const t = ctx.currentTime + delay
  const env = ctx.createGain()
  let source, frequency
  if (type === 'noise') {
    source = ctx.createBufferSource()
    source.buffer = noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    source.connect(filter).connect(env)
    frequency = filter.frequency
  } else {
    source = ctx.createOscillator()
    source.type = type
    source.connect(env)
    frequency = source.frequency
  }
  frequency.setValueAtTime(from, t)
  frequency.exponentialRampToValueAtTime(to, t + duration)
  env.gain.setValueAtTime(0, t)
  env.gain.linearRampToValueAtTime(level, t + 0.009)
  env.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  env.connect(master)
  source.start(t)
  source.stop(t + duration)
}

export function effect(event, combo = 0) {
  if (!ctx) return
  switch (event) {
    case 'perfect':
    case 'ring': {
      const pitch = 440 + Math.min(combo, 12) * 41
      const charged = combo === 3 || combo === 8
      sweep(152, 43, 0.38, charged ? 0.66 : 0.43)
      sweep(2800, 210, 0.63, 0.72, 'noise')
      sweep(pitch, pitch * 1.66, 0.42, 0.25, 'triangle')
      if (event === 'perfect') {
        sweep(pitch * 2.3, pitch * 2.48, 0.52, 0.14, 'sine', 0.025)
        sweep(4600, 9000, 0.22, 0.18, 'noise', 0.04)
      }
      if (charged) {
        sweep(88, 730, 0.78, 0.34, 'triangle', 0.045)
        sweep(280, 3800, 0.8, 0.56, 'noise', 0.075)
      }
      break
    }
    case 'start':
      sweep(80, 720, 0.72, 0.38, 'triangle')
      sweep(360, 3600, 0.56, 0.68, 'noise')
      break
    case 'hit':
      sweep(150, 26, 0.54, 0.42, 'sawtooth')
      sweep(3100, 95, 0.65, 0.94, 'noise')
      break
    case 'jump':
      sweep(190, 590, 0.31, 0.24)
      sweep(470, 4100, 0.39, 0.52, 'noise')
      break
    case 'land':
      sweep(142, 41, 0.3, 0.58)
      sweep(970, 130, 0.25, 0.67, 'noise')
      break
    case 'finish':
      sweep(190, 1550, 1.35, 0.42, 'triangle')
      sweep(2700, 120, 1.45, 0.92, 'noise')
      sweep(140, 42, 0.8, 0.62)
      break
  }
}
