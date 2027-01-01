const { chromium } = require('playwright');
const { createHash } = require('node:crypto');
const { readFileSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const manifest = require('../docs/update.json');

async function run() {
  mkdirSync('blender_renders', {recursive:true});
  const browser = await chromium.launch();
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', e => errors.push(e.message));
    const failed = [];
    page.on('requestfailed', request => failed.push(request.url()));
    for (const [width,height] of [[1440,900],[390,844],[320,568],[844,390],[768,1024]]) {
      await page.setViewportSize({width,height});
      await page.goto(pathToFileURL(resolve('docs/index.html')).href);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({path:`blender_renders/download-${width}.png`});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
        [...document.images].every(img=>!img.src || img.naturalWidth>0)));
      const action=await page.locator('#download').boundingBox();
      assert(action.y+action.height<=height,`Download outside viewport ${width}`);
      await page.click('.shots a');
      await page.click('#next');
      assert.equal(await page.textContent('#caption'),'Star Ferry Heist');
      await page.keyboard.press('Escape');
      await page.click('summary');
      assert(await page.isVisible('details[open] p'));
      console.log('Layout, gallery and installation section',width,height);
    }
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#download')]);
    assert.equal(await download.failure(),null);
    assert.equal(download.suggestedFilename(),`Victoria-Harbour-Chaos-${manifest.version}.apk`);
    const file=readFileSync(await download.path());
    assert.equal(file.length,manifest.size);
    assert.equal(createHash('sha256').update(file).digest('hex'),manifest.sha256);
    // Chromium may abort the document navigation as it hands the verified file to Downloads.
    assert.deepEqual(failed.filter(url=>url!==download.url()),[]);
    assert.deepEqual(errors,[]);
    console.log('APK matches manifest',download.suggestedFilename());
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
