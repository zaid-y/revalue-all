export const products = {
  sneakers: { name: 'รองเท้าคู่โปรด', detail: 'รองเท้าผ้าใบ · สภาพดี · ใช้งาน 1 ปี', low: 990, high: 1490, confidence: 'สูง', confidenceWidth: 85, label: 'SNEAKERS / 01' },
  headphones: { name: 'หูฟังที่พักไว้', detail: 'หูฟังไร้สาย · สภาพดี · อุปกรณ์ครบ', low: 650, high: 990, confidence: 'กลาง', confidenceWidth: 60, label: 'HEADPHONES / 02' },
  books: { name: 'หนังสือที่อ่านจบแล้ว', detail: 'หนังสือ 3 เล่ม · สภาพดี · ไม่มีขีดเขียน', low: 240, high: 390, confidence: 'สูง', confidenceWidth: 85, label: 'BOOKS / 03' },
};
export const strategies = {
  fast: { name: 'ขายเร็ว', factor: 0, text: 'เริ่มที่ขอบล่างของช่วงราคา เพื่อให้ตัดสินใจง่ายขึ้น' },
  balanced: { name: 'สมดุล', factor: 0.5, text: 'ราคาอยู่กลางช่วง เป็นจุดเริ่มต้นให้คุณตัดสินใจ' },
  value: { name: 'ราคาสูง', factor: 1, text: 'ตั้งใกล้ขอบบนของช่วง เหมาะเมื่อคุณรอผู้ซื้อได้' },
};
export function valuation(productId, strategyId) {
  const product = products[productId];
  const strategy = strategies[strategyId];
  if (!product || !strategy) throw new RangeError('Unknown product or pricing strategy');
  return { ...product, price: Math.round((product.low + (product.high - product.low) * strategy.factor) / 10) * 10, strategy: strategy.name, explanation: strategy.text };
}
export const money = value => new Intl.NumberFormat('th-TH').format(value);
