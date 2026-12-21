'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Bang, LoiHop, Nhan, NutHop, O } from '../../components/ui';
import { api, lay, LoiApi } from '../../lib/api';
import { taiXuong } from '../../lib/xuat';
import { taoCsv } from './csv';
import {
  csvDongLoi,
  phanLoaiLoi,
  phanTichFile,
  TOI_DA_BYTE_NHAP,
  TOI_DA_DONG_NHAP,
  type DongNhap,
  type KetQuaGui,
  type PhanTich,
} from './nhap';
import type { KetQuaDong } from './quy-tac';

export interface CauHinhNhap<B> {
  /** Tên hộp thoại và nút. */
  ten: string;
  cotBatBuoc: string[];
  mau: readonly (readonly string[])[];
  tenMau: string;
  doc: (r: Record<string, string>) => KetQuaDong<B>;
  gui: (khachId: string, body: B, khoa: string) => Promise<unknown>;
}

interface KetQuaDongGui {
  so: number;
  ma_khach: string;
  kq: KetQuaGui;
  ly_do: string;
  id: string;
}

/** Nút "Nhập CSV": chọn file → xem trước và lỗi từng dòng → gửi từng dòng, báo dòng trùng riêng. */
export function NutNhapCsv<B>({ cfg }: { cfg: CauHinhNhap<B> }) {
  return (
    <NutHop nut="Nhập CSV" ten={cfg.ten}>
      {(dong) => <NoiDung cfg={cfg} dong={dong} />}
    </NutHop>
  );
}

