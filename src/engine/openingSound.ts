// Short, cancellable foley on the existing ambient channel. No external samples.
export type Foley = 'station' | 'shutter' | 'grinder' | 'fryer' | 'platform';

export function playFoley(ctx: AudioContext, output: AudioNode, cue: Foley) {
  const mix = ctx.createGain();
  mix.connect(output);
  const now = ctx.currentTime;
  const sources: AudioScheduledSourceNode[] = [];
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  function pulse(at: number, seconds: number, hz: number, peak: number, end = hz, wave?: OscillatorType) {
    const t = now + at;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(peak, t + Math.min(.07, seconds * .18));
    gain.gain.setValueAtTime(peak * .75, t + seconds * .65);
    gain.gain.linearRampToValueAtTime(0, t + seconds);
    gain.connect(mix);
    if (wave) {
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(hz, t);
      osc.frequency.exponentialRampToValueAtTime(end, t + seconds);
      osc.connect(gain);
      sources.push(osc);
    } else {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(hz, t);
      filter.frequency.linearRampToValueAtTime(end, t + seconds);
      source.connect(filter).connect(gain);
      sources.push(source);
    }
    const source = sources[sources.length - 1];
    source.start(t);
    source.stop(t + seconds);
  }

  switch (cue) {
    case 'station':
      pulse(0, 2.6, 96, .18, 54, 'triangle');
      pulse(0, 2.4, 520, .23, 210);
      pulse(.2, .78, 3600, .12, 1100);
      break;
    case 'platform':
      pulse(0, 3, 490, .12, 230);
      for (let i = 0; i < 5; i++) pulse(.24 + .48 * i, .13, 400, .18, 220);
      pulse(.45, .45, 826, .055, 826, 'sine');
      pulse(.79, .6, 624, .05, 624, 'sine');
      break;
    case 'shutter':
      pulse(.05, 1.7, 330, .23, 1020);
      for (let i = 0; i < 17; i++) {
        pulse(.08 + i * .09, .09, 1810 + i * 48, .17, 840);
        pulse(.08 + i * .09, .085, 204, .08, 82, 'triangle');
      }
      pulse(1.64, .26, 478, .48, 180);
      break;
    case 'grinder':
      pulse(.08, .35, 87, .08, 197, 'triangle');
      pulse(.32, 1.73, 197, .09, 191, 'triangle');
      pulse(2, .48, 191, .07, 50, 'triangle');
      pulse(.2, 2.2, 1330, .21, 1890);
      for (let i = 0; i < 42; i++) pulse(.3 + i * .04, .04, 2800, .06 + Math.random() * .12);
      break;
    case 'fryer':
      pulse(.02, 3.4, 6100, .12, 4100);
      for (let i = 0; i < 95; i++) {
        pulse(.16 + Math.random() * 2.8, .01 + Math.random() * .05, 2500 + Math.random() * 4300, .14);
      }
  }
  return () => {
    mix.gain.setTargetAtTime(0, ctx.currentTime, .01);
    for (const source of sources) source.stop(ctx.currentTime + .05);
    window.setTimeout(() => mix.disconnect(), 70);
  };
}
