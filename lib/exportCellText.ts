// lib/exportCellText.ts
//
// The text of one export cell on one line (#1487). ExportButton joins CSV fields with ";" and does not quote them, so a line break in a
// filter rule, a description or a dynamic group's membership rule would split the row. Each line break (CRLF, CR or LF) becomes one
// space, which a rule reads as whitespace; the Markdown export does the same in its own cell helper. Nothing else changes: quotes, ";"
// and leading or trailing spaces stay. No dependencies, so it can be tested on its own.

export function exportCellText(value: unknown): string {
    if (value === null || value === undefined) return '';
    return String(value).replace(/\r\n|\r|\n/g, ' ');
}
