// SPDX-License-Identifier: GPL-3.0-only
import {
  pitch,
  tracker,
  noteName,
  fingerings,
  exercises,
  place,
  locate,
  timestamp,
  tunings,
  output,
  windowSize,
  stride,
} from "./core.mjs";
import { $, icon, neck, sheet, wave, stringName } from "./view.js";

const media = $("media"),
  modal = $("modal"),
  voices = new Set();
let notes = [],
  peaks = [],
  pos = 0,
  duration = 0,
  index = 0,
  mode = "demo",
  phase = "idle",
  loop = null;
let audio,
  loaded = false,
  clock,
  offset,
  scheduled,
  stream,
  tap,
  source,
  worker,
  url,
  request = 0;
let targetEnd,
  heard = null,
  dirty = false,
  synth = false;
const tuning = () => tunings[$("tuning").value],
  capo = () => Number($("capo").value),
  speed = () => Number($("speed").value);
const page = () => Math.floor(index / 16) * 16;
const span = () => [notes[loop]?.time ?? 0, notes[loop + 16]?.time ?? duration];
const locked = () => ["loading", "listen", "coach"].includes(phase);
const original = () => mode === "file" && !synth;
function fill(id, items) {
  $(id).replaceChildren(...items.map(([text, val]) => new Option(text, val)));
}
fill(
  "tuning",
  Object.keys(tunings).map((k) => [k, k]),
);
fill(
  "capo",
  Array.from({ length: 10 }, (_, i) => [i || "Off", i]),
);
function msg(s) {
  $("notice").hidden = !s;
  $("status").textContent = s;
}
function cover(kind, title, meta) {
  $("kind").textContent = kind;
  $("title").textContent = title;
  $("meta").textContent = meta;
}
function button(title, fn, primary = false) {
  const b = document.createElement("button");
  if (primary) b.className = "primary";
  b.textContent = title;
  b.onclick = () => {
    modal.close();
    fn();
  };
  $("body").append(b);
}
function dialog(title, html) {
  $("dialogTitle").textContent = title;
  $("body").innerHTML = html;
  modal.showModal();
}
$("close").onclick = () => modal.close();
$("help").onclick = () =>
  dialog(
    "How to use Guitar Tabifier",
    `
<p><strong>Watch together.</strong> Open an authorized performance in another desktop Chrome or Edge tab. Choose Browser tab and enable tab audio. Keep both windows visible or use the Chrome side panel. Press Stop to hear a synthesized replay.</p>
<p><strong>Play your own music.</strong> Mic listens to your guitar. Open file analyzes a short local recording. A clear melody works best. Chords, drums and vocals can cause incorrect notes.</p>
<p><strong>Read the tab.</strong> The high string is on top. A number tells you the fret above the capo, 0 means open, and × means out of range. Mint marks the current pitch and peach marks the next. Select a number, then Edit to change the suggested position.</p>
<p><strong>Learn a phrase.</strong> Each phrase holds up to 16 notes. Loop and slow it down or choose Practice to advance by matching pitches on your instrument. Let repeated notes go quiet between attacks. The mic cannot verify the physical string.</p>
<p>Space plays or pauses. Left and right step through notes. Export before closing. Audio stays local. Only analyze material permitted by the rights holders and platform.</p>`,
  );
