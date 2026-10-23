export const metadata = { title: "นโยบายความเป็นส่วนตัว · ReValue" };

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex max-w-[760px] flex-col gap-4 px-4 pt-8 pb-16 text-[#d5dce6]">
      <h1 className="font-display text-3xl font-bold text-white">นโยบายความเป็นส่วนตัว</h1>
      <p className="rounded-2xl bg-[rgba(228,176,40,0.14)] px-3.5 py-2.5 text-sm text-[#f6e7b8]">
        ฉบับร่างสำหรับระยะทดสอบ ต้องให้ผู้เชี่ยวชาญด้านกฎหมาย (PDPA) ตรวจก่อนเปิดใช้งานจริง
      </p>
      <section className="glass flex flex-col gap-3 rounded-3xl p-5">
        <h2 className="font-display text-xl text-white">ข้อมูลที่เราเก็บ</h2>
        <ul className="list-disc pl-5">
          <li>บัญชี: อีเมล และชื่อที่แสดง</li>
          <li>ประกาศ: รูปสินค้า รายละเอียด และราคา</li>
          <li>คำสั่งซื้อ: สถานะ ยอดเงิน เลขพัสดุ และหลักฐานเมื่อมีข้อพิพาท</li>
          <li>การชำระเงิน: ทำผ่าน Opn Payments เราไม่เก็บเลขบัตรหรือข้อมูลธนาคารของผู้ซื้อ</li>
        </ul>
        <h2 className="font-display text-xl text-white">เราใช้ข้อมูลเพื่อ</h2>
        <ul className="list-disc pl-5">
          <li>ให้บริการซื้อขาย และกักเงินจนผู้ซื้อได้รับของ</li>
          <li>ประเมินราคาด้วย AI จากรูปที่คุณอัปโหลด (ส่งรูปให้ผู้ให้บริการ AI เพื่อวิเคราะห์)</li>
          <li>ป้องกันการโกง และตัดสินข้อพิพาท</li>
        </ul>
        <h2 className="font-display text-xl text-white">สิทธิของคุณ</h2>
        <p>
          คุณขอดู แก้ไข ลบ หรือขอสำเนาข้อมูลของคุณได้ เราจะตอบภายใน 30 วัน ติดต่อเจ้าหน้าที่คุ้มครองข้อมูลส่วนบุคคลได้ที่ [อีเมลทีม]
        </p>
      </section>
    </main>
  );
}
