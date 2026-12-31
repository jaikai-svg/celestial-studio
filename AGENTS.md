# Celestial Studio development
Read DESIGN.md before editing. Preserve the existing project format and manual offline launcher.
Prefer the smallest reversible feature that reduces production effort or improves final output quality.
Keep the optional AI engine isolated from the editor; AI estimates must never be labeled as confirmed timing.
Do not add smart MV, automatically generated visuals, complex composition tools or platform integrations without a new explicit product decision.
Run npm test and python -m unittest discover -s tests -p test_alignment.py before each release. Clearly distinguish actual model tests from mock or Windows-only verification.
Keep all user media, lyrics, output, project data, credentials, downloaded weights and virtual environments out of the public repository.

V1.5 presentation: preserve original DOM control IDs, project version 1 and the legacy visualizer path. New icon-only controls must have accessible labels and title, visible keyboard focus. Keep theme tokens and local SVG icons centralized, actual PCM deterministic for any new effect. Run the Chromium desktop geometry and pointer/keyboard tests before shipping; do not call Windows validation complete without evidence.

## V1.6 source and release contract
First-party source lives under src/editor in explicit load order; src/shell.html contains the DOM/CSS, and src/vendor contains the unchanged licensed muxers. Edit source modules, then run python tools/build_editor.py; never hand-edit the generated HTML. The classic-script bundle preserves offline file mode and the existing DOM/project API. New modules should expose narrow functions and must not create duplicate listeners.
Run npm run check:bundle, npm test, python -m unittest discover -s tests -p 'test_*.py', and npm run test:browser. The stability-browser suite exercises failure paths with synthetic records. Use tools/package_release.py to create the exact allowlisted runtime ZIP. Keep all real songs and reference labels outside Git. Candidate coverage is not timing accuracy: independently A/D-marked cues provide onset/end error; a click-confirmed cue does not count as an independent timing measurement.
