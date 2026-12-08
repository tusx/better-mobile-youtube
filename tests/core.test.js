const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const c=require('../src/core');
test('invalid stored data is sanitized',()=>{assert.equal(c.normalize({speed:99}).speed,1);assert.equal(c.normalize({speed:0}).speed,1);assert.equal(c.normalize({quality:'10000'}).quality,'auto');assert.equal(c.normalize({captions:'false'}).captions,null);});
test('manual preferences survive normalization',()=>{assert.equal(c.normalize({speed:1.75,captions:false}).speed,1.75);assert.equal(c.normalize({captions:false}).captions,false);});
test('caps choose highest available not above limit',()=>{assert.equal(c.quality(['hd2160','medium','large','hd720'],'1080'),'hd720');assert.equal(c.quality(['medium','large'],'1080'),'large');assert.equal(c.quality(['hd2160'],'1080'),null);assert.equal(c.quality([],'auto'),'auto');assert.equal(c.quality(['unknown'],'480'),null);});
test('strict host scope',()=>{assert(c.supportedHost('music.youtube.com'));assert(!c.supportedHost('youtube.com.example.com'));assert(!c.supportedHost('example.com'));});
test('manifest is Firefox scoped and every file exists', () => {
  const manifest = JSON.parse(fs.readFileSync('manifest.json'));
  assert.equal(manifest.manifest_version, 2);
  assert.deepEqual(manifest.permissions, ['storage','https://returnyoutubedislikeapi.com/*']);
  const hosts = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'];
  for (const block of manifest.content_scripts) {
    const expected = block.js.includes('app.js') ? hosts : hosts.slice(0, 3);
    assert.deepEqual(block.matches, expected.map(host => 'https://' + host + '/*'));
    for (const path of [...block.js, ...block.css]) assert(fs.existsSync(path));
  }
  assert(!JSON.stringify(manifest).includes('<all_urls>'));
  for (const path of [...manifest.background.scripts, manifest.browser_action.default_popup]) assert(fs.existsSync(path));
});

test('filter defaults and independent Shorts preferences',()=>{for(const k of ['recommendationNewTab','hideMembers','shortsSpeedEnabled'])assert.equal(c.normalize()[k],false);assert.equal(c.normalize().shortsAutoScroll,true);assert.equal(c.normalize().feedNewTab,true);assert.equal(c.normalize({shortsSpeed:9}).shortsSpeed,1);const v=c.normalize({shortsSpeed:1.75,speed:1.25});assert.equal(v.shortsSpeed,1.75);assert.equal(v.speed,1.25);});
