import assert from 'node:assert/strict';
import fs from 'node:fs';
import { products, strategies, valuation } from './dist/data.mjs';
for (const [id,product] of Object.entries(products)) {
  const prices=Object.keys(strategies).map(strategy => valuation(id,strategy).price);
  assert(prices.every(price => price>=product.low && price<=product.high));
  assert(prices[0]<=prices[1] && prices[1]<=prices[2]);
  assert(['สูง','กลาง','ต่ำ'].includes(product.confidence));
}
assert.throws(()=>valuation('unknown','fast'),RangeError);
assert.throws(()=>valuation('sneakers','unknown'),RangeError);
const html=fs.readFileSync(new URL('./dist/index.html',import.meta.url),'utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
assert.equal(ids.length,new Set(ids).size,'HTML IDs must be unique');
for (const match of html.matchAll(/(?:src|href)="(\.\/[^"#]+)"/g)) assert(fs.existsSync(new URL(`./dist/${match[1].slice(2)}`,import.meta.url)),`Missing asset ${match[1]}`);
for(const match of html.matchAll(/href="#([^"]+)"/g)) assert(ids.includes(match[1]),`Missing section ${match[1]}`);
assert(html.includes('ข้อมูลจำลอง') && html.includes('ไม่อัปโหลดภาพ'));
assert.equal([...html.matchAll(/class="prologue-beat(?: [^"]*)?" data-beat="\d"/g)].length,8,'May cutscene needs eight caption beats');
assert.deepEqual([...html.matchAll(/class="prologue-beat[^"]*" data-beat="\d" data-shot="(\d)"/g)].map(m=>m[1]),['1','2','3','4','5','6','6','6'],'Beats must cover storyboard shots 01–06 in order');
assert.equal((html.match(/<h1[ >]/g)||[]).length,1,'Exactly one h1');
assert.equal([...html.matchAll(/class="chapter /g)].length,4,'Cutscene is followed by four sections');
assert(html.includes('class="prologue-beat is-active" data-beat="0"'),'First story beat must be visible before JavaScript');
assert.deepEqual([...html.matchAll(/class="chapter [^"]*" id="([^"]+)"/g)].map(m=>m[1]),['how','demo','next','future'],'After the May cutscene (intro + persona): concept → peak → business');
assert(html.includes('id="prologue-enter" href="#demo" data-product="headphones"') && html.includes('class="prologue-skip" href="#how"'));
assert(html.includes('ลองประเมินหูฟัง') && html.includes('persona สมมติ'));
assert.deepEqual([...html.matchAll(/class="feature reveal" id="([^"]+)"/g)].map(m=>m[1]),['feature-scan','feature-voice','feature-verify'],'Concept presents the three features in order');
assert(html.includes('ยังไม่เปิดให้ใช้งานจริง'),'Features must be labelled as concept, not live');
console.log('PASS: all 9 valuation choices, invalid IDs, unique DOM IDs, local assets, navigation, eight cutscene beats over six shots and four sections.');
