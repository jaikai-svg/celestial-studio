# 仙音製所 · Celestial Studio
A local, offline music video editor for Windows browsers. Import user-owned audio, artwork and SRT, edit visual layers, reuse styling and export video. No uploads or external services are required for editing.

## Run
Open `Celestial_Studio.html` in a current Edge or Chrome browser, or double-click `Start_Celestial.bat` on Windows.

## Repository workflow
- Keep the project source, documentation, and self-contained synthetic test fixtures in this repository.
- Do not commit any user songs, artwork, private projects, video exports, APIs or secrets.
- For each requested change, test the editable source, make a versioned commit, and push to the same remote; verify the remote branch head before reporting a successful push.
- Preserve compatibility with the existing .celestial.json project format.
