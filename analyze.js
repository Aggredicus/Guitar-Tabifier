// SPDX-License-Identifier: GPL-3.0-only
import { scan } from "./core.mjs";
self.onmessage = ({ data: { samples, rate } }) =>
  self.postMessage(
    scan(samples, rate, (progress) => self.postMessage({ progress })),
  );
