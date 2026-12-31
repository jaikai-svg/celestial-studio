# 仙音製所 · Celestial Studio
A local, offline music video editor for Windows browsers. Import user-owned audio, artwork and SRT, edit visual layers, reuse styling and export video. No uploads or external services are required for editing.

## Run
Open `Celestial_Studio.html` in a current Edge or Chrome browser, or double-click `Start_Celestial.bat` on Windows.

## Repository workflow
- Keep the project source, documentation, and self-contained synthetic test fixtures in this repository.
- Do not commit any user songs, artwork, private projects, video exports, APIs or secrets.
- For each requested change, test the editable source, make a versioned commit, and push to the same remote; verify the remote branch head before reporting a successful push.
- Preserve compatibility with the existing .celestial.json project format.

## Optional local AI (V1.4)
- Install 64-bit Python 3.12, then run `Setup_Celestial_AI.bat` once (Internet required for Python packages and ~464 MB Whisper model; allow ~2 GB disk space).
- Run `Start_Celestial.bat`, import music and paste original lyrics or import SRT, then use **歌詞對拍 → 自動對齊**. The regular launcher automatically uses AI when installed; open the HTML directly for dependency-free manual editing.
- The local engine uses faster-whisper small CPU INT8 word timestamps, normalized original-text sequence matching, and conservative ambiguity rejection. This is ASR-assisted near alignment, not phoneme-level singing forced alignment. Only time candidates are applied after confirmation; original lyrics and manual timing are protected. Review all candidates and use the existing validation tools. In V1.4.2 the one-click action applies candidates automatically and is one undoable transaction.
- No music or lyrics are sent outside the local machine. The server listens on 127.0.0.1:8765; model setup downloads from Hugging Face, later inference reads local weights. Save the existing project before switching launchers: browser drafts are origin-specific.
- Up to 10 minutes/300 lines/2500 characters; Mandarin lyrics are the initial supported use case. Long, unclear, repeated or omitted singing can be unresolved; do not treat those timestamps as verified.
- [faster-whisper](https://github.com/SYSTRAN/faster-whisper) and [Whisper small model](https://huggingface.co/Systran/faster-whisper-small) are MIT; model revision is pinned. Dependencies are separately licensed and installed by the setup script. No weights are redistributed.

## Current version: 1.6.0 — Four-stage reliability and workflow release

Transactional imports, isolated draft recovery, explicit export preflight, lossless transport compression, audio-clock review, and reproducible source modules. Build with `python tools/build_editor.py`; run `npm test`, `npm run test:browser`, and Python unittest discovery. `tools/package_release.py --output <file.zip>` verifies and packages the one-folder runtime. Actual song candidate coverage is not verified human timing.

### 1.5.8 — Lossless Master & Output Quality Audit

- AI lyric tail display is 0.10–0.30 s, default 0.30 s, capped by the next visible cue and audio/video bounds.
- Normal local launcher offers **lossless master MKV** (default when available): every full-resolution RGB canvas frame is encoded FFV1/bgr0, and mono/stereo audio is PCM float32. Unmodified audio is decoded in the native source sample rate by PyAV, without a second lossy compression or browser resampling; repaired audio uses exact selected float PCM with sample-aligned trimming and silence. An already compressed source is not restored. The worker sends frames over loopback, the native encoder streams to a temporary file, and the completed file streams to the chosen destination or browser download. Keep the editor and local engine open; expect larger files. No external upload or new package beyond existing av/numpy, no video encoder binaries bundled. The job is cancellable and validates frame/sample counts.
- High-quality publication background export prefers supported H.264/AAC MP4 or VP9/Opus WebM (VP8 fallback), targeting 20 Mbps 1080p / 12 Mbps 720p and up to 320 kbps stereo audio. Preserve matching source sample grids; use a windowed bandlimited sinc when standard codec conversion is required. Publication formats are still lossy. One final encoder flush, bounded queues and deterministic frame clock; memory cap for the in-memory publication muxer. No silent downgrade: explicit foreground-only compatibility mode cancels if the tab becomes hidden.
- Audit: Chromium real background/foreground VP9 samples both 48/48 frames at 24 fps and identical decoded video/audio; native background 48/48 frames, 96,000 frames of 48 kHz PCM exactly equal the decoded source segment, first displayed RGB frame zero pixel differences. Synthetic native RGB/PCM tests cover every frame, native 44.1 kHz trim and silence. Regression and model alignment unit tests passed; Windows AAC/MP4 native render and full-length disk throughput require user acceptance.

## 1.5.7 — Song-Aware Alignment & Stable CC

- Subtitle lanes prioritize existing CC1 and stationary clips; moving an overlapping CC2 clip earlier never displaces CC1. Vacated overlap returns the moved clip to the lowest available track. Source lyric order survives partial alignment, save/reopen and subsequent re-alignment.
- Revision 4 adds offline line-level phonetic comparisons using a bundled tone-free character reading dictionary derived from pypinyin 0.55.0 (MIT, license retained; reproducible builder in tools/). Exact and prior context matches remain anchors. Monotone ASR windows use actual word timestamps, bounded edits and competing-path rejection. A single remaining line between anchors can be offered as a lower-confidence, priority-review candidate. The dictionary does not recognize audio or invent missing words; no extra model or pip installation needed.
- Unresolved estimated lyric lines retain their text and editable tentative positions, visibly marked pending, but do not cover accepted subtitles in preview/video/SRT or shorten their tail hold. Imported prior real time ranges are preserved. Manual timing changes re-enable pending lyrics.
- Normal loopback launch uses one-click alignment. A file-mode editor can pair with the running localhost engine through a one-time user-confirmed popup and MessageChannel, without moving or saving its project. No CORS relaxation, only own job requests; a stopped engine must be started with the launcher, then retry in the original tab. New backend versions need one upgrade restart, not a restart for every song.

## 1.5.6 — Row Marquee & Lyric Tail

- Drag from an empty area within a timeline row to marquee-select only that row's intersecting clips. Ctrl/Shift adds to the existing selection; a simple click still seeks. Escape cancels without moving anything; extending past the viewport scrolls horizontally. Use existing group move/trim, copy/delete and undo.
- Optional local alignment revision 3 uses a second, bounded context search for a unique contiguous ASR window with limited transcription substitutions. It uses real recognized word timestamps, rejects ambiguous competing matches and does not fabricate missing syllables. Existing candidate and low-confidence semantics remain.
- AI alignment provides adjustable 0–0.75 s subtitle tail hold (default 0.35 s), bounded by the next cue and audio/video end. Original recognized timing remains the basis; this is a display hold, not an acoustic measurement. Manual start/end markers, adjusted and calibrated cues are protected on rerun. Review remains necessary.

## 1.5.5 — AI Launcher Recovery

- The main launcher no longer silently opens manual mode after an incomplete installation. It checks the folder, model files and dependency imports; prompts explicitly for repair (R), manual mode (M) or quit (Q). Existing model files are reused; setup installs dependencies and verifies readiness before launch.
- The editor shows the AI connection state, explains an old server version or missing model, and reports connection failures separately from alignment failures. Close the previous engine before starting a newer version. Save existing drafts as project files before switching between file and loopback origins.
- Windows batch execution and real inference require Windows acceptance; startup checks and browser/API behavior are covered by tests.

## 1.5.4 — Background Export & Lyrics

- WebCodecs worker renders every frame from a frozen project snapshot using the exact scene functions and decoded (optionally repaired) PCM. H.264/AAC MP4 when the environment supports both codecs, otherwise VP8/Opus WebM; explicit foreground MediaRecorder compatibility mode. Keep app open and computer awake, but switch apps/tabs or continue editing. Export fails rather than silently omitting frames.
- Two-stage opaque preview composition and project-FPS playback updates; preview render resolution adapts to display size during playback only. Full-resolution paused view and exports. Subtitle lanes pack automatically into the lowest available non-overlapping row; visual layer order stays explicit.
- TXT and pasted lyrics with reviewable annotation cleanup, numeric syllable counts, breathing marks and estimated explicit gaps. No source words rewritten. SRT unchanged.
- Single-root offline Windows release containing runtime files only. Large font assets are WOFF2 containers with complete glyphs, metadata and licenses preserved; pinned original and delivery hashes in fonts/manifest.json. Source builder requires fontTools 4.61.1 and Brotli 1.2.1 (pip install fonttools==4.61.1 brotli==1.2.1). The bundle includes upstream MIT-licensed mp4-muxer 5.2.2 and webm-muxer 5.1.4 in inert script blocks for the dedicated worker; exact upstream notices retained. No runtime npm dependencies.

## 1.5.3 — Timeline & Finale

- Direct timeline layer headers: drag reorder in painter order, toggle visibility, double-click or F2 rename, Alt+Up/Down keyboard reorder. Empty lanes compact only after a completed edit; occupied lanes remain independent.
- Ctrl+B splits selected visual layers without resetting their animation clock, or splits subtitle text at a nearby grapheme/word boundary, with editable adjusted timing. The single audio track remains non-destructively trimmable.
- Frame state is reset before painting; same-size UI refreshes no longer reset the canvas. Overlapping lyric cues show the most recently started cue alone. Actual Windows display validation remains necessary.
- Three editable outro presets, placed after the last cue and extending the video only if necessary. Reusing a style omits old title, cover override and timed outro; full projects still retain artwork.

## 1.5.2 — Celestial Typography & Atmosphere

- 10 real offline open font families (Long Cang, Iansui, Noto Serif TC, Noto Sans TC, Knewave, Orbitron, Bebas Neue, Montserrat, Cinzel, Caveat); 18 reversible poster profiles. The full release includes complete font assets encoded as local scripts (large assets compressed to WOFF2 in V1.5.4); load only selected faces using FontFace. No network requests at editing/export time, no Windows installation. Long Cang has incomplete Traditional Chinese coverage; missing glyphs fall back to Iansui and system fonts.
- The original SIL OFL texts, pinned upstream URLs and verified Git blob hashes are in `fonts/`. Generated `fonts/*.js` are deliberately not checked into Git. Build from source with `python fonts/build_pack.py` (Python 3, network only during this build); the Windows ZIP is already built. Extract the entire folder, including `fonts`. The optional AI server serves only the exact ten static font assets from loopback.
- Artistic text effects (champagne, aurora, neon, outline, two-tone echo, slow light sweep), adjustable color and strength. Independent of typeface and existing text entrance animation.
- Independent **仙音光塵** timeline layer: stardust, floating embers, petals, soft bokeh, falling meteor streaks; amount/size/speed/opacity/color/seed and optional real PCM bass response. Foreground text and lyrics remain readable: initial layer inserted below text. Frame positions derive from project time and stable seed.
- Two additional image effects: cinematic slow breathing and music breathing. Both combine slow continuous motion with bounded optional audio response. Existing effects unchanged.
- Browser tests require the built font pack to validate actual FontFace loading and rendering. Export waits for selected packaged typefaces; missing fonts block export instead of silently using different typography.

## V1.5.1 — Poster & Record Studio

- Curated CJK/Latin local typefaces, eight poster typography presets (width, slant, tracking, weight, outline/shadow), visible font sample and custom installed family. Optional fonts must be installed locally; unavailable glyphs fall back to system CJK fonts. No remote font fetch or redistribution.
- Select **加入仙音唱片版型** to add a separately editable album jacket/vinyl, PCM-reactive player spectrum with real elapsed progress, and song title. Existing layers remain unchanged; one undo removes the three additions. Jacket can use background art or import separate cover art. Brand text supports orbit, record or text-only.
- Select timeline clips without stopping playback or seeking; use ruler/playhead or cue-jump to seek. Actual audio trimming temporarily stops and re-schedules audio; visual editing keeps playback running. Selected loop range is locked when playback starts.
- Click visible preview objects to select them; hold left button and scroll to scale, or scroll over a visible object without holding. A held gesture or short scroll sequence is one undo. Masks are selected explicitly to avoid intercepting every click. Text, image, visualizer, and selected mask support proportional scaling.
- Image effects are independent of existing entrance animation: breath, gentle shake, soft-focus, bass pulse, drift; strength and speed editable. Deterministic at a given project timestamp, real PCM for bass, same renderer in preview and export.

## V1.5.0 — Noir Gold

- Redesigned desktop workspace: original vector brand mark, consistent black/gold UI, labelled icon controls, focus/keyboard support, visible undo and redo, responsive fixed timeline with sticky ruler.
- Six opt-in Studio PCM visualizers: bars, mirrored bars, waveform, spectral ribbon, radial and vinyl. New layers default to Studio; legacy layers remain unchanged unless a creator selects Studio. Four palette presets; 4096-point stereo FFT preserves out-of-phase stereo energy. The editor uses the same deterministic renderer for preview and export.
- New project brand layer optionally renders the star-orbit mark. Legacy project file format remains version 1, original artwork/lyrics and render settings are preserved.
- Browser regression checks five desktop viewport sizes, icon names, dock behavior, real pointer/keyboard operations, repair and save/load, palette undo/redo. Run `npm test` plus the optional browser tests described below.

## V1.4.3

- One-click vocal hiss repair uses the approved center-focused spectral de-esser locally in a cancellable browser Worker, without AI installation. Toggle original/repaired, undo/redo, and export the same active audio. Project stores the original file and versioned effect setting; reopening recomputes the effect, not a second lossy copy. Not source separation or removal of every AI artifact.
- One-click AI alignment applies evidence-based candidates automatically, without a second confirmation. A single undo restores prior timings. Manual timings and original text remain protected; repeated lyrics use two-direction boundary agreement to reduce ambiguity.
- Persistent subtitle and visual lane assignments are saved in compatible V1 project files. Horizontal edits never merge separated lanes; drag vertically into an unoccupied same-type lane to merge deliberately.
- Save/export dialog asks for file name and location only on request. The native browser save-file picker is used when available; otherwise ordinary downloads follow browser settings. Cancel does not save or start a render.
- The standard launcher opens the local AI editor if its optional dependencies/model already exist. Directly opening the HTML is the dependency-free manual path.
- Clean timeline: no demo launcher or redundant deselect button; click blank space or Escape to clear selection.
- Delete selected clips, Ctrl+C/V paste at playhead, Ctrl+D duplicate visual/subtitle clips in place, Ctrl+A select timeline, Ctrl+Z undo and Ctrl+Y or Ctrl+Shift+Z redo (60 edits). Text inputs retain native browser editing.
- Overlapping subtitle/visual clips automatically use distinct visible lanes; non-overlapping clips share rows. Visual overlaps respect compositing order; timing and actual compositing remain unchanged. Live reflow while dragging.
- The existing single main music track can be deleted, undone, or restored from editor clipboard after deletion; no second soundtrack is silently created.
- Lyric timing workspace: paste plain lyrics, mark start/end during playback, continuous tap, undo, two-point time calibration, and validation warnings. Estimated or imported cues are not treated as verified.
- Next-song template: keep layout, subtitle styles, masks, motion and visualizer; start with new audio, artwork and lyrics. Replace image content in-place.
- Fixed preview space allocation with explicit grid rows.
- Fit-to-viewport, manual preview zoom and full workspace expansion.
- Timeline trimming, multi-selection, SRT styling, project presets, audio PCM visualizers, offline draft recovery, short test exports.

## Product and architecture contract
See [DESIGN.md](DESIGN.md).

## Development checks
`npm install`, then `npm test`. The regression runner evaluates the editor logic and uses a real node canvas to render visuals with synthetic test PCM. Optional real Chromium keyboard/pointer smoke test: install Playwright and set `CHROMIUM_EXECUTABLE` to a local Chromium executable (or install `@sparticuz/chromium` for headless testing), then run `node tests/browser-regression.cjs`.
Run `python -m unittest discover -s tests -p test_alignment.py` for deterministic alignment and input validation tests (no downloaded model needed). The JS tests simulate browser media recording and does not replace a Windows Edge / Chrome end-to-end test.

### Studio export validation
`CHROMIUM_CPU=1 TEST_REPAIR_EXPORT=/tmp/celestial_export node tests/browser-regression.cjs`
runs the optional hardware-independent Chromium capture fixture. Inspect the produced container with ffprobe/ffmpeg to verify video and audio streams, moving spectrum frames and repaired audio. The cloud software encoder exercises the real capture path; it does not certify Windows GPU acceleration or a sustained target frame rate.
