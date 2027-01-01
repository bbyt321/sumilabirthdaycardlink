// The Android app and the download page only accept APKs from these two locations.
const repository = 'bbyt321/sumilabirthdaycardlink';
export const pages = 'https://bbyt321.github.io/sumilabirthdaycardlink/';
export const releasesApi = `https://api.github.com/repos/${repository}/releases/latest`;
const app = 'Victoria-Harbour-Chaos';

export function apkName(version) {
  return `${app}-${version}.apk`;
}

function validVersion(value) {
  return typeof value === 'string' && /^(?:0|[1-9]\d{0,3})(?:\.(?:0|[1-9]\d{0,2})){1,2}$/.test(value);
}

export function compareVersions(a, b) {
  if (!validVersion(a) || !validVersion(b)) throw new TypeError('Invalid release version');
  const [major, minor, patch = 0] = a.split('.').map(Number);
  const [otherMajor, otherMinor, otherPatch = 0] = b.split('.').map(Number);
  return major - otherMajor || minor - otherMinor || patch - otherPatch;
}

function validSize(size) {
  return Number.isSafeInteger(size) && size > 0;
}

export function githubApk(release) {
  if (release?.draft || release?.prerelease || !Array.isArray(release?.assets)) return null;
  const tag = release.tag_name;
  const version = typeof tag === 'string' && tag.replace(/^v/, '');
  if (!validVersion(version)) return null;
  for (const name of [apkName(version), `${app}.apk`]) {
    const url = `https://github.com/${repository}/releases/download/${tag}/${name}`;
    const apk = release.assets.find(asset => asset?.name === name && asset.state === 'uploaded'
      && asset.browser_download_url === url && validSize(asset.size));
    if (apk) return { version, url, size: apk.size };
  }
  return null;
}

export function pagesApk(manifest) {
  if (!validVersion(manifest?.version) || !validSize(manifest.size)) return null;
  return { version: manifest.version, size: manifest.size, url: pages + apkName(manifest.version) };
}

async function read(url, parse, fetchImpl) {
  const request = new AbortController();
  const timer = setTimeout(() => request.abort(), 6500);
  try {
    const response = await fetchImpl(url, { cache: 'no-store', signal: request.signal, credentials: 'omit' });
    return response.ok ? parse(await response.json()) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function latestApk(fetchImpl = globalThis.fetch) {
  const [site, github] = await Promise.all([
    read(pages + 'update.json', pagesApk, fetchImpl),
    read(releasesApi, githubApk, fetchImpl)
  ]);
  if (site && (!github || compareVersions(site.version, github.version) >= 0)) return site;
  return github;
}
