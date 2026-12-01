export interface AudioAnalysis {
  name: string;
  buffer: AudioBuffer;
  peaks: Float32Array;
  onsets: number[];
}

/** Peak envelope for drawing plus energy-flux transient detection (≈23ms windows, adaptive threshold). */
export async function analyzeAudio(file: File, ctx: AudioContext): Promise<AudioAnalysis> {
  const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
  const data = buffer.getChannelData(0);
  const buckets = 1200;
  const per = Math.max(1, Math.floor(data.length / buckets));
  const peaks = new Float32Array(buckets);
  for (let b = 0; b < buckets; b++) {
    let m = 0;
    for (let i = b * per, end = Math.min(data.length, i + per); i < end; i++) m = Math.max(m, Math.abs(data[i]));
    peaks[b] = m;
  }

  const win = 1024;
  const energies: number[] = [];
  for (let i = 0; i + win <= data.length; i += win) {
    let e = 0;
    for (let j = i; j < i + win; j++) e += data[j] * data[j];
    energies.push(Math.sqrt(e / win));
  }
  const flux = energies.map((e, i) => Math.max(0, e - (energies[i - 1] ?? e)));
  const span = Math.round((0.5 * buffer.sampleRate) / win);
  const onsets: number[] = [];
  let lastT = -1;
  for (let i = 1; i < flux.length - 1; i++) {
    let sum = 0, n = 0;
    for (let k = Math.max(0, i - span); k < Math.min(flux.length, i + span); k++) {
      sum += flux[k];
      n++;
    }
    const thresh = (sum / n) * 1.8 + 0.01;
    const t = (i * win) / buffer.sampleRate;
    if (flux[i] > thresh && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1] && t - lastT > 0.12) {
      onsets.push(t);
      lastT = t;
    }
  }
  return { name: file.name, buffer, peaks, onsets };
}
