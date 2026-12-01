// src/cinema/fx/transitions.ts
var c1 = 1.70158;
var c3 = c1 + 1;
var EASES = {
  linear: { label: "Linear", fn: (t) => t },
  smooth: { label: "Smooth", fn: (t) => -(Math.cos(Math.PI * t) - 1) / 2 },
  cubic: { label: "Cubic", fn: (t) => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2 },
  quart: { label: "Quart", fn: (t) => t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2 },
  expo: { label: "Expo", fn: (t) => t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2 },
  circ: { label: "Circ", fn: (t) => t < 0.5 ? (1 - Math.sqrt(1 - (2 * t) ** 2)) / 2 : (Math.sqrt(1 - (-2 * t + 2) ** 2) + 1) / 2 },
  back: { label: "Overshoot", fn: (t) => 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2 },
  elastic: { label: "Elastic", fn: (t) => t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1 },
  snap: { label: "Snap", fn: (t) => 1 - (1 - t) ** 5 },
  anticipate: { label: "Anticipate", fn: (t) => c3 * t ** 3 - c1 * t ** 2 }
};
var EASE_IDS = Object.keys(EASES);
var DIR4 = ["left", "right", "up", "down"];
var DIR8 = [...DIR4, "up-left", "up-right", "down-left", "down-right"];
var VEC = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
  "up-left": [-1, -1],
  "up-right": [1, -1],
  "down-left": [-1, 1],
  "down-right": [1, 1]
};
var ANGLE = { up: 0, "up-right": 45, right: 90, "down-right": 135, down: 180, "down-left": 225, left: 270, "up-left": 315 };
var DIR_LABEL = { left: "Left", right: "Right", up: "Up", down: "Down", "up-left": "Up left", "up-right": "Up right", "down-left": "Down left", "down-right": "Down right" };
var clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
var bell = (t) => Math.sin(Math.PI * clamp(t));
var mask = (img) => ({ maskImage: img, WebkitMaskImage: img, maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat" });
var rand = (n) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};
var hidden = { opacity: 0 };
var ORIGINS = [
  { key: "center", label: "Center", v: "50% 50%" },
  { key: "tl", label: "Top left", v: "0% 0%" },
  { key: "tr", label: "Top right", v: "100% 0%" },
  { key: "bl", label: "Bottom left", v: "0% 100%" },
  { key: "br", label: "Bottom right", v: "100% 100%" }
];
var COLORS = { black: "#000", white: "#fff", crimson: "#c1272d", teal: "#0f766e", amber: "#f59e0b", ocean: "#1d4ed8" };
var LEAKS = { warm: "255,140,40", gold: "255,200,90", rose: "255,90,110", teal: "60,220,200", white: "255,255,255", burn: "255,80,0" };
var SHAPES = {
  diamond: [[0, -1], [1, 0], [0, 1], [-1, 0]],
  triangle: [[0, -1], [0.87, 0.5], [-0.87, 0.5]],
  hexagon: Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3), Math.sin(i * Math.PI / 3)]),
  star: Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.45 : 1;
    const a = i * Math.PI / 5 - Math.PI / 2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  }),
  cross: [[-0.3, -1], [0.3, -1], [0.3, -0.3], [1, -0.3], [1, 0.3], [0.3, 0.3], [0.3, 1], [-0.3, 1], [-0.3, 0.3], [-1, 0.3], [-1, -0.3], [-0.3, -0.3]],
  square: [[-1, -1], [1, -1], [1, 1], [-1, 1]]
};
var polygon = (pts, k, rot) => {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return `polygon(${pts.map(([x, y]) => `${50 + (x * c - y * s) * k * 50}% ${50 + (x * s + y * c) * k * 50}%`).join(",")})`;
};
var FAMILIES = [
  {
    id: "dissolve",
    name: "Dissolve",
    category: "Dissolves",
    variants: [
      { key: "classic", label: "Classic" },
      { key: "additive", label: "Additive" },
      { key: "film", label: "Film" }
    ],
    render: (p, raw, _d, v) => ({
      a: v.key === "additive" ? { filter: `brightness(${1 + bell(raw) * 0.7})` } : {},
      b: { opacity: clamp(p), filter: v.key === "film" ? `brightness(${1 + (rand(Math.floor(raw * 24)) - 0.5) * 0.35}) contrast(1.08)` : v.key === "additive" ? `brightness(${1 + bell(raw) * 0.7})` : void 0 }
    })
  },
  {
    id: "dip",
    name: "Dip to color",
    category: "Dissolves",
    variants: Object.keys(COLORS).map((k) => ({ key: k, label: k[0].toUpperCase() + k.slice(1), v: COLORS[k] })),
    render: (p, _r, _d, v) => ({ a: p < 0.5 ? {} : hidden, b: p < 0.5 ? hidden : {}, over: { background: String(v.v), opacity: clamp(1 - Math.abs(p * 2 - 1)) } })
  },
  {
    id: "blur",
    name: "Blur dissolve",
    category: "Dissolves",
    variants: [
      { key: "soft", label: "Soft", v: 8 },
      { key: "heavy", label: "Heavy", v: 22 }
    ],
    render: (p, _r, _d, v) => ({ a: { filter: `blur(${clamp(p) * Number(v.v)}px)` }, b: { opacity: clamp(p), filter: `blur(${(1 - clamp(p)) * Number(v.v)}px)` } })
  },
  {
    id: "push",
    name: "Push",
    category: "Motion",
    dirs: DIR8,
    variants: [
      { key: "plain", label: "Plain" },
      { key: "blur", label: "Motion blur" },
      { key: "depth", label: "Depth" }
    ],
    render: (p, raw, dir, v) => {
      const [dx, dy] = VEC[dir];
      const f = v.key === "blur" ? `blur(${bell(raw) * 10}px)` : void 0;
      const s = v.key === "depth" ? `scale(${1 - bell(raw) * 0.12})` : "";
      return {
        a: { transform: `translate(${dx * p * 100}%, ${dy * p * 100}%) ${s}`, filter: f },
        b: { transform: `translate(${dx * (p - 1) * 100}%, ${dy * (p - 1) * 100}%) ${s}`, filter: f }
      };
    }
  },
  {
    id: "slide",
    name: "Slide over",
    category: "Motion",
    dirs: DIR8,
    variants: [
      { key: "plain", label: "Plain" },
      { key: "shadow", label: "Shadow" }
    ],
    render: (p, _r, dir, v) => {
      const [dx, dy] = VEC[dir];
      return {
        a: { filter: `brightness(${1 - clamp(p) * 0.45})` },
        b: { transform: `translate(${dx * (p - 1) * 100}%, ${dy * (p - 1) * 100}%)`, boxShadow: v.key === "shadow" ? "0 0 60px 10px rgba(0,0,0,.65)" : void 0 }
      };
    }
  },
  {
    id: "reveal",
    name: "Slide reveal",
    category: "Motion",
    dirs: DIR8,
    variants: [
      { key: "plain", label: "Plain" },
      { key: "shadow", label: "Shadow" }
    ],
    render: (p, _r, dir, v) => {
      const [dx, dy] = VEC[dir];
      return {
        aOnTop: true,
        a: { transform: `translate(${dx * p * 100}%, ${dy * p * 100}%)`, boxShadow: v.key === "shadow" ? "0 0 60px 10px rgba(0,0,0,.65)" : void 0 },
        b: { filter: `brightness(${0.55 + clamp(p) * 0.45})` }
      };
    }
  },
  {
    id: "whip",
    name: "Whip pan",
    category: "Motion",
    dirs: DIR4,
    variants: [
      { key: "light", label: "Light", v: 14 },
      { key: "heavy", label: "Heavy", v: 32 }
    ],
    render: (p, raw, dir, v) => {
      const [dx, dy] = VEC[dir];
      const b = bell(raw) * Number(v.v);
      const st = dx ? `scaleX(${1 + bell(raw) * 0.3})` : `scaleY(${1 + bell(raw) * 0.3})`;
      return {
        a: { transform: `translate(${dx * p * 100}%, ${dy * p * 100}%) ${st}`, filter: `blur(${b}px)` },
        b: { transform: `translate(${dx * (p - 1) * 100}%, ${dy * (p - 1) * 100}%) ${st}`, filter: `blur(${b}px)` }
      };
    }
  },
  {
    id: "stretch",
    name: "Stretch",
    category: "Motion",
    dirs: DIR4,
    variants: [{ key: "plain", label: "Elastic" }],
    render: (p, _r, dir) => {
      const horiz = dir === "left" || dir === "right";
      const oa = { left: "left center", right: "right center", up: "center top", down: "center bottom" }[dir];
      const ob = { left: "right center", right: "left center", up: "center bottom", down: "center top" }[dir];
      const k = clamp(p);
      return {
        a: { transformOrigin: oa, transform: horiz ? `scaleX(${1 - k})` : `scaleY(${1 - k})`, opacity: 1 - k * 0.3 },
        b: { transformOrigin: ob, transform: horiz ? `scaleX(${k})` : `scaleY(${k})` }
      };
    }
  },
  {
    id: "wipe",
    name: "Wipe",
    category: "Wipes",
    dirs: DIR8,
    variants: [
      { key: "hard", label: "Hard", v: 0.4 },
      { key: "soft", label: "Soft", v: 14 },
      { key: "feather", label: "Feather", v: 40 }
    ],
    render: (p, _r, dir, v) => {
      const s = Number(v.v);
      const pos = p * (100 + s);
      return { a: {}, b: mask(`linear-gradient(${ANGLE[dir]}deg, #000 ${pos - s}%, transparent ${pos}%)`) };
    }
  },
  {
    id: "linewipe",
    name: "Line wipe",
    category: "Wipes",
    dirs: DIR4,
    variants: ["white", "amber", "teal", "crimson"].map((k) => ({ key: k, label: k[0].toUpperCase() + k.slice(1), v: COLORS[k] })),
    render: (p, _r, dir, v) => {
      const pos = clamp(p, 0, 1) * 102;
      const ang = ANGLE[dir];
      return {
        a: {},
        b: mask(`linear-gradient(${ang}deg, #000 ${pos - 1}%, transparent ${pos - 1}%)`),
        over: { background: `linear-gradient(${ang}deg, transparent ${pos - 1.5}%, ${v.v} ${pos - 1.5}%, ${v.v} ${pos}%, transparent ${pos}%)` }
      };
    }
  },
  {
    id: "blinds",
    name: "Blinds",
    category: "Wipes",
    dirs: DIR4,
    variants: [
      { key: "6", label: "6 slats", v: 6 },
      { key: "12", label: "12 slats", v: 12 },
      { key: "24", label: "24 slats", v: 24 }
    ],
    render: (p, _r, dir, v) => {
      const period = 100 / Number(v.v);
      const w = clamp(p) * period;
      return { a: {}, b: mask(`repeating-linear-gradient(${ANGLE[dir]}deg, #000 0 ${w}%, transparent ${w}% ${period}%)`) };
    }
  },
  {
    id: "barn",
    name: "Barn door",
    category: "Wipes",
    variants: [
      { key: "h-open", label: "Horizontal open" },
      { key: "v-open", label: "Vertical open" },
      { key: "h-close", label: "Horizontal close" },
      { key: "v-close", label: "Vertical close" }
    ],
    render: (p, _r, _d, v) => {
      const k = clamp(p) * 50;
      if (v.key === "h-open") return { a: {}, b: { clipPath: `inset(0 ${50 - k}% 0 ${50 - k}%)` } };
      if (v.key === "v-open") return { a: {}, b: { clipPath: `inset(${50 - k}% 0 ${50 - k}% 0)` } };
      if (v.key === "h-close") return { aOnTop: true, a: { clipPath: `inset(0 ${k}% 0 ${k}%)` }, b: {} };
      return { aOnTop: true, a: { clipPath: `inset(${k}% 0 ${k}% 0)` }, b: {} };
    }
  },
  {
    id: "clock",
    name: "Clock wipe",
    category: "Wipes",
    variants: ORIGINS.flatMap((o) => [
      { key: `${o.key}-cw`, label: `${o.label} clockwise`, v: `${o.v}|1` },
      { key: `${o.key}-ccw`, label: `${o.label} counter`, v: `${o.v}|-1` }
    ]),
    render: (p, _r, _d, v) => {
      const [at, sgn] = String(v.v).split("|");
      const deg = clamp(p) * 360;
      return { a: {}, b: mask(sgn === "1" ? `conic-gradient(from 0deg at ${at}, #000 ${deg}deg, transparent ${deg + 0.5}deg)` : `conic-gradient(from 0deg at ${at}, transparent ${360 - deg}deg, #000 ${360 - deg + 0.5}deg)`) };
    }
  },
  {
    id: "iris",
    name: "Iris",
    category: "Shapes",
    variants: [...ORIGINS, { key: "top", label: "Top", v: "50% 0%" }, { key: "bottom", label: "Bottom", v: "50% 100%" }].flatMap((o) => [
      { key: `${o.key}-hard`, label: `${o.label}`, v: `${o.v}|0.5` },
      { key: `${o.key}-soft`, label: `${o.label} soft`, v: `${o.v}|18` }
    ]),
    render: (p, _r, _d, v) => {
      const [at, s] = String(v.v).split("|");
      const r = p * (100 + Number(s));
      return { a: {}, b: mask(`radial-gradient(circle at ${at}, #000 ${r - Number(s)}%, transparent ${r}%)`) };
    }
  },
  {
    id: "shape",
    name: "Shape reveal",
    category: "Shapes",
    variants: Object.keys(SHAPES).flatMap((k) => [
      { key: k, label: k[0].toUpperCase() + k.slice(1) },
      { key: `${k}-spin`, label: `${k[0].toUpperCase() + k.slice(1)} spin` }
    ]),
    render: (p, _r, _d, v) => {
      const [shape, spin] = v.key.split("-");
      return { a: {}, b: { clipPath: polygon(SHAPES[shape], Math.max(0, p) * 2.6, spin ? (1 - p) * Math.PI : 0) } };
    }
  },
  {
    id: "ink",
    name: "Ink bloom",
    category: "Organic",
    variants: Array.from({ length: 6 }, (_, i) => i).flatMap((i) => [
      { key: `s${i}`, label: `Pattern ${i + 1}`, v: `${i}|4` },
      { key: `s${i}-soft`, label: `Pattern ${i + 1} soft`, v: `${i}|22` }
    ]),
    render: (p, _r, _d, v) => {
      const [seed, s] = String(v.v).split("|").map(Number);
      const layers = Array.from({ length: 5 }, (_, i) => {
        const x = rand(seed * 11 + i) * 100;
        const y = rand(seed * 7 + i * 3) * 100;
        const r = clamp(p * 1.2 - i * 0.05) * (90 + rand(i + seed) * 40);
        return `radial-gradient(circle at ${x}% ${y}%, #000 ${Math.max(0, r - s)}%, transparent ${r}%)`;
      });
      return { a: {}, b: { ...mask(layers.join(",")), opacity: p > 0.98 ? 1 : void 0 } };
    }
  },
  {
    id: "leak",
    name: "Light leak",
    category: "Light",
    variants: Object.keys(LEAKS).flatMap(
      (c) => [
        { k: "left", at: "0% 40%" },
        { k: "right", at: "100% 50%" },
        { k: "center", at: "50% 50%" }
      ].map((o) => ({ key: `${c}-${o.k}`, label: `${c[0].toUpperCase() + c.slice(1)} ${o.k}`, v: `${LEAKS[c]}|${o.at}` }))
    ),
    render: (p, raw, _d, v) => {
      const [rgb, at] = String(v.v).split("|");
      const b = bell(raw);
      return {
        a: { filter: `brightness(${1 + b * 0.5})` },
        b: { opacity: clamp((p - 0.3) / 0.4), filter: `brightness(${1 + b * 0.5})` },
        over: { background: `radial-gradient(ellipse at ${at}, rgba(${rgb},${b}) 0%, rgba(${rgb},${b * 0.5}) 35%, transparent 75%)`, mixBlendMode: "screen" }
      };
    }
  },
  {
    id: "flash",
    name: "Flash",
    category: "Light",
    variants: [
      { key: "white", label: "White", v: "#fff" },
      { key: "warm", label: "Warm", v: "#ffd9a0" },
      { key: "cool", label: "Cool", v: "#bfe6ff" }
    ],
    render: (p, raw, _d, v) => ({ a: p < 0.5 ? {} : hidden, b: p < 0.5 ? hidden : {}, over: { background: String(v.v), opacity: bell(raw) ** 2 } })
  },
  {
    id: "zoom",
    name: "Zoom",
    category: "Camera",
    variants: ORIGINS.flatMap((o) => [
      { key: `${o.key}-in`, label: `In ${o.label.toLowerCase()}`, v: `${o.v}|in` },
      { key: `${o.key}-out`, label: `Out ${o.label.toLowerCase()}`, v: `${o.v}|out` },
      { key: `${o.key}-blur`, label: `Blur ${o.label.toLowerCase()}`, v: `${o.v}|blur` },
      { key: `${o.key}-twist`, label: `Twist ${o.label.toLowerCase()}`, v: `${o.v}|twist` }
    ]),
    render: (p, raw, _d, v) => {
      const [origin, mode] = String(v.v).split("|");
      const k = clamp(p);
      const blur = mode === "blur" ? `blur(${bell(raw) * 16}px)` : void 0;
      const rot = mode === "twist" ? 45 : 0;
      if (mode === "out")
        return { a: { transformOrigin: origin, transform: `scale(${1 - k * 0.6})`, opacity: 1 - k }, b: { transformOrigin: origin, transform: `scale(${1.6 - k * 0.6})`, opacity: k } };
      return {
        a: { transformOrigin: origin, transform: `scale(${1 + k * 2}) rotate(${k * rot}deg)`, opacity: 1 - k, filter: blur },
        b: { transformOrigin: origin, transform: `scale(${0.4 + k * 0.6}) rotate(${(k - 1) * rot}deg)`, opacity: k, filter: blur }
      };
    }
  },
  {
    id: "spin",
    name: "Spin",
    category: "Camera",
    variants: [
      { key: "cw", label: "Clockwise", v: "1|1" },
      { key: "ccw", label: "Counter", v: "-1|1" },
      { key: "cw-flat", label: "Clockwise flat", v: "1|0" },
      { key: "ccw-flat", label: "Counter flat", v: "-1|0" }
    ],
    render: (p, _r, _d, v) => {
      const [sgn, zoom] = String(v.v).split("|").map(Number);
      const k = clamp(p);
      return {
        a: { transform: `rotate(${sgn * p * 180}deg) scale(${1 - k * 0.5 * zoom})`, opacity: 1 - k },
        b: { transform: `rotate(${sgn * (p - 1) * 180}deg) scale(${1 - (1 - k) * 0.5 * zoom})`, opacity: k }
      };
    }
  },
  {
    id: "flip",
    name: "3D flip",
    category: "3D",
    variants: [
      { key: "h", label: "Horizontal", v: "Y" },
      { key: "v", label: "Vertical", v: "X" }
    ],
    render: (p, _r, _d, v) => {
      const ax = String(v.v);
      return p < 0.5 ? { a: { transform: `perspective(1200px) rotate${ax}(${p * 180}deg)`, filter: `brightness(${1 - p})` }, b: hidden } : { a: hidden, b: { transform: `perspective(1200px) rotate${ax}(${(p - 1) * 180}deg)`, filter: `brightness(${p})` } };
    }
  },
  {
    id: "cube",
    name: "3D cube",
    category: "3D",
    dirs: DIR4,
    variants: [{ key: "plain", label: "Cube" }],
    render: (p, _r, dir) => {
      const k = clamp(p);
      const horiz = dir === "left" || dir === "right";
      const s = dir === "left" || dir === "up" ? 1 : -1;
      const ax = horiz ? "Y" : "X";
      const [oa, ob] = horiz ? s > 0 ? ["right center", "left center"] : ["left center", "right center"] : s > 0 ? ["center bottom", "center top"] : ["center top", "center bottom"];
      const tr = horiz ? `translateX(${-s * k * 100}%)` : `translateY(${-s * k * 100}%)`;
      const tb = horiz ? `translateX(${s * (1 - k) * 100}%)` : `translateY(${s * (1 - k) * 100}%)`;
      const sign = horiz ? 1 : -1;
      return {
        a: { transformOrigin: oa, transform: `perspective(1400px) ${tr} rotate${ax}(${-s * sign * k * 90}deg)`, filter: `brightness(${1 - k * 0.6})` },
        b: { transformOrigin: ob, transform: `perspective(1400px) ${tb} rotate${ax}(${s * sign * (1 - k) * 90}deg)`, filter: `brightness(${0.4 + k * 0.6})` }
      };
    }
  },
  {
    id: "glitch",
    name: "Glitch",
    category: "Digital",
    variants: [
      { key: "slices", label: "Slices" },
      { key: "rgb", label: "RGB split" },
      { key: "blocks", label: "Blocks" },
      { key: "strobe", label: "Strobe" }
    ],
    render: (p, raw, _d, v) => {
      const step = Math.floor(raw * 18);
      const j = (rand(step) - 0.5) * 2;
      const b = bell(raw);
      const rgb = `drop-shadow(${b * 10}px 0 0 rgba(255,0,60,.75)) drop-shadow(${-b * 10}px 0 0 rgba(0,220,255,.75))`;
      if (v.key === "rgb") return { a: { filter: rgb, transform: `translateX(${j * b * 3}%)` }, b: { opacity: raw > 0.5 ? 1 : 0, filter: rgb, transform: `translateX(${-j * b * 3}%)` } };
      if (v.key === "strobe") return { a: step % 2 ? hidden : {}, b: step % 2 || raw > 0.85 ? { filter: `contrast(${1 + b})` } : hidden };
      const top = rand(step + 1) * 80;
      const h = 6 + rand(step + 2) * 30;
      const band = v.key === "blocks" ? `inset(${top}% ${rand(step + 3) * 50}% ${Math.max(0, 100 - top - h)}% ${rand(step + 4) * 40}%)` : `inset(${top}% 0 ${Math.max(0, 100 - top - h)}% 0)`;
      return {
        a: { filter: `hue-rotate(${j * b * 90}deg)` },
        b: raw > 0.7 ? { filter: `hue-rotate(${(1 - raw) * 200}deg)` } : { clipPath: band, transform: `translateX(${j * 8}%)`, filter: rgb }
      };
    }
  },
  {
    id: "shutter",
    name: "Shutter",
    category: "Camera",
    variants: [
      { key: "h", label: "Horizontal", v: 180 },
      { key: "v", label: "Vertical", v: 90 },
      { key: "d", label: "Diagonal", v: 135 }
    ],
    render: (p, _r, _d, v) => {
      const c = 50 * clamp(1 - Math.abs(p * 2 - 1));
      return { a: p < 0.5 ? {} : hidden, b: p < 0.5 ? hidden : {}, over: { background: `linear-gradient(${v.v}deg, #000 0 ${c}%, transparent ${c}% ${100 - c}%, #000 ${100 - c}% 100%)` } };
    }
  }
];
var FAMILY_BY_ID = new Map(FAMILIES.map((f) => [f.id, f]));
function buildCatalog() {
  const out = [];
  for (const f of FAMILIES) {
    for (const dir of f.dirs ?? [null]) {
      for (const v of f.variants) {
        for (const e of EASE_IDS) {
          const parts = [f.name, dir && DIR_LABEL[dir], f.variants.length > 1 && v.label].filter(Boolean).join(" \xB7 ");
          const name = `${parts} \xB7 ${EASES[e].label}`;
          out.push({ id: [f.id, dir ?? "_", v.key, e].join("."), name, family: f.id, familyName: f.name, category: f.category, ease: e, search: `${name} ${f.category}`.toLowerCase() });
        }
      }
    }
  }
  return out;
}
var TRANSITIONS_CATALOG = buildCatalog();
var BY_ID = new Map(TRANSITIONS_CATALOG.map((t) => [t.id, t]));
var TRANSITION_FAMILIES = FAMILIES.map((f) => ({ id: f.id, name: f.name, category: f.category, count: TRANSITIONS_CATALOG.filter((t) => t.family === f.id).length }));
var TRANSITION_CATEGORIES = [...new Set(FAMILIES.map((f) => f.category))];

