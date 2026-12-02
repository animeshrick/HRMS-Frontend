// Builds a CSV file (opens in Excel and Google Sheets) and hands it to the browser as a download.

type CsvCell = string | number | null | undefined;

// A cell that starts with one of these is read as a formula by a spreadsheet. A leading apostrophe keeps it plain text.
const FORMULA_STARTS = ["=", "+", "-", "@", "\t", "\r"];

/** One cell as CSV text: quoted when it holds a comma, a quote or a line break, and made safe from formulas. */
export function toCsvCell(cell: CsvCell): string {
  if (cell === null || cell === undefined) {
    return "";
  }
  if (typeof cell === "number") {
    return String(cell);
  }
  const text = FORMULA_STARTS.some((start) => cell.startsWith(start)) ? `'${cell}` : cell;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Every row on its own line. The first character is a byte order mark, so Excel reads names in other scripts correctly. */
export function buildCsv(rows: CsvCell[][]): string {
  return `﻿${rows.map((row) => row.map(toCsvCell).join(",")).join("\r\n")}\r\n`;
}

/** Saves text as a file through the browser's own download. */
export function downloadCsvFile(fileName: string, csvText: string): void {
  const fileUrl = URL.createObjectURL(new Blob([csvText], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = fileUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(fileUrl);
}
