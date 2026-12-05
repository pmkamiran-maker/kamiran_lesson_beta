'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
for (const rel of ['runtime/cms.json','src/default-cms.json','public/img/asset-sources.json']) {
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) throw new Error(`Missing ${rel}`);
}
const runtime = JSON.parse(fs.readFileSync(path.join(ROOT,'runtime/cms.json'),'utf8'));
const defaults = JSON.parse(fs.readFileSync(path.join(ROOT,'src/default-cms.json'),'utf8'));
if (runtime.version !== '64.0.0' || defaults.version !== '64.0.0') throw new Error('v64 CMS migration is not applied');
if ((runtime.settings?.heroSlides || []).length !== 5) throw new Error('Five hero slides are required');
const external = (runtime.mediaLibrary || []).filter(x => String(x.path || '').startsWith('/img/external/v64/'));
if (external.length < 43) throw new Error(`Expected at least 43 external photos, found ${external.length}`);
console.log(`KÄMIRAN v64 migration present: ${external.length} external photos, 5 hero slides, CMS ${runtime.version}`);
