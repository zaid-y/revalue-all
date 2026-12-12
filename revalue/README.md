# ReValue

**ลองใช้งานจริง / Try it live: https://revalue-green.vercel.app**

แพลตฟอร์มซื้อขายของมือสองสำหรับนักศึกษา ผู้ขายถ่ายรูปเดียว AI ประเมินราคา เขียนประกาศ และโพสต์ให้อัตโนมัติ ผู้ซื้อพิมพ์หรือพูดสิ่งที่อยากได้ และเห็นป้ายราคาเทียบตลาดบนทุกประกาศ เงินผ่านระบบกักเงิน

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000.

### AI features

Copy `.env.example` to `.env.local` and set `ANTHROPIC_API_KEY`. Without a key, photo analysis returns sample items and search uses simple rule-based parsing, so the whole flow can still be demoed.

- `POST /api/analyze` — photo → detected items with Thai titles and price ranges (Claude, vision + structured output)
- `POST /api/search` — Thai text or speech transcript → search filters (keywords, category, budget, minimum weight)

Voice search uses the browser's Web Speech API (`th-TH`), which works in Chrome and Edge.

## What is MVP-only

- Listings you post and orders are saved in the browser (`localStorage`), not a database.
- Escrow, payment, the packing video, and tracking numbers are simulated. A real launch must use a licensed escrow or payment partner; ReValue should never hold buyers' money itself.
- Price ranges are AI estimates, not real sold-price data yet.
- Placeholders still to fill: fee `[__]%`, `[ชื่อมหาวิทยาลัย]`, seller names, `[อีเมลทีม]`.

## Pages

| Route | What it does |
| --- | --- |
| `/` | Browse and search (text or voice), category filters, price badges |
| `/sell` | Upload a photo → AI items and prices → pick a strategy → post |
| `/product/[id]` | Details, real-price badge, full cost before buying, buy via escrow |
| `/orders` | Escrow timeline, 72-hour auto-release countdown, confirm or open a dispute |
