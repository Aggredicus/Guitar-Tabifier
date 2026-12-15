// Offline, isolated regression test. Loopback fixtures only, no physical device permissions.
import { createServer } from "node:http";
let server;
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { tone } from "../core.mjs";
function wav() {
  const rate = 48000,
    samples = [40, 45, 50, 55, 59, 64].flatMap((m) => [
      ...tone(m, rate, 1),
      ...Array(4800).fill(0),
    ]);
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write("RIFF");
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(b.length - 44, 40);
  samples.forEach((v, i) => b.writeInt16LE(Math.round(v * 32000), 44 + i * 2));
  return b;
}
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const errors = [];
  const assets = new Map();
  for (const name of [
    "index.html",
    "app.js",
    "view.js",
    "afterglow.svg",
    "core.mjs",
    "style.css",
    "analyze.js",
    "input.js",
  ]) {
    assets.set("/" + name, {
      contentType:
        { html: "text/html", svg: "image/svg+xml", css: "text/css" }[
          name.split(".").pop()
        ] || "text/javascript",
      body: await readFile(name),
    });
  }
  // Worklet requests can bypass the normal page request interceptor.
  // Serve only the explicitly enumerated, in-memory test assets.
  server = createServer((req, res) => {
    const a = assets.get(req.url);
    if (!a) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { "Content-Type": a.contentType });
    res.end(a.body);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + server.address().port;
  const portable = process.argv.includes("--portable");
  if (!portable)
    await context.route("**/*", (route) =>
      route
        .request()
        .url()
        .startsWith(origin + "/")
        ? route.continue()
        : route.abort(),
    );
  const p = await context.newPage();
  p.setDefaultTimeout(6000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  await p.goto(
    portable
      ? pathToFileURL(resolve("release/Guitar-Tabifier.html")).href
      : origin + "/index.html",
  );
  await p.evaluate(() =>
    new MutationObserver(() =>
      console.log("status", document.querySelector("#status").textContent),
    ).observe(document.querySelector("#status"), { childList: true }),
  );
  p.on("console", (m) => {
    if (m.type() === "log") console.log(m.text());
  });
  const click = (s) => p.locator(s).click(),
    value = (s) => p.locator(s).textContent();
  await p.waitForSelector("#tab button.active");
  assert.equal(await value("#note"), "A3");
  for (const width of [320, 360, 412, 768, 960, 1366]) {
    await p.setViewportSize({ width, height: 900 });
    await p.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Overflow at " + width,
    );
    assert.equal(await p.locator("#tab button").count(), width < 600 ? 8 : 16);
  }
  await click("#play");
  await p.waitForSelector('[aria-label="Pause"]');
  await p.waitForFunction(
    () => document.querySelector("#note").textContent === "C4",
  );
  await click("#play");
  await click("#nextPage");
  assert.match(await value("#phrase"), /2 \/ 4/);
  await click("#loop");
  assert.equal(await p.locator("#loop").getAttribute("aria-pressed"), "true");
  await p.selectOption("#capo", "2");
  await p.selectOption("#capo", "0");
  await click("#edit");
  await p.selectOption("#pitch", "67");
  await click("#body .primary");
  assert.equal(await value("#note"), "G4");
  await click("#export");
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    click("#body button:last-child"),
  ]);
  assert.equal(download.suggestedFilename(), "Guitar-Tabifier.csv");
  await click("#clear");
  await click("#body .primary");
  await p.setInputFiles("#upload", {
    name: "open.wav",
    mimeType: "audio/wav",
    buffer: wav(),
  });
  await p.waitForSelector("#toggle");
  assert.equal(await p.locator("#tab button").count(), 6);
  await click("#toggle");
  await click("#play");
  await click("#play");
  await p.evaluate(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      throw new DOMException("denied", "NotAllowedError");
    };
    navigator.mediaDevices.getUserMedia = async () => {
      const a = (window.fixture = new AudioContext());
      await a.resume();
      const o = (window.osc = a.createOscillator());
      o.frequency.value = 110;
      const out = a.createMediaStreamDestination();
      o.connect(out);
      o.start();
      window.track = out.stream.getAudioTracks()[0];
      return out.stream;
    };
  });
  await click("#share");
  await click("#body .primary");
  await click("#body .primary");
  await p.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("declined"),
  );
  assert.equal(await p.locator("#tab button").count(), 6);
  await click("#mic");
  await click("#body .primary");
  await p.waitForFunction(
    () => document.querySelector("#note").textContent === "A2",
  );
  await click("#cancel");
  assert.equal(await p.evaluate(() => window.track.readyState), "ended");
  await click("#practice");
  await click("#body .primary");
  await p.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("Phrase complete"),
  );
  // Simulate the picker with a generated audio stream and inert video track.
  await p.evaluate(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      const av = await navigator.mediaDevices.getUserMedia();
      const screen = document
        .createElement("canvas")
        .captureStream(1)
        .getVideoTracks()[0];
      screen.getSettings = () => ({ displaySurface: "browser" });
      window.videoTrack = screen;
      av.addTrack(screen);
      return av;
    };
  });
  await click("#share");
  await click("#body .primary");
  await click("#body .primary");
  await p.waitForFunction(
    () =>
      document.querySelector("#kind").textContent === "Live transcription" &&
      document.querySelector("#note").textContent === "A2",
  );
  assert.equal(await p.evaluate(() => window.videoTrack.enabled), false);
  await p.evaluate(() => window.videoTrack.dispatchEvent(new Event("ended")));
  await p.waitForFunction(
    () =>
      window.track.readyState === "ended" &&
      window.videoTrack.readyState === "ended",
  );
  assert.equal(await value("#kind"), "Session review");
  await p.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () =>
      new Promise((r) => (window.resolveMic = r));
  });
  await click("#mic");
  await click("#body .primary");
  await click("#cancel");
  await p.evaluate(() => {
    const track = (window.late = fixture
      .createMediaStreamDestination()
      .stream.getAudioTracks()[0]);
    window.resolveMic(new MediaStream([track]));
  });
  await p.waitForFunction(() => window.late.readyState === "ended");
  assert.deepEqual(errors, []);
  console.log(
    "Passed layouts, playback, loop selection, edit, CSV, file decoding, permission denial, synthetic mic and shared tab, pitch coaching, late stream cleanup.",
  );
} finally {
  server?.close();
  await browser.close();
}
