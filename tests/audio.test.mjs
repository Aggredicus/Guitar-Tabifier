import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import {
  pitch,
  tracker,
  windowSize,
  stride,
  scan,
  place,
  output,
  locate,
  exercises,
  tunings,
  fingerings,
} from "../core.mjs";
function phrase(rate, notes) {
  const x = new Float32Array(Math.floor(rate * 0.31 * notes.length));
  let seed = 11;
  for (let i = 0; i < x.length; i++) {
    const j = Math.floor(i / (rate * 0.31)),
      t = i / rate - 0.31 * j,
      a = t * 2 * Math.PI * 440 * 2 ** ((notes[j] - 69) / 12);
    seed = (seed * 16807) % 2147483647;
    x[i] =
      0.014 * (seed / 2147483647 - 0.5) +
      (t > 0.25
        ? 0
        : 0.32 *
          Math.exp(-5 * t) *
          (Math.sin(a) + 0.62 * Math.sin(2 * a) + 0.24 * Math.sin(3 * a)));
  }
  return x;
}
for (let rate of [16000, 24000, 44100, 48000, 96000]) {
  test("51 decaying notes with harmonics and noise at " + rate, () => {
    for (let m = 38; m <= 88; m++)
      assert.equal(
        pitch(phrase(rate, [m]).subarray(0, windowSize(rate)), rate)?.midi,
        m,
      );
    assert.equal(
      pitch(new Float32Array(windowSize(rate)).fill(0.04), rate),
      null,
    );
  });
  test("Audio worklet windowing matches file analysis at " + rate, () => {
    const expected = [38, 40, 45, 45, 50, 55, 59, 64, 71, 69, 60, 50],
      x = phrase(rate, expected);
    const file = scan(x, rate).notes,
      live = [],
      filter = tracker();
    let Tap;
    vm.runInNewContext(readFileSync("input.js", "utf8"), {
      AudioWorkletProcessor: class {},
      registerProcessor: (_, f) => (Tap = f),
      sampleRate: rate,
    });
    const tap = new Tap({
      processorOptions: { size: windowSize(rate), hop: stride(rate) },
    });
    tap.port = {
      postMessage: ({ x, t }) => {
        const e = filter.push(pitch(x, rate), t);
        if (e) live.push(e);
      },
    };
    for (let i = 0; i < x.length; i += 128)
      tap.process([[x.subarray(i, i + 128)]]);
    assert.deepEqual(live, file);
    assert.deepEqual(
      file.map((e) => e.midi),
      expected,
    );
    file.forEach((e, i) => assert(Math.abs(e.time - 0.31 * i) < 0.06));
  });
}
test("all positions respect tuning, capo and neck length", () => {
  for (let tuning of Object.values(tunings))
    for (let capo = 0; capo <= 9; capo++)
      for (let midi = 38; midi <= 88; midi++) {
        for (let p of fingerings(midi, tuning, null, capo)) {
          assert.equal(tuning[6 - p.string] + capo + p.fret, midi);
          assert(p.fret >= 0 && p.fret + capo <= 24);
        }
      }
});
test("edits, out of range notes, long phrases and timed export", () => {
  const notes = Array.from({ length: 320 }, (_, i) =>
    place(
      { time: i / 4, midi: i ? exercises[0][3][i % 16] : 38 },
      tunings.Standard,
      0,
    ),
  );
  assert.equal(notes[0].string, undefined);
  assert.equal(locate(notes, 34.12), 136);
  assert.equal(locate(notes, 999), 319);
  assert.match(output(notes, "Standard", 0, false), /×/);
  assert.equal(output(notes, "Standard", 0, true).split("\n").length, 321);
  assert.equal(output(notes, "Standard", 0, false).split("Phrase ").length, 21);
});
