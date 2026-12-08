// Turns the site's Thai text into English using a Thai → English dictionary (en.ts).
// Texts with values filled in at runtime ("ใส่ได้สูงสุด {} รูป") match as patterns; the filled-in values
// are translated too when they are known texts (a category name, or "a · b" lists of them).
const THAI = /[฀-๿]/;

// Thai dates from toLocaleDateString("th-TH"): "23 ต.ค. 2569" → "23 Oct 2026" (Buddhist year − 543).
const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DATE = new RegExp(`(\\d{1,2}) (${MONTHS.map(escape).join("|")}) (\\d{4})`, "g");
const dates = (s: string) => s.replace(DATE, (_, d, m, y) => `${d} ${EN_MONTHS[MONTHS.indexOf(m)]} ${Number(y) - 543}`);

export function makeTranslator(dict: Record<string, string>) {
  const patterns = Object.keys(dict)
    .filter((k) => k.includes("{}"))
    // Longer fixed text first, so "{} {} แล้ว" never wins over a more specific pattern.
    .sort((a, b) => b.replace(/\{\}/g, "").length - a.replace(/\{\}/g, "").length)
    .map((k) => ({ re: new RegExp("^" + k.split("{}").map(escape).join("(.*?)") + "$"), en: dict[k] }));
  const cache = new Map<string, string | null>();

  // One text with spaces already tidied: an exact match, else the first pattern that fits.
  const find = (core: string, fillIns: boolean): string | null => {
    if (dict[core] !== undefined) return dict[core];
    for (const p of patterns) {
      const m = p.re.exec(core);
      if (!m) continue;
      let i = 1;
      return p.en.replace(/\{\}/g, () => (fillIns ? value(m[i++]) : m[i++]));
    }
    return null;
  };
  // A filled-in value keeps its own spaces: "บาท{}" with " ราคาเหมาะสม" → "baht Fair price".
  const value = (v: string) =>
    v.replace(/\S(.*\S)?/, (core) =>
      core
        .split(" · ")
        .map((part) => find(part, false) ?? part)
        .join(" · "),
    );

  // Returns the English text, keeping the original's leading and trailing spaces, or null when there's nothing to change.
  return function translate(text: string): string | null {
    if (!THAI.test(text)) return null;
    const core = dates(text.replace(/\s+/g, " ").trim());
    let en = cache.get(core);
    if (en === undefined) {
      en = find(core, true) ?? (THAI.test(core) ? null : core);
      if (cache.size > 5000) cache.clear(); // the server's translator lives as long as the process
      cache.set(core, en);
    }
    if (en === null) return null;
    const out = text.match(/^\s*/)![0] + en + text.match(/\s*$/)![0];
    // Same text back (a Thai item name in "{} · ReValue"): rewriting it is still a DOM change, which loops English mode forever.
    return out === text ? null : out;
  };
}

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
