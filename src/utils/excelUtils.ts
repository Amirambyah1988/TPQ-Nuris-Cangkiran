import * as XLSX from 'xlsx';

export function exportToExcel<T extends Record<string, unknown>>(
  rows: T[],
  sheetName: string,
  filename: string
): void {
  const safeSheetName = sheetName.slice(0, 31);
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, safeSheetName);
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function downloadSantriImportTemplate(): void {
  const sampleRows = [
    {
      Nama: 'Ahmad Fauzan',
      NIK: '3374012005160001',
      Tempat_Lahir: 'Semarang',
      Tanggal_Lahir: '2016-05-20',
      Alamat: 'Jl. Melati No. 4, Cangkiran',
      Terdaftar_Tanggal: '2026-01-10',
      Password_Login: 'santri123',
    },
  ];
  exportToExcel(sampleRows, 'Template Santri', 'template_import_santri.xlsx');
}

export interface ParsedSantriRow {
  nama: string;
  nik: string;
  tempatLahir: string;
  tanggalLahir: string;
  alamat: string;
  terdaftarTanggal: string;
  password: string;
}

function normalizeExcelDate(val: unknown): string {
  if (typeof val === 'number') {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed) {
      const m = String(parsed.m).padStart(2, '0');
      const d = String(parsed.d).padStart(2, '0');
      return `${parsed.y}-${m}-${d}`;
    }
  }
  const str = String(val ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  return str;
}

export async function parseSantriExcelFile(file: File): Promise<ParsedSantriRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) return [];
  const worksheet = workbook.Sheets[firstSheet];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: '' });

  const results: ParsedSantriRow[] = [];
  for (const row of rawRows) {
    const getVal = (...keys: string[]) => {
      for (const k of keys) {
        const foundKey = Object.keys(row).find(
          (rk) => rk.trim().toLowerCase().replace(/[\s_]+/g, '') === k.toLowerCase().replace(/[\s_]+/g, '')
        );
        if (foundKey && String(row[foundKey]).trim() !== '') {
          return row[foundKey];
        }
      }
      return '';
    };

    const nama = String(getVal('Nama', 'NamaSantri', 'Nama_Santri')).trim();
    const nik = String(getVal('NIK', 'NoNIK')).trim();
    if (!nama || !nik) continue;

    results.push({
      nama,
      nik,
      tempatLahir: String(getVal('Tempat_Lahir', 'TempatLahir')).trim() || '-',
      tanggalLahir: normalizeExcelDate(getVal('Tanggal_Lahir', 'TanggalLahir')) || '2016-01-01',
      alamat: String(getVal('Alamat')).trim() || '-',
      terdaftarTanggal: normalizeExcelDate(getVal('Terdaftar_Tanggal', 'TerdaftarTanggal', 'TanggalDaftar')) || new Date().toISOString().slice(0, 10),
      password: String(getVal('Password_Login', 'Password', 'KataSandi')).trim(),
    });
  }
  return results;
}
