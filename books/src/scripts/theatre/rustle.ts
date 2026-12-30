// Stryker disable all: it draws or sounds, which a person checks
const sounds = {
  page: {seconds: 0.7, sharpness: 2.5, from: 900, to: 3200, loudness: 0.16},
  cover: {seconds: 1.1, sharpness: 1.2, from: 350, to: 700, loudness: 0.12}
}

let speaker: AudioContext | undefined
let volume: GainNode | undefined

export const wakeRustle = (): void => {
  if (!speaker) {
    speaker = new AudioContext()
    volume = new GainNode(speaker)
    volume.connect(speaker.destination)
  }
  void speaker.resume()
}

export const muteRustle = (muted: boolean): void => {
  if (volume) volume.gain.value = muted ? 0 : 1
}

export const rustle = (kind: keyof typeof sounds): void => {
  if (!speaker || !volume) return
  const {seconds, sharpness, from, to, loudness} = sounds[kind]
  const noise = speaker.createBuffer(1, speaker.sampleRate * seconds, speaker.sampleRate)
  const samples = noise.getChannelData(0)
  samples.forEach((_, index) => {
    samples[index] = (Math.random() * 2 - 1) * Math.sin((index / samples.length) * Math.PI) ** sharpness
  })
  const source = new AudioBufferSourceNode(speaker, {buffer: noise})
  const filter = new BiquadFilterNode(speaker, {type: 'bandpass', Q: 0.7})
  filter.frequency.setValueAtTime(from, speaker.currentTime)
  filter.frequency.linearRampToValueAtTime(to, speaker.currentTime + seconds)
  source
    .connect(filter)
    .connect(new GainNode(speaker, {gain: loudness}))
    .connect(volume)
  source.start()
}
