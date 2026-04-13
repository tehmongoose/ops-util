import { Injectable } from '@angular/core';
import Papa from 'papaparse';
import { MAX_CSV_FILE_SIZE_BYTES, MAX_CSV_ROW_COUNT, CSV_ROW_WARNING_THRESHOLD } from '../constants/csv-limits';

@Injectable({ providedIn: 'root' })
export class CsvService {

  /** Check file size before parsing. Returns an error string or null. */
  checkFileSize(file: File): string | null {
    return file.size > MAX_CSV_FILE_SIZE_BYTES
      ? 'File exceeds the 2 MB size limit. Please split into smaller files.'
      : null;
  }

  /**
   * Check row count after parsing. Returns:
   *   { error } if over the hard limit,
   *   { warning } if over the soft threshold,
   *   {} if fine.
   */
  checkRowCount(count: number): { error?: string; warning?: string } {
    if (count > MAX_CSV_ROW_COUNT) {
      return { error: `File contains ${count.toLocaleString()} rows, which exceeds the 5,000 row limit. Please split into smaller files.` };
    }
    if (count > CSV_ROW_WARNING_THRESHOLD) {
      return { warning: `This file contains ${count.toLocaleString()} rows. Processing may take several minutes. Continue?` };
    }
    return {};
  }

  /**
   * Parse an uploaded CSV file. Returns typed row objects (header row → keys).
   * Caller is responsible for validating the column names and values.
   */
  parseCsv<T extends object>(
    file: File
  ): Promise<{ data: T[]; errors: Papa.ParseError[] }> {
    return new Promise(resolve => {
      Papa.parse<T>(file, {
        header: true,
        skipEmptyLines: true,
        complete: results => resolve({ data: results.data, errors: results.errors })
      });
    });
  }

  /**
   * Download an array of objects as a CSV file.
   * Column order follows Object.keys() of the first row.
   * No third-party serialisation — built inline.
   */
  download(filename: string, rows: Record<string, unknown>[]): void {
    if (!rows.length) return;
    const csv = this.toCsvString(rows);
    this.triggerDownload(filename, csv);
  }

  /**
   * Download a header-only CSV template (no data rows).
   */
  downloadTemplate(filename: string, headers: string[]): void {
    const csv = headers.join(',') + '\n';
    this.triggerDownload(filename, csv);
  }

  // ── private helpers ──────────────────────────────────────────────────────

  private toCsvString(rows: Record<string, unknown>[]): string {
    const headers = Object.keys(rows[0]);
    const lines: string[] = [headers.join(',')];
    for (const row of rows) {
      lines.push(headers.map(h => this.escapeCell(row[h])).join(','));
    }
    return lines.join('\n');
  }

  private escapeCell(value: unknown): string {
    const s = value == null ? '' : String(value);
    // Wrap in quotes if it contains a comma, double-quote, or newline
    return /[,"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  private triggerDownload(filename: string, csv: string): void {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }
}