// src/cinema/fx/looks.ts
var LOOKS = [
  { id: "kodak-2383", name: "Print 2383", category: "Film stock", g: { contrast: 1.12, saturate: 1.05, sepia: 0.12, tint: "#1d3a4a", blend: "soft-light", tintOpacity: 0.35 } },
  { id: "portra", name: "Portrait 400", category: "Film stock", g: { brightness: 1.05, contrast: 0.95, saturate: 0.92, sepia: 0.15, tint: "#ffd6b0", blend: "soft-light", tintOpacity: 0.35 } },
  { id: "ektar", name: "Vivid 100", category: "Film stock", g: { contrast: 1.1, saturate: 1.35, tint: "#ff6a3d", blend: "soft-light", tintOpacity: 0.15 } },
  { id: "cinestill", name: "Tungsten 800", category: "Film stock", g: { contrast: 1.08, saturate: 1.1, hue: -8, tint: "#2b4cff", blend: "soft-light", tintOpacity: 0.25 } },
  { id: "fuji-eterna", name: "Eterna", category: "Film stock", g: { contrast: 0.9, saturate: 0.78, tint: "#5f8a7a", blend: "soft-light", tintOpacity: 0.3 } },
  { id: "teal-orange", name: "Teal & orange", category: "Blockbuster", g: { contrast: 1.18, saturate: 1.2, tint: "#007a8a", blend: "overlay", tintOpacity: 0.28 } },
  { id: "desert-epic", name: "Desert epic", category: "Blockbuster", g: { contrast: 1.15, saturate: 1.1, sepia: 0.35, tint: "#ff9a3c", blend: "soft-light", tintOpacity: 0.35 } },
  { id: "matrix", name: "Code green", category: "Blockbuster", g: { contrast: 1.15, saturate: 0.7, hue: 40, tint: "#1aff6a", blend: "soft-light", tintOpacity: 0.28 } },
  { id: "arctic", name: "Arctic steel", category: "Blockbuster", g: { contrast: 1.12, saturate: 0.6, tint: "#5fa8ff", blend: "soft-light", tintOpacity: 0.4 } },
  { id: "bleach", name: "Bleach bypass", category: "Blockbuster", g: { contrast: 1.35, saturate: 0.45, brightness: 1.04 } },
  { id: "noir", name: "Noir", category: "Monochrome", g: { grayscale: 1, contrast: 1.45, brightness: 0.95 } },
  { id: "silver", name: "Silver gelatin", category: "Monochrome", g: { grayscale: 1, contrast: 1.1, brightness: 1.05, sepia: 0.08 } },
  { id: "selenium", name: "Selenium tone", category: "Monochrome", g: { grayscale: 1, contrast: 1.2, tint: "#6a4a6a", blend: "color", tintOpacity: 0.35 } },
  { id: "cyanotype", name: "Cyanotype", category: "Monochrome", g: { grayscale: 1, contrast: 1.1, tint: "#1b4f9c", blend: "color", tintOpacity: 0.7 } },
  { id: "sepia", name: "Sepia", category: "Vintage", g: { sepia: 0.85, contrast: 1.05, brightness: 1.02 } },
  { id: "super8", name: "Super 8", category: "Vintage", g: { contrast: 1.15, saturate: 1.2, sepia: 0.3, brightness: 1.05, tint: "#ffb347", blend: "soft-light", tintOpacity: 0.3 } },
  { id: "faded70", name: "Faded 70s", category: "Vintage", g: { contrast: 0.82, saturate: 0.85, sepia: 0.25, brightness: 1.08, tint: "#c76b3d", blend: "screen", tintOpacity: 0.12 } },
  { id: "polaroid", name: "Instant", category: "Vintage", g: { contrast: 0.9, saturate: 0.9, brightness: 1.1, tint: "#7fd3c4", blend: "soft-light", tintOpacity: 0.3 } },
  { id: "vhs", name: "Home video", category: "Vintage", g: { contrast: 1.1, saturate: 1.4, hue: -6, brightness: 1.05, tint: "#ff00aa", blend: "soft-light", tintOpacity: 0.1 } },
  { id: "neon-noir", name: "Neon noir", category: "Stylized", g: { contrast: 1.25, saturate: 1.5, tint: "#ff2d95", blend: "soft-light", tintOpacity: 0.35 } },
  { id: "day-night", name: "Day for night", category: "Stylized", g: { brightness: 0.62, contrast: 1.2, saturate: 0.55, tint: "#1c3b8a", blend: "multiply", tintOpacity: 0.55 } },
  { id: "infrared", name: "Infrared", category: "Stylized", g: { hue: 180, saturate: 1.4, contrast: 1.1 } },
  { id: "pastel", name: "Dream pastel", category: "Stylized", g: { brightness: 1.12, contrast: 0.85, saturate: 0.8, tint: "#ffc2e0", blend: "screen", tintOpacity: 0.2 } },
  { id: "crimson", name: "Crimson tide", category: "Stylized", g: { contrast: 1.2, saturate: 1.1, tint: "#c1121f", blend: "soft-light", tintOpacity: 0.45 } },
  { id: "cross", name: "Cross process", category: "Stylized", g: { contrast: 1.25, saturate: 1.3, hue: 12, tint: "#d4ff3a", blend: "soft-light", tintOpacity: 0.25 } },
  { id: "golden", name: "Golden hour", category: "Natural", g: { brightness: 1.05, saturate: 1.15, sepia: 0.2, tint: "#ffb057", blend: "soft-light", tintOpacity: 0.35 } },
  { id: "overcast", name: "Overcast", category: "Natural", g: { contrast: 0.92, saturate: 0.75, brightness: 1.02, tint: "#9fb3c8", blend: "soft-light", tintOpacity: 0.25 } },
  { id: "forest", name: "Forest", category: "Natural", g: { contrast: 1.05, saturate: 1.1, hue: 8, tint: "#2f6b3a", blend: "soft-light", tintOpacity: 0.3 } }
];
var LOOK_BY_ID = new Map(LOOKS.map((l) => [l.id, l]));
var GRAIN = `url("data:image/svg+xml;utf8,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 1.2 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>")}")`;
var STACKS = [
  { id: "super8-home", name: "Super 8 home movie", desc: "Warm stock, heavy grain, gate weave, dust", look: "super8", lookAmount: 1, effects: [{ id: "grain", amount: 1 }, { id: "gatewave", amount: 1 }, { id: "dust", amount: 0.65 }, { id: "vignette", amount: 0.65 }, { id: "flicker", amount: 0.65 }] },
  { id: "scope-epic", name: "Scope blockbuster", desc: "Teal and orange, letterbox, flare", look: "teal-orange", lookAmount: 0.8, effects: [{ id: "letterbox", amount: 0.65 }, { id: "flare", amount: 0.65 }, { id: "vignette", amount: 0.35 }, { id: "grain", amount: 0.35 }] },
  { id: "noir-1947", name: "Noir 1947", desc: "High contrast mono, grain, flicker", look: "noir", lookAmount: 1, effects: [{ id: "grain", amount: 0.65 }, { id: "vignette", amount: 1 }, { id: "flicker", amount: 0.35 }, { id: "dust", amount: 0.35 }] },
  { id: "vhs-tape", name: "VHS tape", desc: "Home video color, scanlines, chroma", look: "vhs", lookAmount: 1, effects: [{ id: "scanlines", amount: 0.65 }, { id: "chroma", amount: 1 }, { id: "shake", amount: 0.35 }, { id: "grain", amount: 0.35 }] },
  { id: "neon-city", name: "Neon city", desc: "Magenta grade, bloom, anamorphic streak", look: "neon-noir", lookAmount: 0.85, effects: [{ id: "bloom", amount: 0.65 }, { id: "flare", amount: 1 }, { id: "chroma", amount: 0.35 }] },
  { id: "documentary", name: "Documentary handheld", desc: "Natural grade with operator shake", look: "overcast", lookAmount: 0.6, effects: [{ id: "shake", amount: 0.65 }, { id: "grain", amount: 0.35 }] },
  { id: "dream", name: "Dream sequence", desc: "Pastel lift, bloom, drifting leaks", look: "pastel", lookAmount: 1, effects: [{ id: "bloom", amount: 1 }, { id: "leaks", amount: 0.65 }, { id: "vignette", amount: 0.35 }] },
  { id: "horror", name: "Horror bleach", desc: "Bleach bypass, flicker, heavy vignette", look: "bleach", lookAmount: 1, effects: [{ id: "flicker", amount: 1 }, { id: "vignette", amount: 1 }, { id: "grain", amount: 0.65 }, { id: "shake", amount: 0.35 }] },
  { id: "miniature", name: "Miniature world", desc: "Vivid stock with tilt shift", look: "ektar", lookAmount: 0.8, effects: [{ id: "tiltshift", amount: 1 }, { id: "vignette", amount: 0.35 }] },
  { id: "desert-road", name: "Desert road movie", desc: "Sun-baked grade, letterbox, leaks", look: "desert-epic", lookAmount: 0.9, effects: [{ id: "letterbox", amount: 0.65 }, { id: "leaks", amount: 0.35 }, { id: "grain", amount: 0.35 }] },
  { id: "night-ops", name: "Night ops", desc: "Day for night with scanlines", look: "day-night", lookAmount: 1, effects: [{ id: "scanlines", amount: 0.35 }, { id: "vignette", amount: 0.65 }, { id: "grain", amount: 0.65 }] },
  { id: "zine", name: "Print zine", desc: "Faded stock with halftone screen", look: "faded70", lookAmount: 1, effects: [{ id: "halftone", amount: 0.65 }, { id: "grain", amount: 0.35 }] }
];

