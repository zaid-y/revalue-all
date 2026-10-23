import { products, valuation, money } from './data.mjs';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const sections = $$('.chapter');
const prologue = $('#prologue');
const prologueBeats = $$('.prologue-beat');
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
const state = { reduced: systemMotion.matches, product: 'headphones', strategy: 'balanced', scroll: 0, chapter: 0, sectionProgress: 0, inPrologue: true, prologueProgress: 0, prologueShot: 0, prologueTime: 0, pointer: { x: 0, y: 0 } };
const gsap = window.gsap;
let animations;
let scene;
let offsets = [];
let needsScroll = true;
const dialog = $('#detail-dialog');
let dialogTrigger;

function measureSections() {
  offsets = sections.map(section => ({ top: section.offsetTop, height: section.offsetHeight }));
  needsScroll = true;
}
function updateScroll() {
  const top = scrollY;
  const readPoint = top + innerHeight * 0.45;
  let index = 0;
  offsets.forEach((item, i) => { if (readPoint >= item.top) index = i; });
  state.scroll = top / Math.max(1, document.documentElement.scrollHeight - innerHeight);
  state.inPrologue = top < offsets[0].top - innerHeight * 0.35;
  state.prologueProgress = Math.max(0, Math.min(1, (top - prologue.offsetTop) / Math.max(1, prologue.offsetHeight - innerHeight)));
  state.prologueShot = Math.min(prologueBeats.length - 1, Math.floor(state.prologueProgress * prologueBeats.length));
  // Beat time (0–8) drives the May cutscene; beats map onto the six storyboard shots.
  state.prologueTime = state.prologueProgress * prologueBeats.length;
  const shot = prologueBeats[state.prologueShot].dataset.shot;
  prologue.dataset.beat = String(state.prologueShot);
  prologue.dataset.shot = shot;
  // Black first frame: the lit diorama fades in only after the first caption has landed.
  document.body.style.setProperty('--intro-scene-opacity', state.reduced ? '0' : String(Math.max(0, Math.min(1, (state.prologueTime - .12) / .45))));

  $('#prologue-step').textContent = shot.padStart(2, '0');
  $('#prologue-progress-fill').style.width = `${state.prologueProgress * 100}%`;
  prologueBeats.forEach((beat, i) => beat.classList.toggle('is-active', i === state.prologueShot));
  $('#prologue-enter').tabIndex = state.reduced || state.prologueShot === prologueBeats.length - 1 ? 0 : -1;
  document.body.classList.toggle('is-prologue', state.inPrologue);
  state.chapter = index;
  state.sectionProgress = Math.max(0, Math.min(1, (top - offsets[index].top + innerHeight * 0.3) / offsets[index].height));
  $('.rail-track i').style.height = `${state.scroll * 100}%`;
  $('.rail-number').textContent = sections[index].dataset.chapter;
  $('.chapter-caption-number').textContent = sections[index].dataset.chapter;
  $('.chapter-caption-title').textContent = sections[index].dataset.title;
  $('.site-header').classList.toggle('scrolled', top > 30);
  $('.site-header').classList.toggle('on-light', !state.inPrologue && sections[index].classList.contains('light-section'));
  document.body.style.backgroundColor = state.inPrologue ? '#000000' : sections[index].classList.contains('light-section') ? '#ebede3' : '#0b1849';
  document.body.dataset.chapter = String(index);
  scene?.onScroll();
  needsScroll = false;
}
function animatePage() {
  animations?.revert();
  document.body.classList.toggle('reduce-motion', state.reduced);
  document.body.classList.toggle('prologue-motion', !state.reduced);
  document.documentElement.style.scrollBehavior = state.reduced ? 'auto' : '';
  document.body.classList.toggle('js-motion', Boolean(gsap && !state.reduced));
  $('.motion-toggle').setAttribute('aria-pressed', String(state.reduced));
  $('.motion-toggle span').textContent = state.reduced ? 'Motion off' : 'Motion on';
  $('.motion-toggle').setAttribute('aria-label', state.reduced ? 'เปิดการเคลื่อนไหว' : 'ลดการเคลื่อนไหว');
  if (gsap && !state.reduced) {
    gsap.registerPlugin(window.ScrollTrigger);
    animations = gsap.context(() => {
      sections.forEach((section, index) => {
        if (index === 0) return;
        const elements = $$('.reveal', section);
        gsap.fromTo(elements, { y: 22 }, { y: 0, duration: 0.8, stagger: 0.08, ease: 'power3.out', scrollTrigger: { trigger: section, start: 'top 72%', once: true } });
      });
      gsap.fromTo('.app-window', { rotateX: 9, y: 70, scale: 0.95, transformPerspective: 1500 }, { rotateX: 0, y: 0, scale: 1, ease: 'none', scrollTrigger: { trigger: '.app-window', start: 'top 95%', end: 'top 32%', scrub: 0.8 } });
    });
  }
  scene?.setReduced(state.reduced);
  measureSections();
}

