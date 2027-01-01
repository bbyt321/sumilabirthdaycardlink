import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apkName, compareVersions, githubApk, pagesApk, latestApk, pages, releasesApi } from '../docs/releases.js';

function release(version) {
  const name = apkName(version);
  return { tag_name: `v${version}`, draft: false, prerelease: false, assets: [{
    name, state: 'uploaded', size: 15000000,
    browser_download_url: `https://github.com/bbyt321/sumilabirthdaycardlink/releases/download/v${version}/${name}`
  }] };
}

test('compares version parts numerically, including old two-part tags', () => {
  assert(compareVersions('1.10.0', '1.9.99') > 0);
  assert(compareVersions('1.3.1', '1.3.0') > 0);
  assert.equal(compareVersions('1.2', '1.2.0'), 0);
  assert(compareVersions('1.99.9', '2.0.0') < 0);
});

test('accepts only published, complete game APKs at the exact GitHub tag', () => {
  const sample = release('1.4.0');
  assert.equal(githubApk(sample).url, sample.assets[0].browser_download_url);
  for (const changes of [{draft:true}, {prerelease:true}, {tag_name:'v1.4.0-rc.1'}, {tag_name:'v1.5.0'}, {assets:[]}, {tag_name:null}]) {
    assert.equal(githubApk({...sample, ...changes}), null);
  }
  for (const changes of [{size:0}, {state:'open'}, {name:'different.apk'}, {browser_download_url:'https://example.org/file.apk'}]) {
    assert.equal(githubApk({...sample, assets:[{...sample.assets[0], ...changes}]}), null);
  }
  assert.equal(pagesApk({version:'../1.5',size:1}), null);
  assert.equal(pagesApk({version:'1.5',size:1,url:'https://example.org'}).url, pages + apkName('1.5'));
});

test('chooses the higher version and tolerates unavailable sources', async () => {
  const get = (site, github) => latestApk(async url => {
    assert([pages + 'update.json', releasesApi].includes(url));
    const body = url === releasesApi ? github : site;
    if (body === undefined) throw new Error('offline');
    return body === null ? new Response('', {status:404}) : Response.json(body);
  });
  const site = {version:'1.4.0', size:100};
  assert.equal((await get(site, release('1.4.1'))).version, '1.4.1');
  assert.equal((await get(site, release('1.3.0'))).url, pagesApk(site).url);
  assert.equal((await get(site, null)).version, site.version);
  assert.equal((await get(undefined, release('2.0.0'))).version, '2.0.0');
  assert.equal(await get(), null);
  assert.equal(await latestApk(async () => new Response('<html>')), null);
});
