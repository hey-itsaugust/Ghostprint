const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const dir = path.resolve(__dirname, '../dist');
global.piexif = require(path.join(dir, 'piexif.js'));
global.PDFLib = require(path.join(dir, 'pdf-lib.min.js'));
vm.runInThisContext(fs.readFileSync(path.join(dir, 'rewrite.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(dir, 'engine.js'), 'utf8'));
const bytes = blob => blob.arrayBuffer();
const source = new Uint8Array(fs.readFileSync(path.join(dir, 'sample.jpg')));
function exif(a) { return piexif.load(Buffer.from(a).toString('binary')); }
test('JPEG quick clean removes GPS and identifying fields', async () => {
  const old = exif(source);
  assert.ok(Object.keys(old.GPS).length);
  const out = await bytes(jpeg(source, {}));
  const after = exif(out);
  assert.equal(Object.keys(after.GPS).length, 0);
  for (const key of [271,272,305,315]) assert.equal(after['0th'][key], undefined);
  assert.equal(jpeg(new Uint8Array(out))['JPEG comment'], undefined);
});
test('JPEG selective cleaning retains capture date, not GPS', async () => {
  const old = exif(source);
  const after = exif(await bytes(jpeg(source, {date:true})));
  assert.equal(after.Exif[36867], old.Exif[36867]);
  assert.equal(Object.keys(after.GPS).length, 0);
});
test('PDF structural rewrite removes properties, preserves page geometry and content stream', async () => {
  const doc = await PDFLib.PDFDocument.create();
  doc.setAuthor('PRIVATE_AUTHOR_TEST');
  doc.setTitle('PRIVATE_TITLE_TEST');
  doc.addPage([350,500]).drawText('Keep this content', {x:20,y:450});
  const original = await doc.save({useObjectStreams:false});
  const before = await PDFLib.PDFDocument.load(original,{updateMetadata:false});
  const result = await bytes(await processPDF(original,{}));
  const after = await PDFLib.PDFDocument.load(result,{updateMetadata:false});
  assert.equal(after.getAuthor(), undefined); assert.equal(after.getTitle(), undefined);
  assert.deepEqual(after.getPage(0).getSize(), before.getPage(0).getSize());
  assert.deepEqual(after.getPage(0).node.Contents().lookup(0).getContents(),before.getPage(0).node.Contents().lookup(0).getContents());
  assert.ok(!Buffer.from(result).includes(Buffer.from('PRIVATE_AUTHOR_TEST')));
});
test('PDF deep clean removes benign JavaScript marker', async () => {
  const doc=await PDFLib.PDFDocument.create(); doc.addPage();doc.addJavaScript('Fixture','/* GHOSTPRINT_TEST_MARKER */');
  const source=await doc.save({useObjectStreams:false});
  assert.equal((await processPDF(source)).Scripts,'Present');
  const result=await bytes(await processPDF(source,{scripts:true}));
  assert.equal((await processPDF(result)).Scripts,undefined);
  assert.ok(!Buffer.from(result).includes(Buffer.from('GHOSTPRINT_TEST_MARKER')));
});
