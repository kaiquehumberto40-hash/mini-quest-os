// O site publicado: caminhos relativos, arquivos presentes e limites do GitHub Pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
const js = walk(join(root, 'js')), read = (f) => readFileSync(join(root, f), 'utf8');

test('todo import aponta para um arquivo que existe', () => {
  for (const f of js) for (const [, , p] of readFileSync(f, 'utf8').matchAll(/(from\s*|import\(\s*|import\s+)['"]([^'"]+)['"]/g)) if (p !== 'three') { assert.ok(p.startsWith('.'), `${f}: ${p}`); assert.ok(existsSync(resolve(dirname(f), p)), `${f}: ${p}`); }
});
test('sintaxe de todos os módulos', () => { for (const f of [...js.filter(f => !f.endsWith('worker.js')), join(root, 'sw.js')]) execFileSync(process.execPath, ['--check', f]); });
test('HTML, cache e manifesto só citam arquivos existentes e relativos', () => {
  const refs = [...read('index.html').matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => m[1]), core = eval(/CORE = (\[.*?\])/.exec(read('sw.js'))[1]), man = JSON.parse(read('manifest.webmanifest')).icons.map(i => i.src);
  for (const r of [...refs, ...core, ...man]) { assert.ok(!r.startsWith('/'), 'caminho absoluto quebra no GitHub Pages: ' + r); assert.ok(existsSync(join(root, r)), r); }
});
test('ids do HTML usados no código existem', () => {
  const html = read('index.html'); for (const f of js) for (const [, id] of readFileSync(f, 'utf8').matchAll(/getElementById\('([^']+)'\)/g)) assert.ok(html.includes(`id="${id}"`), `${f}: ${id}`);
});
test('motor e modelo das mãos estão no pacote', () => { for (const [f, n] of [['vision.js', 1e5], ['vision_wasm_internal.js', 1e5], ['vision_wasm_internal.wasm', 1e7], ['hand_landmarker.task', 7e6]]) assert.ok(statSync(join(root, 'vendor/mediapipe', f)).size > n, f); });
test('nenhum arquivo publicado passa de 100 MB e .nojekyll existe', () => {
  for (const d of ['js', 'css', 'assets', 'vendor']) for (const f of walk(join(root, d))) assert.ok(statSync(f).size < 100e6, f); assert.ok(existsSync(join(root, '.nojekyll')));
});
