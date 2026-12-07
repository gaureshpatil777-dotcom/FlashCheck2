import fs from 'node:fs';
import path from 'node:path';
import { STORAGE_PATHS } from '../config/env.js';

function sanitizeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvContent(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): string {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(',');
  const dataLines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}

export function saveCsvToLocalExports(
  filenamePrefix: string,
  csvContent: string,
): {
  filename: string;
  filePath: string | null;
} {
  const safePrefix = filenamePrefix.replace(/[^a-zA-Z0-9_-]/g, '_');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${safePrefix}_${stamp}.csv`;
  const filePath = path.join(STORAGE_PATHS.exports, filename);

  try {
    fs.writeFileSync(filePath, csvContent, 'utf8');
    return { filename, filePath };
  } catch {
    // Ephemeral filesystems or read-only mounts still return streamed CSV directly to client
    return { filename, filePath: null };
  }
}
