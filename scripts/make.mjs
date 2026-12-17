/**
 * Build the distributable artifacts.
 *
 * Windows gets a real NSIS installer (per-user install, Installed apps entry,
 * uninstaller, in-place upgrades) built from the Forge-packaged app directory.
 * Other platforms keep the portable Forge ZIP output.
 */
import { execSync } from 'node:child_process';

const run = (command) => {
  execSync(command, { stdio: 'inherit' });
};

run('npx electron-forge package');

if (process.platform === 'win32') {
  run('npx electron-builder --prepackaged out/AfterGlowV2-win32-x64 --config electron-builder.yml --publish never');
} else {
  run('npx electron-forge make');
}