function NoiDung<B>({ cfg, dong }: { cfg: CauHinhNhap<B>; dong: () => void }) {
  const qc = useQueryClient();
  const [pt, setPt] = useState<PhanTich<B> | null>(null);
  const [khach, setKhach] = useState<Map<string, string> | null>(null);
  const [loi, setLoi] = useState<Error | null>(null);
  const [dang, setDang] = useState(false);
  const [xong, setXong] = useState<KetQuaDongGui[] | null>(null);

  async function chon(f: File | undefined) {
    setPt(null);
    setKhach(null);
    setXong(null);
    setLoi(null);
    if (!f) return;
    if (f.size > TOI_DA_BYTE_NHAP) {
      setPt({ loi: 'File quá lớn (tối đa 1 MB). Hãy chia nhỏ file.' });
      return;
    }
    const kq = phanTichFile(await f.text(), cfg.cotBatBuoc, cfg.doc);
    setPt(kq);
    if (kq.loi !== null) return;
    setDang(true);
    try {
      const m = new Map<string, string>();
      // Tra mã khách trong phạm vi của người nhập; mã không có (hoặc ngoài phạm vi) báo ở từng dòng.
      for (const ma of kq.maKhach) {
        const r = await lay(api.GET('/v1/customers', { params: { query: { q: ma, limit: 20 } } }));
        const k = r.rows.find((x) => x.code.toLowerCase() === ma.toLowerCase());
        if (k) m.set(ma, k.id);
      }
      setKhach(m);
    } catch (e) {
      setLoi(e as Error);
    } finally {
      setDang(false);
    }
  }

  const loiDong = (d: DongNhap<B>): string[] =>
    d.ket.loi.length
      ? d.ket.loi
      : khach && d.ket.ma_khach && !khach.has(d.ket.ma_khach)
        ? [`ma_khach: không tìm thấy "${d.ket.ma_khach}" trong phạm vi của bạn`]
        : [];

  async function nhap() {
    if (!pt || pt.loi !== null || !khach) return;
    setDang(true);
    setLoi(null);
    const ds: KetQuaDongGui[] = [];
    const khoaLo = crypto.randomUUID();
    for (const d of pt.dong) {
      const l = loiDong(d);
      const co = { so: d.so, ma_khach: d.ket.ma_khach, id: String(d.so) };
      if (l.length || !d.ket.body) {
        ds.push({ ...co, kq: 'loi', ly_do: l.join('; ') });
        continue;
      }
      try {
        // Cùng file nhập lại không nhân đôi: khóa theo lô + số dòng.
        await cfg.gui(khach.get(d.ket.ma_khach)!, d.ket.body, `${khoaLo}-${d.so}`);
        ds.push({ ...co, kq: 'ok', ly_do: '' });
      } catch (e) {
        const le = e as LoiApi;
        if (le.status === 0) {
          // Mất mạng: dừng, các dòng sau chưa gửi.
          ds.push({ ...co, kq: 'loi', ly_do: le.message });
          setLoi(le);
          break;
        }
        ds.push({
          ...co,
          kq: phanLoaiLoi(le),
          ly_do: phanLoaiLoi(le) === 'trung' ? 'Đã có (trùng khách, loại, kỳ)' : le.message,
        });
      }
    }
    setXong(ds);
    setDang(false);
    await qc.invalidateQueries();
  }

  const loiFile = pt?.loi ?? null;
  const dongCoLoi = pt && pt.loi === null && khach ? pt.dong.filter((d) => loiDong(d).length) : [];
  const soHopLe = pt && pt.loi === null && khach ? pt.dong.length - dongCoLoi.length : 0;

  if (xong) {
    const dem = (k: KetQuaGui) => xong.filter((x) => x.kq === k).length;
    const khongDuoc = xong.filter((x) => x.kq !== 'ok');
    return (
      <div role="status">
        <p>
          Đã nhập {dem('ok')} dòng, {dem('trung')} dòng trùng bỏ qua, {dem('loi')} dòng lỗi
          {xong.length < (pt && pt.loi === null ? pt.dong.length : 0)
            ? ` (dừng giữa chừng, ${(pt && pt.loi === null ? pt.dong.length : 0) - xong.length} dòng chưa gửi)`
            : ''}
          .
        </p>
        {khongDuoc.length ? (
          <>
            <Bang
              moTa="Dòng không nhập được"
              rows={khongDuoc}
              cot={[
                { ten: 'Dòng', so: true, o: (r) => r.so },
                { ten: 'Mã khách', o: (r) => r.ma_khach || '—' },
                {
                  ten: 'Kết quả',
                  o: (r) => (
                    <Nhan mau={r.kq === 'trung' ? 'canh' : 'xau'}>
                      {r.kq === 'trung' ? 'Trùng' : 'Lỗi'}
                    </Nhan>
                  ),
                },
                { ten: 'Lý do', o: (r) => r.ly_do },
              ]}
            />
            <div className="nhom-nut">
              <button
                type="button"
                onClick={() =>
                  taiXuong(new TextEncoder().encode(csvDongLoi(khongDuoc)), 'dong-khong-nhap.csv')
                }
              >
                Tải danh sách dòng lỗi
              </button>
            </div>
          </>
        ) : null}
        <LoiHop loi={loi} />
        <div className="nhom-nut">
          <button type="button" className="chinh" onClick={dong}>
            Đóng
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <p className="mo">
        Mỗi dòng một bản ghi, tối đa {TOI_DA_DONG_NHAP} dòng. Cột <code>ma_khach</code> là mã khách
        (ví dụ KH0001). Dòng trùng bản đã có sẽ được báo và bỏ qua. Số 0 đầu của mã, MST giữ nguyên.
      </p>
      <div className="nhom-nut">
        <button
          type="button"
          onClick={() =>
            taiXuong(new TextEncoder().encode(taoCsv(cfg.mau.map((h) => [...h]))), cfg.tenMau)
          }
        >
          Tải file mẫu
        </button>
      </div>
      <O
        ten="File CSV (UTF-8)"
        type="file"
        accept=".csv,text/csv"
        onChange={(e) => void chon(e.target.files?.[0])}
      />
      {dang ? <p role="status">Đang xử lý…</p> : null}
      <LoiHop loi={loi} />
      {loiFile ? (
        <p role="alert" className="bao loi">
          {loiFile}
        </p>
      ) : null}
      {pt && pt.loi === null && khach ? (
        <>
          <p role="status">
            {pt.dong.length} dòng: {soHopLe} hợp lệ, {dongCoLoi.length} có lỗi
            {dongCoLoi.length ? ' (các dòng lỗi sẽ bị bỏ qua)' : ''}.
          </p>
          {dongCoLoi.length ? (
            <Bang
              moTa="Dòng có lỗi"
              toiDa={10}
              rows={dongCoLoi.map((d) => ({
                id: String(d.so),
                so: d.so,
                ly_do: loiDong(d).join('; '),
              }))}
              cot={[
                { ten: 'Dòng', so: true, o: (r) => r.so },
                { ten: 'Lỗi', o: (r) => r.ly_do },
              ]}
            />
          ) : null}
          <div className="nhom-nut">
            <button
              type="button"
              className="chinh"
              disabled={dang || soHopLe === 0}
              onClick={() => void nhap()}
            >
              {dang ? 'Đang nhập…' : `Nhập ${soHopLe} dòng`}
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
