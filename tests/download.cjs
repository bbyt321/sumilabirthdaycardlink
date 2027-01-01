const { chromium } = require('playwright');
const { createHash } = require('node:crypto');
const { readFileSync, mkdirSync, createReadStream } = require('node:fs');
const { createServer } = require('node:http');
const { resolve, extname } = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const manifest = require('../docs/update.json');

async function run() {
  mkdirSync('blender_renders', {recursive:true});
  const browser = await chromium.launch();
  const {pages, apkName}=await import('../docs/releases.js');
  const name=apkName(manifest.version);
  const prefix=new URL(pages).pathname;
  const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json',
    '.apk':'application/vnd.android.package-archive','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml'};
  const server=createServer((req,res)=>{
    if(!req.url.startsWith(prefix)) return res.writeHead(404).end();
    let file=req.url.slice(prefix.length);
    if(!file || file==='docs/') file+='index.html';
    if(!['index.html','update.json',name,`docs/${name}`].includes(file) &&
      !/^docs\/(index\.html|update\.json|page\.css|page\.js|releases\.js|(art|fonts)\/[\w.-]+)$/.test(file)) return res.writeHead(404).end();
    res.setHeader('Content-Type',types[extname(file)] || 'application/octet-stream');
    createReadStream(file).on('error',()=>res.writeHead(404).end()).pipe(res);
  });
  const errors = [];
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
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
    const site=`http://127.0.0.1:${server.address().port}${prefix}`;
    const downloads=[];
    for(const url of [site,site+'docs/']) {
      await page.goto(url);
      await page.evaluate(()=>document.fonts.ready);
      assert(await page.evaluate(()=>document.fonts.check('italic 900 48px Headline') &&
        [...document.images].every(img=>!img.src || img.naturalWidth>0)));
      assert.equal(await page.locator('#download').evaluate(a=>a.href),url+name);
      assert.equal(await page.getAttribute('#release','data-version'),manifest.version);
      assert.deepEqual(await page.evaluate(()=>fetch('./update.json').then(r=>r.json())),manifest);
      await page.click('.shots a');
      assert(await page.isVisible('dialog[open]'));
      await page.keyboard.press('Escape');
      const [download]=await Promise.all([page.waitForEvent('download'),page.click('#download')]);
      downloads.push(download.url());
      assert.equal(await download.failure(),null);
      assert.equal(download.suggestedFilename(),name);
      const file=readFileSync(await download.path());
      assert.equal(file.length,manifest.size);
      assert.equal(createHash('sha256').update(file).digest('hex'),manifest.sha256);
      console.log('Local Pages simulation matched APK and manifest',url);
    }
    // Chromium may abort a navigation as it hands the file to Downloads.
    assert.deepEqual(failed.filter(url=>!downloads.includes(url)),[]);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
