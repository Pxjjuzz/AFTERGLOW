# Repository workflow

The user prefers completed work to be committed and pushed to `main`. Use `main` as the working and push branch unless the user explicitly requests another branch. Fetch and reconcile remote changes before pushing; preserve existing work and history.

Whenever changes are made, bump the version in the same pass (patch for fixes, minor for new features) in `package.json`/`package-lock.json`, note them in `CHANGELOG.md`, and rebuild the installer EXE in `dist/` so its filename carries the new version. Do not push or tag a release unless the user asks.
