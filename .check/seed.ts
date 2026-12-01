import { TRANSITIONS_CATALOG } from '../src/cinema/fx/transitions';
import { LOOKS, STACKS } from '../src/cinema/fx/looks';
import { newTitle } from '../src/cinema/fx/titles';
import { writeFileSync } from 'node:fs';

const fam = (f: string) => TRANSITIONS_CATALOG.find((t) => t.family === f)!.id;
const fams = ['iris', 'ink', 'whip', 'cube', 'glitch', 'clock'];
const plates = ['gradient-meshes.ember-0', 'skies.7-sun', 'gradient-meshes.lagoon-2', 'skies.7-sun', 'gradient-meshes.ember-0', 'gradient-meshes.lagoon-2', 'skies.7-sun'];
const anims = ['mask', 'stagger', 'track', 'flip', 'pop', 'wave', 'blur'] as const;
const shots = plates.map((plate, i) => ({
  id: `s${i}`,
  title: `Shot ${i + 1}`,
  action: '',
  framing: 'WS',
  angle: 'Eye level',
  move: ['Push in', 'Pan left', 'Orbit', 'Handheld', 'Tilt up', 'Pull out', 'Static'][i],
  lens: 35,
  duration: 2,
  lighting: '',
  audio: '',
  transition: 'Cut',
  fx: {
    plate,
    transition: fams[i] ? fam(fams[i]) : undefined,
    transitionDur: 0.8,
    look: LOOKS[i * 3].id,
    lookAmount: 1,
    effects: STACKS[i].effects,
    title: newTitle({ text: `Chapter ${i + 1}`, sub: 'Intelligence in motion', anim: anims[i], treatment: ['clean', 'neon', 'chrome', 'outline', 'rgb', 'long', 'glow'][i], font: ['Anton', 'Syne', 'Cinzel', 'Bebas Neue', 'Orbitron', 'Playfair Display', 'Unbounded'][i] }),
  },
}));
const project = { id: 'test', title: 'Render test', logline: '', aspect: '2.39:1', look: '', shots, updatedAt: Date.now() };
writeFileSync('.check/seed.json', JSON.stringify({ project, fams: fams.map(fam), looks: shots.map((s) => s.fx.look) }));
