// SPDX-License-Identifier: GPL-3.0-only
function pitch(samples, rate) {
  const step = Math.max(1, Math.floor(rate / 12000)),
    n = Math.floor(samples.length / step),
    sr = rate / step;
  const x = new Float64Array(n);
  let mean = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < step; j++) x[i] += samples[i * step + j] / step;
    mean += x[i] / n;
  }
  let energy = 0;
  for (let i = 0; i < n; i++) {
    x[i] -= mean;
    energy += (x[i] * x[i]) / n;
  }
  const rms = Math.sqrt(energy);
  if (!Number.isFinite(rms) || rms < 0.004) return null;
  const low = Math.max(2, Math.floor(sr / 1350)),
    high = Math.min(Math.floor(sr / 65), Math.floor(n / 2) - 1);
  if (high <= low) return null;
  const d = new Float64Array(high + 1);
  let running = 0;
  d[0] = 1;
  for (let t = 1; t <= high; t++) {
    let v = 0;
    for (let i = 0; i < n - high; i++) {
      const z = x[i] - x[i + t];
      v += z * z;
    }
    running += v;
    d[t] = running ? (v * t) / running : 1;
  }
  let lag = -1;
  for (let t = low; t < high; t++) {
    if (d[t] < 0.15) {
      while (t < high && d[t + 1] < d[t]) t++;
      lag = t;
      break;
    }
  }
  if (lag < 0 || d[lag] > 0.15) return null;
  const a = d[lag - 1],
    b = d[lag],
    c = d[Math.min(high, lag + 1)],
    den = a - 2 * b + c;
  const correction =
    lag < high && Math.abs(den) > 1e-9
      ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den))
      : 0;
  const hz = sr / (lag + correction),
    exact = 69 + 12 * Math.log2(hz / 440),
    midi = Math.round(exact);
  if (midi < 38 || midi > 88) return null;
  return {
    hz,
    midi,
    cents: Math.round((exact - midi) * 100),
    confidence: 1 - b,
    rms,
  };
}

function fingerings(
  midi,
  tuning = [40, 45, 50, 55, 59, 64],
  last = null,
  capo = 0,
) {
  return tuning
    .map((open, i) => ({ string: 6 - i, fret: midi - open - capo }))
    .filter((p) => p.fret >= 0 && p.fret <= 24 - capo)
    .sort(
      (a, b) =>
        Math.abs(a.fret - (last?.fret ?? 1)) +
        0.55 * Math.abs(a.string - (last?.string ?? 3)) +
        0.26 * a.fret -
        (Math.abs(b.fret - (last?.fret ?? 1)) +
          0.55 * Math.abs(b.string - (last?.string ?? 3)) +
          0.26 * b.fret),
    );
}

function noteName(m) {
  return (
    ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"][m % 12] +
    (Math.floor(m / 12) - 1)
  );
}

// Require two successive frames and timestamp the first. A fresh attack
// after a significant level drop can re-trigger the same pitch.
function tracker() {
  let pending, count, active, quiet, onset, since, peak, valley;
  function reset() {
    pending = active = null;
    count = quiet = peak = 0;
    valley = Infinity;
    since = -Infinity;
  }
  reset();
  return {
    push(p, t) {
      if (!p) {
        if (++quiet >= 2) active = null;
        pending = null;
        count = 0;
        return null;
      }
      quiet = 0;
      if (p.midi !== pending) {
        pending = p.midi;
        onset = t;
        count = 0;
      }
      if (++count < 2) return null;
      const level = p.rms ?? 1;
      const attack =
        t - since > 0.13 && valley < peak * 0.5 && level > valley * 1.9;
      if (active !== pending || attack) {
        since = t;
        peak = valley = level;
        const time = active === pending ? t : onset;
        active = pending;
        return { ...p, time };
      }
      peak = Math.max(peak, level);
      valley = Math.min(valley, level);
      return null;
    },
    reset,
  };
}

function tone(midi, rate, variant = 0) {
  const f = 440 * 2 ** ((midi - 69) / 12),
    x = new Float32Array(Math.round(rate * 0.12));
  for (let i = 0; i < x.length; i++) {
    const a = (2 * Math.PI * f * i) / rate;
    x[i] =
      0.25 * Math.sin(a) +
      (variant ? 0.1 * Math.sin(2 * a) + 0.06 * Math.sin(3 * a) : 0);
  }
  return x;
}

