# Guitar Tabifier

[Download the latest release](https://github.com/Aggredicus/Guitar-Tabifier/releases/latest) · [Testing and build history](https://github.com/Aggredicus/Guitar-Tabifier/actions) · [Rights and privacy](docs/RIGHTS.md)

Learn a melody one note at a time. Guitar Tabifier listens to a clear guitar line, suggests frets on a six-string guitar and waits for you to play the notes back. It runs locally with no account, paid inference API, analytics or third-party runtime dependencies.

## Start playing

**Quick start** — [Download the standalone HTML](https://github.com/Aggredicus/Guitar-Tabifier/releases/latest/download/Guitar-Tabifier.html) and open it in desktop Chrome. No installation is needed. If your browser restricts local file permissions, try the web app or extension.

**Chrome side panel** — Extract the release ZIP. In desktop Chrome, open `chrome://extensions`, enable Developer mode, click **Load unpacked** and select the extracted folder containing `manifest.json`. Pin Guitar Tabifier, then click its pick icon or extension entry beside the video. If permission prompts are unavailable in the panel, use the web app in a separate window.

**Web app** — From the extracted folder or repository root, run `python -m http.server 8000 --bind 127.0.0.1` and open [the local app](http://127.0.0.1:8000/). On Windows, use `py` if needed. Any HTTPS static host serving JavaScript modules also works. Double-clicking index.html may block modules and live audio.

1. Press **Play** to try Afterglow. Select **Demo** for two more original exercises.
2. For an authorized video, open it in another desktop Chrome or Edge tab. Choose **Browser tab**, select that tab and enable **Share tab audio**. Control the video in its own player. The app listens in real time and does not follow the source player's timeline when you seek. Stop before skipping to another song.
3. Alternatively, select **Mic** for live guitar, or **Open file** for a local audio or video clip. Try WAV or MP3 first. The local decoder analyzes channel one. Keep clips under ten minutes and 120 MB, shorter on memory-constrained devices.
4. Stop listening to replay the estimated melody. For a local file, use **Hear tab** to compare the transcription with the recording. Select a fret number to hear the pitch, then **Edit** to correct the pitch, change the string or delete the note.
5. Choose a phrase with the chevrons. Loop it and reduce the speed. **Practice** listens through the microphone and advances when you match each pitch. Mute other sound before starting.
6. **Export tab** saves text or CSV. Sessions are held in memory. Export before changing sources, reloading or closing the page.

## What to expect

- Standard, Drop D, Open G and half-step-down tunings. Capo 0–9. Suggested positions stay within 24 physical frets. Changing tuning recalculates positions. A zero is open relative to the capo and × indicates an unplayable pitch.
- Pitches D2–E6 at A4 = 440 Hz. The detector compares overlapping 55 ms windows every 20 ms. It checks pitch stability and estimates attacks. The live limit is 30 minutes per session.
- Phrases group up to 16 notes for practice. Tab columns are evenly spaced. Playback and CSV use measured onset times. Live review trims outer silence. Pitch estimates cannot tell which string was actually played.
- This release targets single-note melodies. Expect errors with chords, dense mixes, speech, distorted attacks, bends and fast legato. There is no visual hand tracking, automatic song isolation or integration with a streaming service's API. Tab audio availability varies by browser and OS. Use Mic or a local file on mobile.

## Development

With a current Node.js installation, run `npm ci`, `npm test`, `npx playwright install chromium`, then `npm run test:browser`. The browser tests use in-memory assets, simulated streams and generated tones. Build the standalone HTML, unpacked-extension ZIP and checksums with `npm run package` on Linux. Run `npm run test:browser -- --portable` after packaging to exercise the HTML directly. The same source files run in both modes.

For device acceptance, try an authorized isolated guitar tab with tab audio enabled and disabled, stop from the browser sharing indicator, and check for duplicate sound. Try a real microphone with consecutive open strings and repeated notes. Check the side panel and a narrow phone screen. Automated tests cannot establish accuracy on real music or hardware compatibility.

GPL-3.0-only. See [LICENSE](LICENSE). Use only audio you are authorized to analyze. This project grants no rights over third-party compositions or recordings.
