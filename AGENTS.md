# Celestial Studio development
Read DESIGN.md before editing. Preserve the existing project format and manual offline launcher.
Prefer the smallest reversible feature that reduces production effort or improves final output quality.
Keep the optional AI engine isolated from the editor; AI estimates must never be labeled as confirmed timing.
Do not add smart MV, automatically generated visuals, complex composition tools or platform integrations without a new explicit product decision.
Run npm test and python -m unittest discover -s tests -p test_alignment.py before each release. Clearly distinguish actual model tests from mock or Windows-only verification.
Keep all user media, lyrics, output, project data, credentials, downloaded weights and virtual environments out of the public repository.

V1.5 presentation: preserve original DOM control IDs, project version 1 and the legacy visualizer path. New icon-only controls must have accessible labels and title, visible keyboard focus. Keep theme tokens and local SVG icons centralized, actual PCM deterministic for any new effect. Run the Chromium desktop geometry and pointer/keyboard tests before shipping; do not call Windows validation complete without evidence.
