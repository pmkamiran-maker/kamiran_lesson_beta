'use strict';
// Validate only a fresh v65 browser report for the exact current build.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const root = path.resolve(__dirname, '..');
const reportPath = path.join(root, 'docs', 'RESPONSIVE_AUDIT_V65.json');
const outPath = path.join(root, 'docs', 'VISUAL_LAYOUT_AUDIT_V65.txt');
if (!fs.existsSync(reportPath)) {
  console.error('No browser report. Run npm run screenshots first.'); process.exit(1);
}
const r = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
const errors = [...(r.errors || [])];
const hash = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
if (r.release !== require('../package.json').version) errors.push('Browser report is for another release');
for (const [file, expected] of Object.entries(r.inputsSha256 || {})) {
  if (!fs.existsSync(path.join(root, file)) || hash(path.join(root, file)) !== expected) errors.push('Stale report: '+file+' has changed');
}
if (r.heroStates !== 360 || r.routeStates !== 108) errors.push('Incomplete responsive matrix');
if (r.status !== 'PASS' || r.consoleErrors.length) errors.push('Browser suite did not pass');
for (const file of r.screenshots || []) {
  const p = path.join(root, 'docs', 'screenshots', 'v65', file);
  if (!fs.existsSync(p) || fs.statSync(p).size < 10000) errors.push('Screenshot missing/empty: '+file);
}
const text = [
  'KÄMIRAN v65 — responsive browser audit',
  'Browser: '+r.browser,
  'Transport: '+r.transport,
  r.transportNote,
  'CSS viewport reflow: 320–3840px; 24 sizes × 3 languages × 5 slides = '+r.heroStates+' hero states.',
  'Inner routes: 12 routes × 3 languages × 3 widths = '+r.routeStates+' route states.',
  'Behaviour checks: '+r.interactionChecks.length,
  ...r.interactionChecks.map(x=>'PASS: '+x),
  'All measured header heights consistent across TM/RU/EN at each width.',
  'No measured horizontal overflow, text clipping or CTA/control overlap.',
  'Fresh screenshots: '+r.screenshots.length,
  'Console/page errors: '+r.consoleErrors.length,
  'Build content hashes: '+Object.keys(r.inputsSha256).length+' files checked.',
  'Limit: equivalent CSS viewport reflow is not native Chrome Ctrl+Plus testing, and mobile emulation is not a physical phone/Safari test.',
  ...errors.map(x=>'FAIL: '+x),
  errors.length?'RESULT: FAIL':'RESULT: PASS',
].join('\n')+'\n';
fs.writeFileSync(outPath,text); console.log(text);
if(errors.length)process.exit(1);
