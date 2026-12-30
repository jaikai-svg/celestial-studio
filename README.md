# 仙音製所 · Celestial Studio
A local, offline music video editor for Windows browsers. Import user-owned audio, artwork and SRT, edit visual layers, reuse styling and export video. No uploads or external services are required for editing.

## Run
Open `Celestial_Studio.html` in a current Edge or Chrome browser, or double-click `Start_Celestial.bat` on Windows.

## Repository workflow
- Keep the project source, documentation, and self-contained synthetic test fixtures in this repository.
- Do not commit any user songs, artwork, private projects, video exports, APIs or secrets.
- For each requested change, test the editable source, make a versioned commit, and push to the same remote; verify the remote branch head before reporting a successful push.
- Preserve compatibility with the existing .celestial.json project format.

## Current version: 1.2.1
- Fixed preview space allocation with explicit grid rows.
- Fit-to-viewport, manual preview zoom and full workspace expansion.
- Timeline trimming, multi-selection, SRT styling, project presets, audio PCM visualizers, offline draft recovery, short test exports.

## Development checks
`npm install`, then `npm test`. The regression runner evaluates the editor logic and uses a real node canvas to render visuals with synthetic test PCM. It simulates browser media recording and does not replace a Windows Edge / Chrome end-to-end test.
