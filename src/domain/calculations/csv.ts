/** CSV export helpers (RFC 4180 quoting, spreadsheet formula-injection guard). Pure. */

/**
 * Plain decimal amount, no grouping: 100050 → "1000.50" (or "1000,50" with a comma separator, so
 * a Turkish spreadsheet reads it as a number). Integer string math, no floats.
 */
export function minorToDecimalString(amountMinor: number, exponent: number, decimalSeparator = '.'): string {
  const negative = amountMinor < 0;
  const digits = String(Math.abs(amountMinor)).padStart(exponent + 1, '0');
  const body =
    exponent === 0 ? digits : `${digits.slice(0, -exponent)}${decimalSeparator}${digits.slice(-exponent)}`;
  return negative ? `-${body}` : body;
}

/**
 * Quotes a cell; text starting with = + - @ (also after leading whitespace, and their full-width
 * forms) or with tab / CR is prefixed with ' so spreadsheets never evaluate it.
 */
const FORMULA_START = /^(?:\s*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]|[\t\r])/;

export function csvCell(value: string): string {
  const guarded = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n;]/.test(guarded) || guarded !== value ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

/** `delimiter` is ',' or ';' (Turkish Excel expects ';' because ',' is its decimal mark). */
export function csvRow(cells: readonly string[], delimiter = ','): string {
  return cells.map(csvCell).join(delimiter);
}
