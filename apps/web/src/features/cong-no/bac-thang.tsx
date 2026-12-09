'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Bang, Form, O, OChon, Tai, The, TieuDe, ThongBaoTot } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { luaChon, nhan, tien } from '../../lib/dinh-dang';
import { useDichVu, useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import {
  bacMoi,
  bacThanhBody,
  bacTuApi,
  demBacRiengKhach,
  locKhungBac,
  maDichVuBac,
  type BacNhap,
} from './quy-tac';

/** Bậc thang phí theo số hóa đơn: xem (CN_XEM), sửa từng khung (mã dịch vụ + lĩnh vực) của công ty (CAIDAT). */
export function BacThang() {
  const dichVu = useDichVu();
  const q = useQuery({
    queryKey: ['fee-tiers'],
    queryFn: () => lay(api.GET('/v1/fee-tiers', {})),
  });
  const [ma, setMa] = useState('');
  const [lv, setLv] = useState('');
  return (
    <>
      <TieuDe
        ten="Bậc thang phí"
        phu="Phí theo số hóa đơn trong tháng. Sửa bậc thang không tự tính lại công nợ đã lập: dùng “Tính lại” ở khách."
      />
      <Tai q={q}>
        {(d) => {
          const maDv = maDichVuBac(
            d.rows,
            dichVu.map((s) => s.ma_dv),
          );
          const chon = ma && maDv.includes(ma) ? ma : (maDv[0] ?? '');
          const ten = (x: string) => {
            const t = dichVu.find((s) => s.ma_dv === x)?.ten_dv;
            return t ? `${x} – ${t}` : x;
          };
          const linhVuc = lv || null;
          const rows = locKhungBac(d.rows, chon, linhVuc);
          const riengKhach = demBacRiengKhach(d.rows, chon);
          return (
            <>
              <div className="loc">
                <OChon
                  ten="Mã dịch vụ"
                  luaChon={maDv.map((x) => ({ ma: x, nhan: ten(x) }))}
                  value={chon}
                  onChange={(e) => setMa(e.target.value)}
                />
                <OChon
                  ten="Khung"
                  trong="Khung chung (mọi lĩnh vực)"
                  luaChon={luaChon('LINH_VUC')}
                  value={lv}
                  onChange={(e) => setLv(e.target.value)}
                />
              </div>
              {riengKhach ? (
                <p className="mo" role="note">
                  Mã này có {riengKhach} bậc riêng theo khách; web chưa xem, chưa sửa các bậc đó.
                </p>
              ) : null}
              {chon ? (
                <NhomBac key={`${chon}|${lv}`} maDv={chon} linhVuc={linhVuc} rows={rows} />
              ) : (
                <p className="mo">Chưa có mã dịch vụ nào để cấu hình.</p>
              )}
            </>
          );
        }}
      </Tai>
    </>
  );
}

function NhomBac({
  maDv,
  linhVuc,
  rows,
}: {
  maDv: string;
  linhVuc: string | null;
  rows: S['FeeTier'][];
}) {
  const coQuyen = useQuyen();
  const sua = coQuyen('CAIDAT');
  const [bac, setBac] = useState<BacNhap[]>(() =>
    rows.length ? rows.map(bacTuApi) : [bacMoi('0')],
  );
  const [luu, setLuu] = useState(false);
  const { bac: body, loi } = bacThanhBody(bac);
  const m = useGhi(
    (b: S['FeeTierGroupPut']) =>
      lay(api.PUT('/v1/fee-tiers/{maDv}', { params: { path: { maDv } }, body: b })),
    () => setLuu(true),
  );
  const dat = (i: number, k: keyof BacNhap) => (e: { target: { value: string } }) => {
    setLuu(false);
    setBac((b) => b.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)));
  };
  if (!sua) {
    return (
      <The ten={`Bậc thang ${maDv}`}>
        <Bang
          moTa={`Bậc thang ${maDv}`}
          rows={rows}
          cot={[
            { ten: 'Từ số HĐ', so: true, o: (r) => r.tu_so_hd },
            { ten: 'Đến số HĐ', so: true, o: (r) => r.den_so_hd ?? 'trở lên' },
            { ten: 'Mức phí', so: true, o: (r) => tien(r.muc_phi) },
            { ten: 'Mỗi thêm (HĐ)', so: true, o: (r) => r.moi_them_hd ?? '—' },
            { ten: 'Phí thêm', so: true, o: (r) => tien(r.phi_them) },
            { ten: 'Chỉ khi không HĐ', o: (r) => (r.chi_khi_khong_hd ? 'Có' : '—') },
          ]}
        />
      </The>
    );
  }
  return (
    <The ten={`Bậc thang ${maDv}${linhVuc ? ` · ${nhan('LINH_VUC', linhVuc)}` : ''}`}>
      {rows.length ? null : (
        <p className="mo">Chưa có khung này: nhập bậc đầu tiên rồi lưu để tạo.</p>
      )}
      <Form
        nut="Lưu bậc thang"
        dangGui={m.isPending}
        voHieu={loi.length > 0}
        loi={m.error}
        onGui={() => m.mutate({ khach_hang_id: null, linh_vuc: linhVuc, bac: body })}
      >
        <div className="rong">
          {bac.map((b, i) => (
            <fieldset key={b.khoa}>
              <legend>Bậc {i + 1}</legend>
              <O
                ten="Từ số hóa đơn"
                inputMode="numeric"
                value={b.tu_so_hd}
                onChange={dat(i, 'tu_so_hd')}
              />
              <O
                ten="Đến số hóa đơn"
                inputMode="numeric"
                goiY="Để trống = trở lên."
                value={b.den_so_hd}
                onChange={dat(i, 'den_so_hd')}
              />
              <O
                ten="Mức phí (₫)"
                inputMode="numeric"
                value={b.muc_phi}
                onChange={dat(i, 'muc_phi')}
              />
              <O
                ten="Mỗi thêm (hóa đơn)"
                inputMode="numeric"
                value={b.moi_them_hd}
                onChange={dat(i, 'moi_them_hd')}
              />
              <O
                ten="Phí thêm (₫)"
                inputMode="numeric"
                value={b.phi_them}
                onChange={dat(i, 'phi_them')}
              />
              <label>
                <input
                  type="checkbox"
                  checked={b.chi_khi_khong_hd}
                  onChange={(e) => {
                    setLuu(false);
                    setBac((x) =>
                      x.map((y, j) => (j === i ? { ...y, chi_khi_khong_hd: e.target.checked } : y)),
                    );
                  }}
                />{' '}
                Chỉ áp dụng khi tháng không có hóa đơn
              </label>
              <button
                type="button"
                className="nguy-hiem"
                onClick={() => setBac((x) => x.filter((_, j) => j !== i))}
              >
                Xóa bậc {i + 1}
              </button>
            </fieldset>
          ))}
          <button
            type="button"
            onClick={() => {
              setLuu(false);
              setBac((x) => [...x, bacMoi()]);
            }}
          >
            Thêm bậc
          </button>
        </div>
        {loi.length ? (
          <div className="rong" role="alert">
            <ul>
              {loi.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </Form>
      {luu ? <ThongBaoTot>Đã lưu bậc thang {maDv}.</ThongBaoTot> : null}
    </The>
  );
}
