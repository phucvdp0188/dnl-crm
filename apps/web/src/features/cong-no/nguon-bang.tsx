'use client';

/** Ô nguồn dữ liệu của hai màn nhập: dán từ Excel, hoặc chọn file .xlsx / .csv. */
import { useState } from 'react';
import { OVan, O } from '../../components/ui';
import { chuoiO, docBangChu, TOI_DA_BYTE } from './dan-bang';

async function docTep(f: File): Promise<string[][]> {
  if (!f.name.toLowerCase().endsWith('.xlsx')) return docBangChu(await f.text());
  // Thư viện đọc Excel lớn: chỉ tải khi thật sự chọn file .xlsx.
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await f.arrayBuffer());
  const hang: string[][] = [];
  wb.worksheets[0]?.eachRow((r) => {
    const o = Array.from({ length: r.cellCount }, (_, i) => chuoiO(r.getCell(i + 1).value));
    if (o.some((x) => x.trim())) hang.push(o);
  });
  return hang;
}

/** `doi` nhận bảng mới, hoặc `null` khi ô trống hay nguồn đổi (bản xem trước cũ phải bỏ). */
export function NguonBang({ doi }: { doi: (hang: string[][] | null) => void }) {
  const [van, setVan] = useState('');
  const [loi, setLoi] = useState<string | null>(null);
  async function chon(f: File | undefined) {
    setLoi(null);
    setVan('');
    doi(null);
    if (!f) return;
    if (f.size > TOI_DA_BYTE) {
      setLoi('File quá lớn (tối đa 2 MB). Hãy chia nhỏ file.');
      return;
    }
    try {
      doi(await docTep(f));
    } catch {
      setLoi('Không đọc được file. Chỉ nhận .xlsx hoặc .csv (UTF-8).');
    }
  }
  return (
    <>
      <O
        ten="File Excel hoặc CSV"
        type="file"
        accept=".xlsx,.csv,text/csv"
        goiY="Đọc sheet đầu tiên. Cột mã số thuế, mã khách nên định dạng chữ để giữ số 0 đầu."
        onChange={(e) => void chon(e.target.files?.[0])}
      />
      <OVan
        ten="Hoặc dán từ Excel"
        rows={5}
        value={van}
        goiY="Kèm dòng tiêu đề cột."
        onChange={(e) => {
          setVan(e.target.value);
          setLoi(null);
          doi(e.target.value.trim() ? docBangChu(e.target.value) : null);
        }}
      />
      {loi ? (
        <p role="alert" className="bao loi">
          {loi}
        </p>
      ) : null}
    </>
  );
}