function progress() {
  $("time").textContent = timestamp(pos);
  $("total").textContent = phase === "listen" ? "LIVE" : timestamp(duration);
  wave(peaks, pos, duration, loop === null ? null : span());
}
function liveLabel() {
  $("up").textContent =
    phase === "coach"
      ? heard
        ? noteName(heard.midi)
        : "–"
      : phase === "listen"
        ? heard
          ? (heard.cents > 0 ? "+" : "") + heard.cents
          : "–"
        : notes[index + 1]
          ? noteName(notes[index + 1].midi)
          : "–";
}
function render() {
  const e = notes[index],
    busy = locked(),
    live = phase === "listen",
    coach = phase === "coach",
    can = !!e && !busy;
  const action = busy ? "stop" : phase === "play" ? "pause" : "play";
  icon($("play"), action);
  $("play").title = action[0].toUpperCase() + action.slice(1);
  $("play").setAttribute("aria-label", $("play").title);
  for (let id of ["mic", "demo", "share", "file"]) {
    $(id).disabled = busy;
    $(id).setAttribute("aria-pressed", String(mode === id));
  }
  $("choose").hidden = mode !== "demo";
  $("choose").disabled = busy;
  $("cancel").hidden = !busy;
  $("cancel").textContent = phase === "loading" ? "Cancel" : "Stop";
  for (let id of [
    "back",
    "next",
    "prevPage",
    "nextPage",
    "practice",
    "edit",
    "export",
    "loop",
    "speed",
  ])
    $(id).disabled = !can;
  $("play").disabled = !busy && !notes.length && !original();
  $("clear").disabled = busy || (!notes.length && mode === "empty");
  $("prevPage").disabled = !can || !page();
  $("nextPage").disabled = !can || page() + 16 >= notes.length;
  $("back").disabled = !can || !index;
  $("next").disabled = !can || index >= notes.length - 1;
  $("loop").setAttribute("aria-pressed", String(loop !== null));
  $("tuning").disabled = $("capo").disabled = busy;
  $("note").textContent = e ? noteName(e.midi) : "–";
  $("fret").textContent = e?.fret ?? "–";
  $("string").textContent = e?.string
    ? e.string + " " + stringName(tuning(), e.string)
    : "–";
  $("nextLabel").textContent = coach ? "Heard" : live ? "Cents" : "Next up";
  liveLabel();
  $("phrase").textContent =
    "Phrase " +
    (e ? 1 + page() / 16 : 0) +
    " / " +
    Math.ceil(notes.length / 16);
  $("tip").textContent = coach
    ? "Match note " +
      (index - page() + 1) +
      " of " +
      (targetEnd - page()) +
      " on your guitar."
    : live
      ? notes.length + " notes · Stop to review"
      : loop !== null
        ? "Looping this phrase at " + speed() + "×"
        : e
          ? "Select a fret number to hear the note."
          : "Choose an audio source to begin.";
  $("toggle").hidden = mode !== "file" || !notes.length;
  $("toggle").disabled = busy;
  $("toggle").textContent = synth ? "Hear original" : "Hear tab";
  media.hidden = !(original() && media.videoWidth);
  $("artText").hidden = !media.hidden;
  neck(e, notes[index + 1], tuning(), capo());
  sheet(notes, index, tuning(), busy, jump);
  progress();
}
function remap() {
  notes.forEach((e, i) => place(e, tuning(), capo(), notes[i - 1]));
  msg(
    notes.some((e) => !e.string)
      ? "× marks pitches outside this tuning or capo range. Try a lower capo."
      : "",
  );
  render();
}
$("tuning").onchange = $("capo").onchange = remap;
function context() {
  if (!audio) audio = new AudioContext();
  return audio;
}
function hush() {
  for (const v of voices)
    try {
      v.stop();
    } catch {}
  voices.clear();
}
function pluck(midi, when, length = 0.42) {
  const a = context(),
    start = Math.max(when ?? 0, a.currentTime),
    f = 440 * 2 ** ((midi - 69) / 12);
  const out = a.createGain();
  out.connect(a.destination);
  out.gain.setValueAtTime(0.001, start);
  out.gain.exponentialRampToValueAtTime(0.15, start + 0.006);
  out.gain.exponentialRampToValueAtTime(0.037, start + length * 0.68);
  out.gain.exponentialRampToValueAtTime(0.0001, start + length + 0.09);
  [1, 0.46, 0.26, 0.13, 0.07].forEach((amp, j) => {
    const o = a.createOscillator(),
      g = a.createGain();
    o.frequency.value = f * (j + 1) * (1 + 0.00007 * j * j);
    g.gain.setValueAtTime(amp, start);
    g.gain.exponentialRampToValueAtTime(amp / (1 + j * 4), start + length);
    o.connect(g).connect(out);
    voices.add(o);
    o.onended = () => {
      voices.delete(o);
      o.disconnect();
      g.disconnect();
    };
    o.start(start);
    o.stop(start + length + 0.1);
  });
}
function pause() {
  media.pause();
  hush();
  if (phase === "play") {
    request++;
    phase = "idle";
  }
  render();
}
function cue(t, retain = false) {
  pos = Math.max(0, Math.min(duration, t));
  index = locate(notes, pos);
  if (!retain && loop !== null) loop = page();
  offset = pos;
  clock = audio?.currentTime || 0;
  scheduled = index;
  if (notes[index]?.time < pos - 0.06) scheduled++;
  if (original() && Math.abs(media.currentTime - pos) > 0.01)
    media.currentTime = pos;
  hush();
  render();
}
async function jump(i) {
  if (!notes.length || locked()) return;
  pause();
  i = Math.max(0, Math.min(notes.length - 1, i));
  cue(notes[i].time);
  const id = ++request;
  try {
    await context().resume();
    if (request === id) pluck(notes[i].midi);
  } catch {
    msg("Audio playback is unavailable. Check browser permissions.");
  }
}
async function play() {
  if (locked()) {
    stop();
    return;
  }
  if (phase === "play") {
    pause();
    return;
  }
  if (!notes.length && !original()) return;
  const id = ++request;
  clock = audio?.currentTime || 0;
  offset = pos;
  phase = "play";
  render();
  try {
    await context().resume();
    if (id !== request) return;
    if (pos >= duration - 0.01) pos = loop === null ? 0 : span()[0];
    if (loop !== null && (pos < span()[0] || pos >= span()[1])) pos = span()[0];
    cue(pos, true);
    if (original()) {
      media.playbackRate = speed();
      await media.play();
    }
  } catch {
    if (id === request) {
      pause();
      msg(
        "Playback unavailable. Try a supported WAV or MP3 file or use Hear tab.",
      );
    }
  }
}
function tick() {
  if (phase !== "play" || !audio || audio.state !== "running") return;
  pos = original()
    ? media.currentTime
    : offset + (audio.currentTime - clock) * speed();
  if (loop !== null && pos >= span()[1] - 0.002) {
    cue(span()[0], true);
    if (original() && media.paused) media.play().catch(pause);
  } else if (pos >= duration) {
    pos = duration;
    pause();
    return;
  }
  const prev = index;
  index = locate(notes, pos);
  if (!original())
    while (
      scheduled < notes.length &&
      notes[scheduled].time <= pos + 0.1 * speed()
    ) {
      if (loop !== null && scheduled >= loop + 16) break;
      const e = notes[scheduled],
        length = Math.max(
          0.1,
          Math.min(
            0.95,
            ((notes[scheduled + 1]?.time ?? duration) - e.time) / speed(),
          ),
        );
      if (e.time > pos - 0.12)
        pluck(e.midi, clock + (e.time - offset) / speed(), length);
      scheduled++;
    }
  if (prev !== index) render();
  else progress();
}
setInterval(tick, 20);
media.onended = () => {
  if (phase !== "play") return;
  if (loop !== null) {
    cue(span()[0], true);
    media.play().catch(pause);
  } else {
    pos = duration;
    pause();
  }
};
$("play").onclick = play;
$("back").onclick = () => jump(index - 1);
$("next").onclick = () => jump(index + 1);
$("prevPage").onclick = () => jump(page() - 16);
$("nextPage").onclick = () => jump(page() + 16);
$("loop").onclick = () => {
  loop = loop === null ? page() : null;
  cue(pos, true);
};
$("speed").onchange = () => {
  media.playbackRate = speed();
  cue(pos, true);
};
$("wave").onpointerdown = (e) => {
  if (!locked()) cue((e.offsetX / $("wave").clientWidth) * duration);
};
$("wave").onkeydown = (e) => {
  if (!locked() && e.key.startsWith("Arrow")) {
    e.stopPropagation();
    e.preventDefault();
    cue(pos + (e.key === "ArrowLeft" ? -1 : 1));
  }
};
$("toggle").onclick = () => {
  pause();
  synth = !synth;
  cue(pos);
};
document.addEventListener("keydown", (e) => {
  if (
    modal.open ||
    ["INPUT", "SELECT"].includes(e.target.tagName) ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey
  )
    return;
  if (e.code === "Space" && e.target.tagName !== "BUTTON") {
    e.preventDefault();
    play();
  }
  if (e.key === "ArrowLeft") jump(index - 1);
  if (e.key === "ArrowRight") jump(index + 1);
});
function reset(to) {
  media.pause();
  media.removeAttribute("src");
  media.load();
  if (url) URL.revokeObjectURL(url);
  url = null;
  notes = [];
  pos = duration = index = 0;
  mode = to;
  peaks = [];
  loop = null;
  heard = null;
  synth = false;
  dirty = false;
  msg("");
  cover(
    "Guitar Tabifier",
    "Ready to play",
    "Choose a demo, microphone, browser tab or file.",
  );
}
function replace(fn) {
  pause();
  request++;
  if (!dirty) {
    fn();
    return;
  }
  dialog(
    "Replace this tab?",
    "<p>Export your current notes first if you want to keep them. Changing the source replaces this session.</p>",
  );
  button("Keep session", () => {});
  button("Replace session", fn, true);
}
function loadSong([name, key, bpm, pitches]) {
  reset("demo");
  const beat = 30 / bpm;
  notes = pitches.map((midi, i) => ({ midi, time: i * beat }));
  duration = notes.length * beat;
  cover("Original exercise", name, key + "  ·  " + bpm + " BPM");
  peaks = Array.from({ length: 480 }, (_, i) => {
    const j = (i / 480) * pitches.length;
    return (
      (0.6 + 0.36 * Math.cos(Math.floor(j) * 2.17)) * (1 - (j % 1)) ** 0.78
    );
  });
  remap();
}
$("demo").onclick = $("choose").onclick = () => {
  pause();
  dialog("Original exercises", "<p>Pick a melody to learn.</p>");
  for (const song of exercises)
    button(
      song[0] + "  ·  " + song[2] + " BPM",
      () => replace(() => loadSong(song)),
      song[0] === $("title").textContent,
    );
};
$("clear").onclick = () =>
  replace(() => {
    reset("empty");
    render();
  });
