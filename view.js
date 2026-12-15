// SPDX-License-Identifier: GPL-3.0-only
import { noteName, timestamp } from "./core.mjs";
export const $ = (id) => document.getElementById(id);
const icons = {
  help: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9.5 9a2.6 2.6 0 1 1 4.2 2.1Q12 12 12 13.5M12 16.8h.01",
  save: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  music:
    "M9 17V6l11-2v11M9 10l11-2M9 17a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0M20 15a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0",
  mic: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4M9 22h6",
  file: "M3 19V5h7l2 3h8v3M3 19l3-8h16l-3 8z",
  tab: "M3 4h18v16H3zM3 9h18M6 6.5h.1M9 6.5h.1",
  play: "M7 5 19 12 7 19Z",
  pause: "M8 5v14M16 5v14",
  stop: "M5 5h14v14H5Z",
  next: "M5 5l10 7-10 7Z M19 5v14",
  back: "M19 5 9 12l10 7Z M5 5v14",
  loop: "M3 11V8a3 3 0 0 1 3-3h14l-3-3m0 6 3-3M21 13v3a3 3 0 0 1-3 3H4l3 3m0-6-3 3",
  right: "m9 6 6 6-6 6",
  left: "m15 6-6 6 6 6",
  edit: "M4 16 16 4q2-2 4 0t0 4L8 20l-5 1zM14 6l4 4",
  target:
    "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 12h.01",
  list: "M5 6h14M5 12h14M5 18h14",
  close: "M6 6l12 12M6 18 18 6",
  trash: "M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
};
export function icon(el, name) {
  el.querySelector("svg")?.remove();
  const fill = ["play", "stop", "back", "next"].includes(name)
    ? "currentColor"
    : "none";
  el.insertAdjacentHTML(
    "afterbegin",
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="' +
      fill +
      '" stroke="currentColor" stroke-width="' +
      (name === "pause" ? 4 : 1.8) +
      '" stroke-linecap="round" stroke-linejoin="round"><path d="' +
      icons[name] +
      '"/></svg>',
  );
}
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => icon(el, el.dataset.icon));
function canvas(id) {
  const el = $(id),
    w = el.clientWidth,
    h = el.clientHeight,
    d = Math.min(devicePixelRatio, 3);
  if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) {
    el.width = Math.round(w * d);
    el.height = Math.round(h * d);
  }
  const c = el.getContext("2d");
  c.setTransform(d, 0, 0, d, 0, 0);
  c.clearRect(0, 0, w, h);
  c.textAlign = "center";
  c.textBaseline = "middle";
  return [c, w, h];
}
function circle(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
}
function line(c, x, y, a, b, color, l = 1) {
  c.strokeStyle = color;
  c.lineWidth = l;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(a, b);
  c.stroke();
}
function label(c, v, x, y, color, size = 13, bold = 500) {
  c.fillStyle = color;
  c.font = bold + " " + size + "px Arial,sans-serif";
  c.fillText(v, x, y);
}
export function stringName(tuning, s) {
  let n = noteName(tuning[6 - s]).slice(0, -1);
  return s === 1 ? n.toLowerCase() : n;
}
export function neck(a, b, tuning, capo) {
  const [c, w, h] = canvas("board");
  if (w < 100) return;
  const n = Math.min(w < 450 ? 7 : 12, 24 - capo),
    L = 47,
    R = w - 6,
    T = 20,
    D = (h - 60) / 5,
    B = T + D * 5;
  let start = Math.min(Math.max(0, (a?.fret || 0) - n + 2), 24 - capo - n);
  if ((a?.fret || 0) <= n) start = 0;
  const step = (R - L) / n,
    px = (f) => (f === 0 ? 29 : L + step * (f - start - 0.5));
  const wood = c.createLinearGradient(0, T, 0, B);
  wood.addColorStop(0, "#26232a");
  wood.addColorStop(0.5, "#383034");
  wood.addColorStop(1, "#28252b");
  c.fillStyle = wood;
  c.fillRect(L, T - 9, R - L, B - T + 18);
  for (let i = 0; i < 160; i++) {
    let y = T - 9 + (i * (B - T + 18)) / 160;
    line(c, L, y, R, y + 0.5, i % 3 ? "#fcd3a708" : "#17151922", 0.7);
  }
  for (let f = 0; f <= n; f++) {
    let x = L + step * f,
      m = start + f;
    line(c, x, T - 9, x, B + 9, "#07080980", 5);
    line(
      c,
      x,
      T - 9,
      x,
      B + 9,
      f || start ? "#85858a" : "#f1e9db",
      f || start ? 2 : 5,
    );
    if (f && [3, 5, 7, 9, 12, 15, 17, 19, 21, 24].includes(m + capo)) {
      for (let y of (m + capo) % 12 ? [2.5] : [1.5, 3.5])
        circle(c, x - step / 2, T + y * D, 4.5, "#b5aaa063");
    }
    if (f || !start)
      label(c, m, f ? x - step / 2 : 29, B + 29, "#a7afb9", 12, 500);
  }
  for (let s = 0; s < 6; s++) {
    let y = T + s * D;
    label(c, stringName(tuning, s + 1), 9, y, "#c5ccd3", 13, 600);
    line(c, L, y + 1, R, y + 1, "#070809", 1.9 + s * 0.4);
    line(c, L, y, R, y, s < 3 ? "#e4e5e5" : "#b7b5b4", 0.9 + s * 0.38);
    if (s > 2) line(c, L, y - 0.6, R, y - 0.6, "#faf9f8b0", 0.65);
  }
  function dot(p, current) {
    if (!p?.string || p.fret > start + n || (p.fret && p.fret <= start)) return;
    let x = px(p.fret),
      y = T + D * (p.string - 1),
      r = Math.min(D * 0.54, 15, p.fret ? step * 0.48 : 12);
    if (current) {
      c.shadowBlur = 16;
      c.shadowColor = "#56ebc287";
      circle(c, x, y, r, "#65ecc3");
      c.shadowBlur = 0;
    } else {
      circle(c, x, y, r, "#382f2b");
      c.setLineDash([3, 2]);
      c.lineWidth = 1.7;
      c.strokeStyle = "#ffc18f";
      c.stroke();
      c.setLineDash([]);
    }
    label(
      c,
      noteName(p.midi).slice(0, -1),
      x,
      y + 0.4,
      current ? "#102623" : "#ffc18f",
      12,
      750,
    );
  }
  dot(b, false);
  dot(a, true);
}
export function wave(peaks, pos, dur, loop) {
  let [c, w, h] = canvas("wave"),
    n = Math.floor(w / 4),
    scale = Math.max(0.001, ...peaks);
  let ratio = dur ? pos / dur : 0;
  if (loop && dur) {
    let [a, b] = loop;
    c.fillStyle = "#65ecc31b";
    c.fillRect((w * a) / dur, 0, (w * (b - a)) / dur, h);
  }
  for (let i = 0; i < n; i++) {
    let val = peaks[Math.floor((i / n) * peaks.length)] || 0,
      v = (h - 4) * Math.min(1, 0.08 + 0.92 * (val / scale) ** 0.66);
    c.fillStyle = i / n <= ratio ? "#65ecc3" : "#697580";
    c.beginPath();
    c.roundRect(i * 4, h / 2 - v / 2, 2.5, v, 1.2);
    c.fill();
  }
  $("wave").setAttribute("aria-valuemax", Math.ceil(dur));
  $("wave").setAttribute("aria-valuenow", Math.round(pos));
}
export function sheet(notes, index, tuning, locked, select) {
  const parent = $("tab"),
    focus = parent.contains(document.activeElement);
  const start = Math.floor(index / 16) * 16;
  const size = parent.clientWidth < 555 ? 8 : 16,
    from = start + (index - start >= size ? size : 0);
  const last = Math.min(from + size, start + 16);
  parent.replaceChildren();
  for (let i = from - 1; i < last; i++) {
    const names = i < from,
      e = names ? null : notes[i];
    const lane = document.createElement(e ? "button" : "div");
    lane.className =
      "lane" +
      (names ? " names" : i % 4 === 0 ? " bar" : "") +
      (i === index ? " active" : "");
    const time = document.createElement("time");
    time.textContent = e && i % 4 === 0 ? timestamp(e.time) : "";
    lane.append(time);
    if (e) {
      lane.disabled = locked;
      lane.onclick = () => select(i);
      lane.setAttribute(
        "aria-label",
        noteName(e.midi) +
          (e.string
            ? " string " + e.string + " fret " + e.fret
            : " out of range"),
      );
      lane.setAttribute("aria-current", String(i === index));
    }
    for (let s = 1; s <= 6; s++) {
      const row = document.createElement("span");
      if (names) row.textContent = stringName(tuning, s);
      if (e && (e.string ?? 6) === s) {
        let b = document.createElement("b");
        b.textContent = e.fret ?? "×";
        row.append(b);
      }
      lane.append(row);
    }
    parent.append(lane);
  }
  if (focus)
    parent.querySelector("button.active")?.focus({ preventScroll: true });
}
