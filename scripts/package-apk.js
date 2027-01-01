import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { apkName, compareVersions } from '../docs/releases.js';

const verify = process.argv.includes('--verify');
const version = JSON.parse(readFileSync('package.json')).version;
const [major, minor, patch] = version.split('.').map(Number);
const versionCode = major * 1_000_000 + minor * 1000 + patch;
const name = apkName(version);
const target = `docs/${name}`;
const source = verify ? target : 'android/app/build/outputs/apk/release/app-release.apk';
const tools = join(process.env.ANDROID_HOME, 'build-tools', '35.0.0');
const badging = execFileSync(join(tools, 'aapt'), ['dump', 'badging', source], { encoding: 'utf8' });
assert(badging.startsWith(`package: name='com.birthday.harbourchaos' versionCode='${versionCode}' versionName='${version}'`),
  'APK ID or version differs from the project');
assert(!badging.includes('application-debuggable'), 'Build a release variant first');
const signature = execFileSync(join(tools, 'apksigner'), ['verify', '--print-certs', source], { encoding: 'utf8' });
const fingerprint = '896e60731c241beceb7a424ef1d861b41c76e3d679681ac6815d4ec44d4ddfd1';
assert(signature.includes(`Signer #1 certificate SHA-256 digest: ${fingerprint}`), 'APK signer differs from v1.2');

const size = statSync(source).size;
const sha256 = createHash('sha256').update(readFileSync(source)).digest('hex');
const manifest = { version, size, sha256 };
const manifestFile = 'docs/update.json';
const previous = existsSync(manifestFile) && JSON.parse(readFileSync(manifestFile));
const html = readFileSync('docs/index.html', 'utf8');
const info = `v${version} &middot; ${(size / 1e6).toFixed(1)} MB`;
const link = `id="download" href="./${name}"`;
const details = `id="release" data-version="${version}">${info}</span>`;
const updated = html.replace(/id="download" href="[^"]*"/, link)
  .replace(/id="release" data-version="[^"]*">[^<]*<\/span>/, details);
assert(updated.includes(link) && updated.includes(details), 'Missing download link or version label');

// Branch-based Pages serves this repository from / or /docs. Installed versions
// look for update.json and the APK side by side at the published site's root.
const homepage = updated.replaceAll('./art/', './docs/art/').replaceAll('./page.', './docs/page.');
const json = JSON.stringify(manifest, null, 2) + '\n';
if (verify) {
  assert.deepEqual(previous, manifest, 'Update manifest does not match APK');
  assert.equal(updated, html, 'Download page has stale version details');
  assert.equal(readFileSync('index.html', 'utf8'), homepage, 'Repository homepage is stale');
  assert.deepEqual(JSON.parse(readFileSync('update.json')), manifest, 'Homepage manifest is stale');
  assert.equal(createHash('sha256').update(readFileSync(name)).digest('hex'), sha256, 'Homepage APK is stale');
} else {
  if (previous) assert(compareVersions(version, previous.version) >= 0, 'Cannot downgrade the published APK');
  copyFileSync(source, target);
  copyFileSync(source, name);
  writeFileSync(manifestFile, json);
  writeFileSync('update.json', json);
  writeFileSync('docs/index.html', updated);
  writeFileSync('index.html', homepage);
  if (previous && previous.version !== version) {
    for (const folder of ['docs', '.']) {
      const old = join(folder, apkName(previous.version));
      if (existsSync(old) && createHash('sha256').update(readFileSync(old)).digest('hex') === previous.sha256) unlinkSync(old);
    }
  }
}
console.log(`Verified ${target} (${size} bytes, SHA-256 ${sha256})`);
