import Breadcrumb from "@/components/Breadcrumb";

export const metadata = { title: "นโยบายความเป็นส่วนตัว" };

export default function PrivacyPage() {
  return (
    <main className="page-width pt-8 pb-16">
      <div className="flex max-w-[760px] flex-col gap-6">
        <div className="flex flex-col gap-2">
          <Breadcrumb items={[{ label: "นโยบายความเป็นส่วนตัว" }]} />
          <h1 className="text-3xl leading-tight font-semibold tracking-[-0.02em] md:text-4xl lg:text-5xl">นโยบายความเป็นส่วนตัว</h1>
        </div>
        <p className="rounded-lg bg-surface px-4 py-3 text-sm">ฉบับร่างสำหรับระยะทดสอบ ต้องให้ผู้เชี่ยวชาญด้านกฎหมาย (PDPA) ตรวจก่อนเปิดใช้งานจริง</p>
        <div className="flex flex-col gap-6 text-base leading-[1.7]">
          <section className="flex flex-col gap-2 border-t border-line pt-6">
            <h2 className="text-xl font-semibold">ข้อมูลที่เราเก็บ</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>บัญชี: อีเมล และชื่อที่แสดง</li>
              <li>ประกาศ: รูปสินค้า รายละเอียด และราคา</li>
              <li>คำสั่งซื้อ: สถานะ ยอดเงิน เลขพัสดุ และหลักฐานเมื่อมีข้อพิพาท</li>
              <li>การชำระเงิน: ทำผ่าน Opn Payments เราไม่เก็บเลขบัตรหรือข้อมูลธนาคารของผู้ซื้อ</li>
            </ul>
          </section>
          <section className="flex flex-col gap-2 border-t border-line pt-6">
            <h2 className="text-xl font-semibold">เราใช้ข้อมูลเพื่อ</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>ให้บริการซื้อขาย และกักเงินจนผู้ซื้อได้รับของ</li>
              <li>ประเมินราคาด้วย AI จากรูปที่คุณอัปโหลด (ส่งรูปให้ผู้ให้บริการ AI เพื่อวิเคราะห์)</li>
              <li>ป้องกันการโกง และตัดสินข้อพิพาท</li>
            </ul>
          </section>
          <section className="flex flex-col gap-2 border-t border-line pt-6">
            <h2 className="text-xl font-semibold">สิทธิของคุณ</h2>
            <p>
              คุณขอดู แก้ไข ลบ หรือขอสำเนาข้อมูลของคุณได้ เราจะตอบภายใน 30 วัน ติดต่อเจ้าหน้าที่คุ้มครองข้อมูลส่วนบุคคลได้ที่ [อีเมลทีม]
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