let pendingFile;
function release() {
  if (pendingFile) URL.revokeObjectURL(pendingFile);
  pendingFile = null;
  request++;
  worker?.terminate();
  worker = null;
  if (tap) {
    tap.port.onmessage = null;
    tap.disconnect();
  }
  source?.disconnect();
  stream?.getTracks().forEach((t) => t.stop());
  tap = source = stream = null;
  audio?.close().catch(() => {});
  audio = null;
  loaded = false;
  phase = "idle";
}
function stop() {
  const prior = phase;
  if (prior === "play") {
    pause();
    return;
  }
  release();
  if (prior === "listen") {
    if (notes.length) {
      const first = notes[0].time;
      notes.forEach((e) => (e.time -= first));
      duration = notes.at(-1).time + 0.55;
      peaks = Array(300).fill(0);
      for (const e of notes)
        peaks[Math.floor((e.time / duration) * 300)] = e.confidence;
      msg(
        "Review synthesized tab. Leading and trailing silence trimmed. Select a note to edit its pitch or string.",
      );
    } else {
      duration = 0;
      msg("No clear notes detected. Try an isolated guitar line.");
    }
    cover(
      "Session review",
      mode === "share" ? "Browser tab" : "Microphone",
      notes.length + " notes  ·  Synthesized replay",
    );
    cue(0);
  } else if (prior === "coach") {
    cue(notes[index].time);
    msg("Practice stopped.");
  } else msg("Canceled.");
  render();
}
$("cancel").onclick = stop;
window.addEventListener("pagehide", () => {
  if (locked()) stop();
  else {
    pause();
    release();
  }
});
async function listen(type) {
  const devices = navigator.mediaDevices;
  if (!devices || (type === "share" && !devices.getDisplayMedia)) {
    msg(
      type === "share"
        ? "Tab audio needs a desktop browser such as Chrome or Edge. On mobile, try Mic or Open file."
        : "Open the app in a secure browser window for microphone access.",
    );
    return;
  }
  pause();
  const id = ++request;
  phase = "loading";
  msg("Waiting for browser permission…");
  render();
  let incoming;
  try {
    const a = context(),
      ready = a.resume();
    incoming = await (type === "share"
      ? devices.getDisplayMedia({
          video: { displaySurface: "browser", frameRate: 1 },
          audio: { suppressLocalAudioPlayback: false },
          selfBrowserSurface: "exclude",
          systemAudio: "exclude",
          surfaceSwitching: "exclude",
        })
      : devices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        }));
    if (id !== request) {
      incoming.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = incoming;
    const track = stream.getAudioTracks()[0],
      video = stream.getVideoTracks()[0];
    if (type === "share" && video?.getSettings().displaySurface !== "browser")
      throw Error("Choose a browser tab instead of a window or screen.");
    if (!track)
      throw Error(
        "No audio was shared. Pick a browser tab and enable Share tab audio.",
      );
    if (video) video.enabled = false;
    for (const t of stream.getTracks())
      t.onended = () => {
        if (request === id) stop();
      };
    if (!a.audioWorklet)
      throw Error(
        "Live audio requires an AudioWorklet-capable browser on HTTPS or localhost.",
      );
    await ready;
    if (id !== request) return;
    if (!loaded) await a.audioWorklet.addModule("./input.js");
    if (id !== request) return;
    if (track.readyState === "ended")
      throw Error("The selected source ended. Try sharing again.");
    loaded = true;
    const rate = a.sampleRate,
      filter = tracker();
    tap = new AudioWorkletNode(a, "window-tap", {
      processorOptions: { size: windowSize(rate), hop: stride(rate) },
      channelCount: 1,
      channelCountMode: "explicit",
    });
    source = a.createMediaStreamSource(new MediaStream([track]));
    tap.onprocessorerror = () => {
      if (id === request) {
        stop();
        msg("Audio processing interrupted. Start a new session to retry.");
      }
    };
    // The worklet outputs silence. Never feed microphone or shared sound back to speakers.
    source.connect(tap).connect(a.destination);
    if (type === "coach") {
      phase = "coach";
      heard = null;
      index = page();
      targetEnd = Math.min(notes.length, index + 16);
      pos = notes[index].time;
      msg(
        "Play " +
          noteName(notes[index].midi) +
          ". The microphone will wait for each pitch.",
      );
    } else {
      reset(type);
      phase = "listen";
      cover(
        "Live transcription",
        type === "share" ? "Browser tab" : "Microphone",
        "Listening for a single guitar line",
      );
      msg("Listening. Play a clear melody, then press Stop to review.");
    }
    tap.port.onmessage = ({ data: { x, t } }) => {
      if (id !== request) return;
      heard = pitch(x, rate);
      const hit = filter.push(heard, t);
      liveLabel();
      if (phase === "coach") {
        if (!hit) return;
        const target = notes[index].midi;
        if (hit.midi !== target) {
          msg(
            "You played " +
              noteName(hit.midi) +
              ". Aim " +
              (hit.midi > target ? "lower" : "higher") +
              " for " +
              noteName(target) +
              ".",
          );
          return;
        }
        if (index + 1 === targetEnd) {
          stop();
          msg(
            "Phrase complete! You matched all " +
              (targetEnd - page()) +
              " pitches.",
          );
          return;
        }
        index++;
        pos = notes[index].time;
        msg(
          "Matched " +
            noteName(target) +
            ". Next, play " +
            noteName(notes[index].midi) +
            ".",
        );
        render();
        return;
      }
      pos = duration = t;
      peaks.push(heard?.rms ?? 0);
      if (peaks.length > 180) peaks.shift();
      if (hit) {
        notes.push(place(hit, tuning(), capo(), notes.at(-1)));
        index = notes.length - 1;
        dirty = true;
        if (notes.length === 1)
          msg("Following the melody. Press Stop to review the estimated tab.");
        render();
      } else {
        if (!notes.length && t > 4 && t < 4.03)
          msg(
            "No clear pitch yet. Check audio level or try an isolated guitar.",
          );
        progress();
      }
      if (t >= 1800) {
        stop();
        msg("30-minute session complete. Review or export your notes.");
      }
    };
    render();
  } catch (err) {
    incoming?.getTracks().forEach((t) => t.stop());
    if (id !== request) return;
    release();
    render();
    msg(
      err.name === "NotAllowedError"
        ? "Permission declined or blocked. Try opening the app in its own browser window."
        : err.name === "NotFoundError"
          ? "No input found. Connect a microphone or choose a file."
          : err.message,
    );
  }
}
$("mic").onclick = () => replace(() => listen("mic"));
$("share").onclick = () =>
  replace(() => {
    dialog(
      "Follow a browser tab",
      `<p>Open a performance in another desktop Chrome or Edge tab. Choose that tab and enable <strong>Share tab audio</strong>. Keep both windows visible or use the Chrome side panel.</p>
 <p>Only use material you’re authorized to analyze under the platform’s terms and music rights. A public YouTube link alone doesn’t establish permission.</p>
 <p>The app ignores video frames. It keeps estimated notes in memory and saves no recording. Control playback in the source tab.</p>`,
    );
    button("Choose permitted tab", () => listen("share"), true);
  });
