import Breadcrumb from "@/components/Breadcrumb";
import { HOLD_HOURS } from "@/lib/config";

export const metadata = { title: "ข้อตกลงการใช้งาน" };

export default function TermsPage() {
  return (
    <main className="page-width grid-12 pt-8 pb-16">
      <div className="col-span-full flex flex-col gap-6 lg:col-span-8">
        <div className="flex flex-col gap-2">
          <Breadcrumb items={[{ label: "ข้อตกลงการใช้งาน" }]} />
          <h1 className="type-h1">ข้อตกลงการใช้งาน</h1>
        </div>
        <p className="rounded-lg bg-surface p-4 text-sm">ฉบับร่างสำหรับระยะทดสอบ ต้องให้ผู้เชี่ยวชาญด้านกฎหมายตรวจก่อนเปิดใช้งานจริง</p>
        <div className="flex flex-col gap-6 text-base leading-[1.7]">
          <section className="flex flex-col gap-2 border-t border-line pt-6">
            <h2 className="type-h2">การซื้อขาย</h2>
            <ul className="list-disc space-y-1 pl-6">
              <li>ต้องชำระเงินผ่านระบบของ ReValue เท่านั้น ห้ามโอนเงินหรือตกลงซื้อขายนอกระบบ</li>
              <li>ผู้ขายต้องส่งของภายในเวลาที่กำหนด และใส่เลขพัสดุ</li>
              <li>
                ผู้ซื้อมีเวลา {HOLD_HOURS} ชั่วโมงหลังผู้ขายส่งของ เพื่อตรวจสินค้าหรือเปิดเคส ถ้าไม่มีเคลม เงินจะถูกปล่อยให้ผู้ขายอัตโนมัติ
              </li>
            </ul>
          </section>
          <section className="flex flex-col gap-2 border-t border-line pt-6">
            <h2 className="type-h2">การคืนเงิน</h2>
            <ul className="list-disc space-y-1 pl-6">
              <li>คุ้มครองกรณีไม่ได้รับของ และของไม่ตรงคำอธิบายอย่างชัดเจน</li>
              <li>ฝ่ายที่ผิดเป็นคนจ่ายค่าส่งคืน</li>
              <li>ทั้งสองฝ่ายส่งหลักฐานได้ และอุทธรณ์ผลการตัดสินได้</li>
            </ul>
          </section>
          <section className="flex flex-col gap-2 border-t border-line pt-6">
            <h2 className="type-h2">สิ่งที่ห้ามขาย</h2>
            <p>สินค้าผิดกฎหมาย ของปลอม ยา อาวุธ และสินค้าที่ละเมิดลิขสิทธิ์ บัญชีที่ฝ่าฝืนอาจถูกระงับ โดยเราจะแจ้งเหตุผลและให้โอกาสชี้แจง</p>
          </section>
          <section className="flex flex-col gap-2 border-t border-line pt-6">
            <h2 className="type-h2">ราคาที่ AI ประเมิน</h2>
            <p>เป็นการประมาณการเพื่อช่วยตัดสินใจ ไม่ใช่การรับประกันราคา</p>
          </section>
        </div>
      </div>
    </main>
  );
}
