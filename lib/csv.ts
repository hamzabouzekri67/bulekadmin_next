/**
 * قراءة CSV (RFC 4180): علامات اقتباس، فواصل داخل النص، أسطر CRLF، BOM.
 * الفاصل يُكتشف تلقائياً: «,» أو «;» (Excel بالفرنسية يحفظ بـ «;»).
 */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** كتابة CSV (للقالب) — BOM حتى يفتحه Excel بالعربية صحيحاً */
export function toCsv(rows: (string | number)[][]): string {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",;\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
}

/** أسماء الأعمدة المقبولة (عربي / فرنسي / إنجليزي) → الحقل */
const HEADERS: Record<string, "category" | "title" | "price" | "description" | "maxCount" | "offer"> = {
  category: "category", categorie: "category", catégorie: "category", "التصنيف": "category", "القسم": "category",
  title: "title", name: "title", nom: "title", produit: "title", "المنتج": "title", "الاسم": "title", "اسم المنتج": "title",
  price: "price", prix: "price", "السعر": "price",
  description: "description", desc: "description", "الوصف": "description",
  maxcount: "maxCount", "max": "maxCount", "quantité max": "maxCount", "quantite max": "maxCount", "الحد الأقصى": "maxCount",
  offer: "offer", offre: "offer", "عرض": "offer", "العروض": "offer",
};

export type MenuRow = Partial<Record<"category" | "title" | "price" | "description" | "maxCount" | "offer", string>>;

/** صفوف CSV → كائنات حسب سطر العناوين. يرجع الأعمدة غير المعروفة أيضاً */
export function rowsToMenu(rows: string[][]): { items: MenuRow[]; unknown: string[]; missing: string[] } {
  const [header = [], ...body] = rows;
  const map = header.map((h) => HEADERS[h.trim().toLowerCase()] ?? null);
  const unknown = header.filter((_, i) => !map[i]).map((h) => h.trim()).filter(Boolean);
  const missing = (["category", "title", "price"] as const).filter((f) => !map.includes(f));
  const items = body.map((cells) => {
    const o: MenuRow = {};
    map.forEach((f, i) => {
      if (f) o[f] = (cells[i] ?? "").trim();
    });
    return o;
  });
  return { items, unknown, missing };
}