$("practice").onclick = () => {
  pause();
  if (notes.slice(page(), page() + 16).some((e) => !e.string)) {
    msg("Change tuning, capo or pitch to bring this phrase into range first.");
    return;
  }
  dialog(
    "Practice this phrase",
    "<p>Pause external audio and play the highlighted note on your guitar. The tab advances when your microphone hears the right pitch. Let repeated notes go quiet between attacks.</p>",
  );
  button("Start with microphone", () => listen("coach"), true);
};
$("file").onclick = () => replace(() => $("upload").click());
$("upload").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file || locked()) return;
  if (file.size > 120 * 1024 * 1024) {
    msg("Choose a file under 120 MB.");
    return;
  }
  pause();
  const id = ++request;
  phase = "loading";
  msg("Reading local recording…");
  render();
  let pending = (pendingFile = URL.createObjectURL(file));
  const fail = (s) => {
    if (pending) URL.revokeObjectURL(pending);
    if (request === id) {
      release();
      msg(s);
      render();
    }
  };
  try {
    const probe = document.createElement("audio");
    probe.preload = "metadata";
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(Error("Could not read this file.")),
        12000,
      );
      probe.onloadedmetadata = () => {
        clearTimeout(timeout);
        resolve();
      };
      probe.onerror = () => {
        clearTimeout(timeout);
        reject(Error("Unsupported format. Try a WAV or MP3 file."));
      };
      probe.src = pending;
    });
    if (id !== request) return fail();
    if (!Number.isFinite(probe.duration) || probe.duration > 600)
      throw Error("Choose a clip of ten minutes or less.");
    // Limit decoded sample rate and transfer one channel to the analysis worker.
    const buffer = await new OfflineAudioContext(1, 1, 24000).decodeAudioData(
      await file.arrayBuffer(),
    );
    if (request !== id) return fail();
    if (buffer.duration > 600)
      throw Error("Choose a clip of ten minutes or less.");
    const samples = buffer.getChannelData(0).slice(),
      length = buffer.duration;
    worker = new Worker("./analyze.js", { type: "module" });
    worker.onerror = () =>
      fail("Audio analysis failed. Try a WAV file in desktop Chrome.");
    worker.onmessage = ({ data }) => {
      if (request !== id) return fail();
      if (data.progress != null) {
        msg("Analyzing local audio · " + Math.floor(data.progress * 100) + "%");
        return;
      }
      worker.terminate();
      worker = null;
      reset("file");
      phase = "idle";
      notes = data.notes;
      peaks = data.envelope;
      duration = length;
      media.src = url = pending;
      pending = pendingFile = null;
      media.playbackRate = speed();
      dirty = !!notes.length;
      cover("Local file", file.name, notes.length + " estimated notes");
      remap();
      if (!notes.length) msg("No clear pitches found. Try an isolated melody.");
      else if (notes.every((e) => e.string))
        msg(
          "Playback follows your recording. Choose Hear tab to listen to the transcription.",
        );
    };
    worker.postMessage({ samples, rate: buffer.sampleRate }, [samples.buffer]);
  } catch (err) {
    fail(
      err.name === "EncodingError"
        ? "This recording cannot be decoded. Try WAV or MP3."
        : err.message,
    );
  }
};
media.onloadedmetadata = render;
$("edit").onclick = () => {
  pause();
  const e = notes[index];
  if (!e) return;
  dialog(
    "Edit at " + timestamp(e.time),
    '<p>Change pitch or choose a different string for the same note.</p><label>Pitch<select id="pitch"></select></label><label>Position<select id="position"></select></label>',
  );
  fill(
    "pitch",
    Array.from({ length: 51 }, (_, i) => [noteName(i + 38), i + 38]),
  );
  $("pitch").value = e.midi;
  function update() {
    const options = fingerings(
      +$("pitch").value,
      tuning(),
      notes[index - 1],
      capo(),
    );
    fill(
      "position",
      options.length
        ? options.map((p) => [
            "String " + p.string + " · Fret " + p.fret,
            p.string,
          ])
        : [["Out of range", 0]],
    );
    if (options.some((p) => p.string === e.string))
      $("position").value = e.string;
  }
  $("pitch").onchange = update;
  update();
  button(
    "Apply correction",
    () => {
      e.midi = +$("pitch").value;
      e.string = +$("position").value || undefined;
      e.fret = e.string ? e.midi - tuning()[6 - e.string] - capo() : undefined;
      dirty = true;
      jump(index);
    },
    true,
  );
  button("Delete note", () => {
    notes.splice(index, 1);
    dirty = true;
    index = Math.max(0, Math.min(index, notes.length - 1));
    loop = null;
    cue(notes[index]?.time || 0);
  });
};
function download(csv) {
  const a = document.createElement("a");
  a.download = "Guitar-Tabifier." + (csv ? "csv" : "txt");
  a.href = URL.createObjectURL(
    new Blob([output(notes, $("tuning").value, capo(), csv)], {
      type: csv ? "text/csv;charset=utf-8" : "text/plain;charset=utf-8",
    }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
$("export").onclick = () => {
  dialog(
    "Export tab",
    "<p>Only export music you have rights to transcribe. Text uses equal spacing. CSV includes note times in seconds. Neither format includes audio.</p>",
  );
  button("Download text tab", () => download(false), true);
  button("Download timed CSV", () => download(true));
};
loadSong(exercises[0]);
new ResizeObserver(render).observe(document.querySelector(".top"));
