/**
 * Rows as CSV text: each field in quotes (a quote inside one doubled), rows on their own lines.
 * Starts with a byte order mark, so Excel reads it as UTF-8.
 */
export function formatCsv(rows: (string | number)[][]): string {
  const lines: string[] = rows.map((row: (string | number)[]): string =>
    row.map((field: string | number): string => `"${`${field}`.replaceAll('"', '""')}"`).join(','),
  );
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