$('.motion-toggle').addEventListener('click', () => { state.reduced = !state.reduced; animatePage(); });
systemMotion.addEventListener('change', event => { state.reduced = event.matches; animatePage(); });
function setMenu(open) {
  $('.menu-toggle').setAttribute('aria-expanded', String(open));
  $('#chapter-menu').hidden = !open;
}
$('.menu-toggle').addEventListener('click', () => setMenu($('#chapter-menu').hidden));
$$('#chapter-menu a').forEach(link => link.addEventListener('click', () => setMenu(false)));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('#chapter-menu').hidden) { setMenu(false); $('.menu-toggle').focus(); }
});
document.addEventListener('click', event => { if (!$('#chapter-menu').hidden && !event.target.closest('#chapter-menu,.menu-toggle')) setMenu(false); });

function renderValuation() {
  const item = valuation(state.product, state.strategy);
  $('#product-name').textContent = item.name;
  $('#product-detail').textContent = item.detail;
  $('#price-range').textContent = `${money(item.low)} – ${money(item.high)}`;
  $('#suggested-price').textContent = money(item.price);
  $('#confidence-value').textContent = item.confidence;
  $('#confidence-bar').style.width = `${item.confidenceWidth}%`;
  $('#strategy-explanation').textContent = item.explanation;
  $('#item-label').textContent = item.label;
  $('#item-index').textContent = `0${Object.keys(products).indexOf(state.product) + 1} / 03`;
  $('.product-art').dataset.product = state.product;
  $('#valuation-panel').setAttribute('aria-labelledby', `product-${state.product}`);
  $$('.product-picker button').forEach(button => {
    const active = button.dataset.product === state.product;
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
  });
}
$$('.product-picker button').forEach(button => button.addEventListener('click', () => { state.product = button.dataset.product; renderValuation(); }));
$('.product-picker').addEventListener('keydown', event => {
  const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
  if (!keys.includes(event.key)) return;
  event.preventDefault();
  const tabs = $$('.product-picker button');
  const current = tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true');
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  tabs[next].click();
  tabs[next].focus();
});
$$('input[name=strategy]').forEach(input => input.addEventListener('change', () => { state.strategy = input.value; renderValuation(); }));
// The cutscene's handoff card shows the same simulated headphones data the demo uses.
const handoff = valuation('headphones', 'balanced');
$('#handoff-name').textContent = handoff.name;
$('#handoff-range').textContent = `${money(handoff.low)} – ${money(handoff.high)}`;
$('#prologue-enter').addEventListener('click', () => { state.product = 'headphones'; renderValuation(); });

