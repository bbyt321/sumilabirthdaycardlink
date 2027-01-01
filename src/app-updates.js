import { Capacitor } from '@capacitor/core';
import { version } from '../package.json';
import { compareVersions, latestApk } from '../docs/releases.js';

const interval = 6 * 60 * 60 * 1000;
const retry = 10 * 60 * 1000;
const lastCheckKey = `vhc-update-${version}`;

export class AppUpdates {
  constructor(game) {
    this.game = game;
    this.enabled = Capacitor.getPlatform() === 'android';
    if (!this.enabled) return;
    this.button = document.querySelector('#update-check-button');
    this.status = document.querySelector('#update-status');
    this.button.hidden = false;
    this.button.addEventListener('click', () => this.check(true));
    document.querySelector('#update-download').addEventListener('click', () => game.saveState());
    document.querySelector('#update-current').textContent = `Installed version ${version}`;
    document.querySelector('#update-label').textContent = `App update (v${version})`;
    this.nextCheck = 0;
    try { this.nextCheck = Number(localStorage.getItem(lastCheckKey)) || 0; } catch { /* optional cache */ }
  }

  async check(manual = false) {
    if (!this.enabled || this.button.disabled) return;
    const remaining = this.nextCheck - Date.now();
    if (!manual && remaining > 0 && remaining <= interval) return;
    this.button.disabled = true;
    this.status.textContent = 'Checking...';
    const release = await latestApk();
    this.button.disabled = false;
    this.nextCheck = Date.now() + (release ? interval : retry);
    try { localStorage.setItem(lastCheckKey, String(this.nextCheck)); } catch { /* keep the in-memory time */ }
    if (!release) {
      this.status.textContent = manual ? 'Unavailable. Tap to retry' : 'Check for updates';
      return;
    }
    if (compareVersions(release.version, version) <= 0) {
      this.status.textContent = 'Up to date';
      return;
    }
    this.status.textContent = `Get v${release.version}`;
    document.querySelector('#update-version').textContent = `Version ${release.version} is available`;
    const download = document.querySelector('#update-download');
    // Capacitor sends external HTTPS links to Android's browser via ACTION_VIEW.
    download.href = release.url;
    document.querySelector('#update-size').textContent = `${(release.size / 1e6).toFixed(1)} MB`;
    this.game.toggleModal('update-modal', true);
    document.querySelector('[data-close="update-modal"]').focus();
  }
}