// src/cinema/fx/titles.ts
var FONTS = [
  { family: "Inter", category: "Sans", weights: [400, 700] },
  { family: "Space Grotesk", category: "Sans", weights: [400, 700] },
  { family: "Montserrat", category: "Sans", weights: [400, 800] },
  { family: "Sora", category: "Sans", weights: [400, 700] },
  { family: "Manrope", category: "Sans", weights: [400, 800] },
  { family: "Outfit", category: "Sans", weights: [300, 700] },
  { family: "Syne", category: "Sans", weights: [400, 800] },
  { family: "Unbounded", category: "Display", weights: [400, 800] },
  { family: "Bebas Neue", category: "Display", weights: [400] },
  { family: "Anton", category: "Display", weights: [400] },
  { family: "Oswald", category: "Display", weights: [300, 700] },
  { family: "Archivo Black", category: "Display", weights: [400] },
  { family: "Big Shoulders Display", category: "Display", weights: [400, 900] },
  { family: "Abril Fatface", category: "Display", weights: [400] },
  { family: "Righteous", category: "Display", weights: [400] },
  { family: "Monoton", category: "Display", weights: [400] },
  { family: "Orbitron", category: "Display", weights: [400, 900] },
  { family: "Rubik Mono One", category: "Display", weights: [400] },
  { family: "Playfair Display", category: "Serif", weights: [400, 800] },
  { family: "Cormorant Garamond", category: "Serif", weights: [300, 700] },
  { family: "DM Serif Display", category: "Serif", weights: [400] },
  { family: "Instrument Serif", category: "Serif", weights: [400] },
  { family: "Fraunces", category: "Serif", weights: [300, 800] },
  { family: "Libre Baskerville", category: "Serif", weights: [400, 700] },
  { family: "Cinzel", category: "Serif", weights: [400, 800] },
  { family: "Bodoni Moda", category: "Serif", weights: [400, 800] },
  { family: "IBM Plex Mono", category: "Mono", weights: [400, 700] },
  { family: "Space Mono", category: "Mono", weights: [400, 700] },
  { family: "Major Mono Display", category: "Mono", weights: [400] },
  { family: "JetBrains Mono", category: "Mono", weights: [400, 700] },
  { family: "Permanent Marker", category: "Script", weights: [400] },
  { family: "Caveat", category: "Script", weights: [400, 700] }
];
var heavy = (family) => Math.max(...FONTS.find((x) => x.family === family)?.weights ?? [700]);
var TREATMENTS = [
  { id: "clean", name: "Clean", style: (f, c) => ({ fontWeight: heavy(f), color: c, textShadow: "0 2px 18px rgba(0,0,0,.45)" }) },
  { id: "caps", name: "Wide caps", upper: true, style: (f, c) => ({ fontWeight: heavy(f), color: c, letterSpacing: "0.32em" }) },
  { id: "outline", name: "Outline", upper: true, style: (f, c) => ({ fontWeight: heavy(f), color: "transparent", WebkitTextStroke: `0.04em ${c}` }) },
  { id: "neon", name: "Neon", style: (f, c) => ({ fontWeight: heavy(f), color: "#fff", textShadow: `0 0 0.05em #fff, 0 0 0.2em ${c}, 0 0 0.45em ${c}, 0 0 0.9em ${c}` }) },
  { id: "chrome", name: "Chrome", upper: true, style: (f) => ({ fontWeight: heavy(f), backgroundImage: "linear-gradient(180deg,#fff 0%,#c9ced6 45%,#5b616b 52%,#e8ebf0 70%,#8b929c 100%)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", filter: "drop-shadow(0 3px 6px rgba(0,0,0,.5))" }) },
  { id: "sunset", name: "Gradient", style: (f, c) => ({ fontWeight: heavy(f), backgroundImage: `linear-gradient(100deg, ${c}, #ff7a59 55%, #ffd166)`, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }) },
  { id: "long", name: "Long shadow", upper: true, style: (f, c) => ({ fontWeight: heavy(f), color: c, textShadow: Array.from({ length: 14 }, (_, i) => `${(i + 1) * 0.012}em ${(i + 1) * 0.012}em 0 rgba(0,0,0,${0.5 - i * 0.03})`).join(",") }) },
  { id: "rgb", name: "RGB split", upper: true, style: (f, c) => ({ fontWeight: heavy(f), color: c, textShadow: "0.04em 0 0 rgba(255,0,70,.85), -0.04em 0 0 rgba(0,220,255,.85)" }) },
  { id: "emboss", name: "Letterpress", style: (f, c) => ({ fontWeight: heavy(f), color: c, textShadow: "0 -1px 0 rgba(0,0,0,.6), 0 1px 0 rgba(255,255,255,.25)", opacity: 0.92 }) },
  { id: "editorial", name: "Editorial italic", style: (_f, c) => ({ fontWeight: 400, fontStyle: "italic", color: c, letterSpacing: "-0.02em" }) },
  { id: "box", name: "Highlight box", style: (f, c) => ({ fontWeight: heavy(f), color: "#0b0b0c", background: c, padding: "0.08em 0.3em", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }) },
  { id: "bar", name: "Lower third bar", style: (f, c) => ({ fontWeight: heavy(f), color: "#fff", borderLeft: `0.12em solid ${c}`, paddingLeft: "0.4em", background: "linear-gradient(90deg, rgba(0,0,0,.7), rgba(0,0,0,0))" }) },
  { id: "glow", name: "Soft glow", style: (f, c) => ({ fontWeight: heavy(f), color: c, textShadow: `0 0 0.6em ${c}88, 0 0 1.4em ${c}44` }) },
  { id: "cut", name: "Knockout", upper: true, style: (f) => ({ fontWeight: heavy(f), color: "#000", background: "#fff", mixBlendMode: "screen", padding: "0 0.2em" }) }
];
var ANIMS = [
  { id: "fade-up", name: "Fade up" },
  { id: "mask", name: "Mask reveal" },
  { id: "track", name: "Tracking in" },
  { id: "blur", name: "Blur in" },
  { id: "pop", name: "Spring pop" },
  { id: "stagger", name: "Letter cascade", perChar: true },
  { id: "slide", name: "Slide in" },
  { id: "flicker", name: "Flicker on", perChar: true },
  { id: "flip", name: "3D flip", perChar: true },
  { id: "type", name: "Typewriter", perChar: true },
  { id: "zoom", name: "Zoom settle" },
  { id: "wave", name: "Wave", perChar: true }
];
var TITLE_COLORS = ["#f5f1e8", "#ffffff", "#f2b544", "#2dd4bf", "#ef4444", "#60a5fa", "#a3e635", "#fb7185"];
var newTitle = (patch = {}) => ({
  text: "Title",
  sub: "",
  font: "Space Grotesk",
  treatment: "clean",
  anim: "fade-up",
  position: "center",
  color: TITLE_COLORS[0],
  size: 7,
  ...patch
});
var TITLE_CATALOG = FONTS.flatMap(
  (f) => TREATMENTS.flatMap(
    (t) => ANIMS.map((a) => {
      const name = `${f.family} \xB7 ${t.name} \xB7 ${a.name}`;
      return { id: `${f.family}|${t.id}|${a.id}`, font: f.family, treatment: t.id, anim: a.id, name, search: `${name} ${f.category}`.toLowerCase(), category: f.category };
    })
  )
);