function openDialog(content, trigger) {
  dialogTrigger = trigger;
  $('#dialog-content').innerHTML = content;
  dialog.showModal();
}
$('.dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => dialogTrigger?.focus());
dialog.addEventListener('click', event => {
  const rect = dialog.getBoundingClientRect();
  if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close();
});
$('#listing-button').addEventListener('click', event => {
  const item = valuation(state.product, state.strategy);
  openDialog(`<span class="dialog-badge">ประกาศตัวอย่าง · ข้อมูลจำลอง</span><h2 id="dialog-title">${item.name}<br>พร้อมเริ่มบทต่อไป</h2><p>${item.detail}</p><p class="dialog-price">฿${money(item.price)}</p><p>แนวทางราคา: ${item.strategy} · ช่วงตัวอย่าง ฿${money(item.low)}–${money(item.high)}</p><h3>ของยังดี แค่อยากส่งต่อ</h3><p>ชิ้นนี้ยังมีเรื่องราวให้ไปต่อ เหมาะกับคนที่กำลังมองหาของมือสองสภาพดี รายละเอียดสภาพและอุปกรณ์ควรตรวจสอบก่อนประกาศขายจริง</p><p class="legal-note">ข้อความนี้กำหนดไว้เพื่อสาธิตแนวคิดการช่วยร่างประกาศ ไม่ใช่ข้อความที่สร้างโดย AI สด ไม่มีการประกาศขายหรือบันทึกข้อมูล</p>`, event.currentTarget);
});
$('#summary-button').addEventListener('click', event => {
  openDialog(`<span class="dialog-badge">PROJECT CONCEPT / REVALUE</span><h2 id="dialog-title">เปลี่ยนของในห้อง<br>ให้เป็นเงินในกระเป๋า</h2><p>แนวคิดตลาดมือสองสำหรับวัยรุ่นและนักศึกษาอายุ 18–24 ปี เริ่มแก้ความลังเลเรื่องราคาก่อนพาไปสู่การส่งต่อ</p><h3>ราคาเริ่มจากข้อมูล</h3><p>วางแนวคิดให้ AI อ้างอิงรายการที่ขายสำเร็จ แสดงช่วงราคาและความมั่นใจระดับสูง กลาง หรือต่ำ หากข้อมูลยังน้อย ต้องแจ้งข้อจำกัดและเริ่มจากหมวดที่มีข้อมูลเพียงพอ</p><h3>คุณเลือกแนวทางขายเอง</h3><p>ขายเร็ว สมดุล หรือราคาสูง พร้อมตัวช่วยร่างประกาศภาษาไทย ส่วนผู้ซื้อค้นหาด้วยข้อความหรือเสียงตามแนวคิดที่ออกแบบไว้</p><h3>ส่งต่ออย่างมีหลักฐาน</h3><p>วางแนวทางแชท เงินกักผ่านพาร์ตเนอร์ และหลักฐานในระบบเดียว ผู้ซื้อมีช่วงตรวจรับหรือเคลม 72 ชั่วโมงตามแผนโครงการ ทั้งสองฝ่ายส่งหลักฐานและอุทธรณ์ได้</p><h3>เริ่มเล็ก แล้วเรียนรู้</h3><p>Free ลงขาย 5 ชิ้นต่อเดือน · Plus 59 บาทต่อเดือน ลงขายไม่จำกัด · ค่าคอมมิชชันยังไม่กำหนด เริ่มหนึ่งมหาวิทยาลัย จัดกิจกรรมเคลียร์หอ แล้วค่อยขยาย</p><p class="legal-note">เว็บไซต์นี้เป็นงานนำเสนอแนวคิด ยังไม่มี AI ประเมินราคาจริง ระบบตลาด การชำระเงิน หรือพาร์ตเนอร์ที่เปิดให้บริการ ราคาและผลทั้งหมดในเดโมเป็นข้อมูลจำลอง</p>`, event.currentTarget);
});
$('#credits-button').addEventListener('click', event => {
  openDialog(`<h2 id="dialog-title">เบื้องหลังบทใหม่</h2><p>เว็บไซต์นำเสนอแนวคิด ReValue จากเอกสารโครงการ ใช้ภาพเล่าเรื่อง 3D และการเลื่อนหน้าเพื่อสำรวจมูลค่าของสิ่งของ</p><h3>Visual inspiration</h3><div class="credit-links"><a href="https://portfolio-eight-eosin-jqiy9hzuvs.vercel.app/" target="_blank" rel="noopener noreferrer">Player → Maker / 3D portfolio ↗</a><a href="https://www.krungsinsurance.bond/MAIMEE-Future/" target="_blank" rel="noopener noreferrer">MAIMEE Future / cinematic narrative ↗</a><a href="https://21st.dev/community/components" target="_blank" rel="noopener noreferrer">21st.dev / container scroll perspective ↗</a><a href="https://ui.aceternity.com/components/sticky-scroll-reveal" target="_blank" rel="noopener noreferrer">Aceternity / sticky scroll reveal ↗</a><a href="https://ui.aceternity.com/components/card-spotlight" target="_blank" rel="noopener noreferrer">Aceternity / card spotlight ↗</a></div><p>ใช้แนวทางการออกแบบเป็นแรงบันดาลใจ แล้วเขียน HTML, CSS และ JavaScript สำหรับงานนี้ ไม่คัดลอก component หรือ media ของต้นฉบับ</p><h3>Made with</h3><p>โมเดลสร้างใน Blender ผ่าน Blender MCP · Three.js r180 · GSAP 3.13 + ScrollTrigger · Kanit & Sarabun / Google Fonts · ฟอนต์และไลบรารีอยู่ในเว็บไซต์ ไม่ต้องเรียก CDN</p><p class="legal-note">ทุกการประเมินเป็นข้อมูลจำลอง การเคลื่อนไหวลดได้จากปุ่มด้านบน และเว็บไซต์เคารพการตั้งค่าลด motion ของอุปกรณ์</p>`, event.currentTarget);
});

$$('.spotlight-card').forEach(card => card.addEventListener('pointermove', event => {
  if (state.reduced || event.pointerType === 'touch') return;
  const rect = card.getBoundingClientRect();
  card.style.setProperty('--spot-x', `${event.clientX - rect.left}px`);
  card.style.setProperty('--spot-y', `${event.clientY - rect.top}px`);
}));
addEventListener('pointermove', event => {
  if (event.pointerType === 'touch') return;
  state.pointer.x = event.clientX / innerWidth * 2 - 1;
  state.pointer.y = event.clientY / innerHeight * 2 - 1;
  if (!state.reduced) { document.body.style.setProperty('--mx', `${event.clientX}px`); document.body.style.setProperty('--my', `${event.clientY}px`); }
}, { passive: true });
addEventListener('scroll', () => { needsScroll = true; }, { passive: true });
addEventListener('resize', measureSections, { passive: true });
// Section tops move when fonts, the motion toggle or the cutscene height change; re-measure on any content resize.
new ResizeObserver(measureSections).observe($('main'));
const initialHash = location.hash;
document.fonts.ready.then(() => {
  measureSections();
  if (initialHash && initialHash === location.hash) {
    const target = document.getElementById(initialHash.slice(1));
    if (target) {
      const behavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = 'auto';
      target.scrollIntoView();
      document.documentElement.style.scrollBehavior = behavior;
      needsScroll = true;
    }
  }
});
renderValuation();
animatePage();
measureSections();
updateScroll();
function tick() { if (needsScroll) updateScroll(); requestAnimationFrame(tick); }
requestAnimationFrame(tick);
import('./scene.mjs').then(async module => {
  scene = await module.createScene($('#visual-stage'), state);
  scene.onScroll();
}).catch(error => {
  document.body.classList.add('no-webgl');
  $('#visual-stage').dataset.status = 'fallback';
  console.warn('3D scene unavailable; using the rendered Blender poster.', error.message);
});
