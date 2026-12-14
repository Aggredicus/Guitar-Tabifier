# Guitar Tabifier

**Hear it. Find it. Play it.** A free, local-first guitar learning tool inspired by the general idea of following music as it plays, independently implemented without copying OrbKord source, assets, or tabs.

[Try the web app once GitHub Pages is enabled](https://aggredicus.github.io/Guitar-Tabifier/) · [Source](https://github.com/Aggredicus/Guitar-Tabifier)

## v0.1 — reconstructed alpha
- Live monophonic pitch estimation (Web Audio, normalized difference / periodicity).
- Standard and Drop D tuning, suggested fretboard positions, rolling six-string tab.
- Microphone and explicit browser-tab audio selection; no video analysis or audio recording.
- Original synthetic exercise; in-memory phrase playback at 50%, 75% or 100%.
- Experimental Chromium side panel; no site host permissions, no content script, no scraping.
- No third-party runtime dependencies or cloud services.

### Try locally
Run `python -m http.server 8000` from the repository root, then open http://localhost:8000. Use the original demo first. For live microphone, grant permission and play a single note at a time. For authorized tab audio on desktop Chrome/Edge, open the source in another tab, choose Share tab audio, select that tab and enable audio in the picker. Stop sharing when finished. Audio availability depends on browser and operating system.

### Extension (experimental)
In desktop Chrome, open chrome://extensions, enable Developer mode, select Load unpacked and choose the repository root. Click the extension toolbar icon to open its side panel. Microphone and sharing permission behavior in the side panel requires real-browser verification; if unavailable, use the web app alongside the video. No Chrome Web Store publication is claimed.

### Tests
`node --test tests/core.test.mjs`. Synthetic signals test pitch recognition, silence, fingering and repeated notes separated by silence. These tests are not evidence of accuracy on songs or mixed recordings. Browser manual acceptance remains required.

### Rights and privacy
Use only sources you are authorized to analyze, including your own performance, appropriately licensed music and public-domain compositions with rights-cleared recordings. Check source platform terms. The software does not fetch YouTube media, bypass access restrictions, record files, distribute tabs, or upload audio. User-selected live streams are processed in memory; the display-sharing API requires a video track even though the program does not read its frames. Generated notes remain in memory until cleared or the page closes. Local processing does not automatically make transcription lawful; software licensing does not grant rights to music. See [rights and privacy](docs/RIGHTS.md).

### Roadmap
- [x] Reconstructed pitch, tab, fretboard, microphone and original demo implementation.
- [x] Browser sharing and experimental side-panel source.
- [ ] Manual desktop Chrome/Edge and microphone acceptance, Pages deployment verification.
- [ ] Accurate onset and legato segmentation, timing and rhythm.
- [ ] Polyphonic guitar/chord detection, source separation and uncertain-note handling.
- [ ] Media-time synchronization and phrase navigation for supported authorized sources.
- [ ] Camera-based fingering assistance only where consent and rights allow.

GPL-3.0-only; existing LICENSE preserved. No warranty. Contributions welcome.