// .check/seed.ts
import { writeFileSync } from "node:fs";
var fam = (f) => TRANSITIONS_CATALOG.find((t) => t.family === f).id;
var fams = ["iris", "ink", "whip", "cube", "glitch", "clock"];
var plates = ["gradient-meshes.ember-0", "skies.7-sun", "gradient-meshes.lagoon-2", "skies.7-sun", "gradient-meshes.ember-0", "gradient-meshes.lagoon-2", "skies.7-sun"];
var anims = ["mask", "stagger", "track", "flip", "pop", "wave", "blur"];
var shots = plates.map((plate, i) => ({
  id: `s${i}`,
  title: `Shot ${i + 1}`,
  action: "",
  framing: "WS",
  angle: "Eye level",
  move: ["Push in", "Pan left", "Orbit", "Handheld", "Tilt up", "Pull out", "Static"][i],
  lens: 35,
  duration: 2,
  lighting: "",
  audio: "",
  transition: "Cut",
  fx: {
    plate,
    transition: fams[i] ? fam(fams[i]) : void 0,
    transitionDur: 0.8,
    look: LOOKS[i * 3].id,
    lookAmount: 1,
    effects: STACKS[i].effects,
    title: newTitle({ text: `Chapter ${i + 1}`, sub: "Intelligence in motion", anim: anims[i], treatment: ["clean", "neon", "chrome", "outline", "rgb", "long", "glow"][i], font: ["Anton", "Syne", "Cinzel", "Bebas Neue", "Orbitron", "Playfair Display", "Unbounded"][i] })
  }
}));
var project = { id: "test", title: "Render test", logline: "", aspect: "2.39:1", look: "", shots, updatedAt: Date.now() };
writeFileSync(".check/seed.json", JSON.stringify({ project, fams: fams.map(fam), looks: shots.map((s) => s.fx.look) }));
