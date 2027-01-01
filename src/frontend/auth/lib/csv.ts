import { id as hashText } from "ethers";

/** Any apostrophes already in front count too, so text such as `'=x` is not one short afterwards. */
const FORMULA_START = /^'*[=+\-@\t\r]/;

/**
 * Quote one cell. Text a spreadsheet would run as a formula gets a leading apostrophe, which
 * `parseCsv` takes off again; plain numbers such as -12.50 stay as they are.
 */
function escapeCsv(value: unknown): string {
  let s = String(value == null ? "" : value);
  if (FORMULA_START.test(s) && Number.isNaN(Number(s))) s = `'${s}`;

  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** RFC 4180-style CSV parser (handles quoted fields and embedded newlines). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      /* handled with \n */
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }

  return rows
    .filter((r) => r.some((c) => c.trim() !== ""))
    .map((r) => r.map((c) => (c[0] === "'" && FORMULA_START.test(c.slice(1)) ? c.slice(1) : c)));
}

export function buildCsv(header: string[], rows: unknown[][]): string {
  return [header.join(","), ...rows.map((r) => r.map(escapeCsv).join(","))].join("\r\n");
}

export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([`\uFEFF${content}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function colIndex(headers: Record<string, number>, ...names: string[]): number | undefined {
  for (const name of names) {
    const idx = headers[name.toLowerCase()];
    if (idx !== undefined) return idx;
  }
  return undefined;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const OBJECT_ID = /^[a-f0-9]{24}$/i;

/**
 * The ID a record copied from a CSV file gets in this account. The same row always gets the same
 * one, so importing a file twice adds nothing, and a file from another account never claims an ID
 * that account still uses (the server would refuse it and the row would be lost).
 */
export function importedId(address: string, id: string): string {
  return hashText(`${address}:${id}`.toLowerCase()).slice(2, 26);
}

/** Point a link at the record it meant: the original if it is here, else its imported copy. */
export function relinkId(address: string, id: string, known: ReadonlySet<string>) {
  if (!OBJECT_ID.test(id)) return undefined;

  return known.has(id.toLowerCase()) ? id.toLowerCase() : importedId(address, id);
}

/** Read an amount such as 12.50 or 1,234.50. Anything else is null, never a partly read number. */
export function parseAmount(raw: string): number | null {
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(raw)) return null;

  return Math.round(Number(raw.replace(/,/g, "")) * 100) / 100;
}

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  if (y === undefined || m === undefined || d === undefined) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export type ImportRowError = { row: number; message: string };
export type ImportRowNotice = { row: number; message: string };
