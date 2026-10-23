export const metadata = { title: "ข้อตกลงการใช้งาน · ReValue" };

export default function TermsPage() {
  return (
    <main className="mx-auto flex max-w-[760px] flex-col gap-4 px-4 pt-8 pb-16 text-[#d5dce6]">
      <h1 className="font-display text-3xl font-bold text-white">ข้อตกลงการใช้งาน</h1>
      <p className="rounded-2xl bg-[rgba(228,176,40,0.14)] px-3.5 py-2.5 text-sm text-[#f6e7b8]">
        ฉบับร่างสำหรับระยะทดสอบ ต้องให้ผู้เชี่ยวชาญด้านกฎหมายตรวจก่อนเปิดใช้งานจริง
      </p>
      <section className="glass flex flex-col gap-3 rounded-3xl p-5">
        <h2 className="font-display text-xl text-white">การซื้อขาย</h2>
        <ul className="list-disc pl-5">
          <li>ต้องชำระเงินผ่านระบบของ ReValue เท่านั้น ห้ามโอนเงินหรือตกลงซื้อขายนอกระบบ</li>
          <li>ผู้ขายต้องส่งของภายในเวลาที่กำหนด และใส่เลขพัสดุ</li>
          <li>ผู้ซื้อมีเวลา 72 ชั่วโมงหลังผู้ขายส่งของ เพื่อตรวจสินค้าหรือเปิดเคส ถ้าไม่มีเคลม เงินจะถูกปล่อยให้ผู้ขายอัตโนมัติ</li>
        </ul>
        <h2 className="font-display text-xl text-white">การคืนเงิน</h2>
        <ul className="list-disc pl-5">
          <li>คุ้มครองกรณีไม่ได้รับของ และของไม่ตรงคำอธิบายอย่างชัดเจน</li>
          <li>ฝ่ายที่ผิดเป็นคนจ่ายค่าส่งคืน</li>
          <li>ทั้งสองฝ่ายส่งหลักฐานได้ และอุทธรณ์ผลการตัดสินได้</li>
        </ul>
        <h2 className="font-display text-xl text-white">สิ่งที่ห้ามขาย</h2>
        <p>สินค้าผิดกฎหมาย ของปลอม ยา อาวุธ และสินค้าที่ละเมิดลิขสิทธิ์ บัญชีที่ฝ่าฝืนอาจถูกระงับ โดยเราจะแจ้งเหตุผลและให้โอกาสชี้แจง</p>
        <h2 className="font-display text-xl text-white">ราคาที่ AI ประเมิน</h2>
        <p>เป็นการประมาณการเพื่อช่วยตัดสินใจ ไม่ใช่การรับประกันราคา</p>
      </section>
    </main>
  );
}