function selfTest() {
  let passed = 0;
  const failures = [];
  for (const rate of [44100, 48000])
    for (let m = 40; m <= 80; m++)
      for (let variant = 0; variant < 2; variant++) {
        const p = pitch(tone(m, rate, variant), rate);
        if (p?.midi === m && Math.abs(p.cents) <= 15) passed++;
        else failures.push({ rate, m, variant, p });
      }
  const checks = [
    pitch(new Float32Array(5760), 48000) === null,
    fingerings(40)[0]?.string === 6,
    fingerings(64).some((p) => p.string === 1 && p.fret === 0),
    fingerings(38, [38, 45, 50, 55, 59, 64])[0]?.fret === 0,
  ];
  const t = tracker(),
    p = { midi: 60 };
  checks.push(
    !t.push(p, 0),
    t.push(p, 0.1)?.midi === 60,
    !t.push(p, 0.2),
    !t.push(null, 0.3),
    !t.push(null, 0.4),
    !t.push(p, 0.5),
    t.push(p, 0.6)?.midi === 60,
  );
  return {
    passed,
    total: 164,
    checks: checks.filter(Boolean).length,
    checkTotal: checks.length,
    failures,
  };
}
export { pitch, fingerings, noteName, tracker, tone, selfTest };
export const tunings = {
  Standard: [40, 45, 50, 55, 59, 64],
  "Drop D": [38, 45, 50, 55, 59, 64],
  "Half step down": [39, 44, 49, 54, 58, 63],
  "Open G": [38, 43, 50, 55, 59, 62],
};
export const exercises = [
  [
    "Afterglow",
    "A minor pentatonic",
    90,
    [
      57, 60, 62, 64, 67, 64, 62, 60, 57, 52, 55, 57, 60, 57, 55, 52, 52, 55,
      57, 60, 62, 60, 64, 62, 60, 57, 55, 52, 50, 48, 50, 52, 57, 60, 64, 67,
      69, 67, 64, 62, 60, 64, 62, 57, 55, 52, 55, 60, 62, 64, 67, 64, 60, 57,
      55, 52, 50, 48, 45, 48, 52, 55, 52, 45,
    ],
  ],
  [
    "Copper Creek",
    "E minor",
    72,
    [
      40, 47, 52, 55, 59, 64, 59, 55, 43, 50, 55, 59, 62, 67, 62, 59, 45, 52,
      57, 60, 64, 69, 64, 60, 47, 54, 59, 63, 66, 63, 59, 54, 48, 55, 60, 64,
      67, 64, 60, 55, 47, 54, 59, 63, 59, 54, 47, 40,
    ],
  ],
  [
    "Summer Rain",
    "D major",
    110,
    [
      50, 54, 57, 62, 64, 66, 69, 66, 64, 62, 57, 54, 52, 54, 57, 62, 67, 66,
      64, 62, 61, 59, 57, 55, 54, 57, 62, 66, 64, 61, 57, 62,
    ],
  ],
];
export function place(e, tuning, capo, prev) {
  const choice = fingerings(e.midi, tuning, prev, capo)[0];
  e.string = choice?.string;
  e.fret = choice?.fret;
  return e;
}
export function locate(events, time) {
  let lo = 0,
    hi = events.length;
  while (lo < hi) {
    let i = (lo + hi) >> 1;
    if (events[i].time <= time + 0.00001) lo = i + 1;
    else hi = i;
  }
  return Math.max(0, lo - 1);
}
export function timestamp(s) {
  return Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
}
export const windowSize = (rate) => Math.round(rate * 0.055);
export const stride = (rate) => Math.round(rate * 0.02);
export function scan(x, rate, progress = () => {}) {
  const filter = tracker(),
    notes = [],
    envelope = new Float32Array(400),
    n = windowSize(rate),
    hop = stride(rate);
  for (let i = 0; i + n <= x.length; i += hop) {
    const p = pitch(x.subarray(i, i + n), rate),
      event = filter.push(p, (i + n / 2) / rate);
    if (event) notes.push(event);
    const j = Math.floor((i / x.length) * 400);
    envelope[j] = Math.max(envelope[j], p?.rms || 0);
    if (i % (250 * hop) === 0) progress(i / x.length);
  }
  return { notes, envelope };
}
export function output(events, tuning, capo, csv) {
  if (csv)
    return (
      "seconds,note,midi,string,fret,capo,tuning\n" +
      events
        .map((e) =>
          [
            e.time.toFixed(3),
            noteName(e.midi),
            e.midi,
            e.string ?? "",
            e.fret ?? "",
            capo,
            tuning,
          ].join(","),
        )
        .join("\n")
    );
  let text =
    "Guitar Tabifier · " +
    tuning +
    " · Capo " +
    capo +
    " · Relative frets · × outside range\n";
  for (let i = 0; i < events.length; i += 16) {
    text +=
      "\nPhrase " + (i / 16 + 1) + "   " + timestamp(events[i].time) + "\n";
    for (let s = 1; s <= 6; s++)
      text +=
        noteName(tunings[tuning][6 - s]).padEnd(4) +
        "|" +
        events
          .slice(i, i + 16)
          .map(
            (e) =>
              String(
                e.string === s ? e.fret : !e.string && s === 6 ? "×" : "-",
              ).padStart(3, "-") + "-",
          )
          .join("") +
        "|\n";
  }
  return text;
}
