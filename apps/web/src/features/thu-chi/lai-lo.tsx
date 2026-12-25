'use client';

/** Báo cáo lãi lỗ (`/v1/profit-loss`, `GIA_NHAP` hoặc `DT_QL`). Số toàn công ty, máy chủ tính. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { NutXuat } from '../../components/nut-xuat';
import { Bang, O, OChon, SoChinh, Tai, ThanhLoc, The, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay, tien } from '../../lib/dinh-dang';
import { tenTepXuat } from '../../lib/xuat';
import { bangKetQua, kyBaoCao, thangNam, type DongSoSanh } from './quy-tac';
import { trangXuatLaiLo } from './xuat';

function BangSoSanh({ moTa, rows }: { moTa: string; rows: DongSoSanh[] }) {
  const o = (r: DongSoSanh, v: string) => (r.dam ? <strong>{v}</strong> : v);
  return (
    <Bang
      moTa={moTa}
      rows={rows}
      cot={[
        { ten: 'Chỉ tiêu', o: (r) => o(r, r.ten) },
        { ten: 'Kỳ này', so: true, o: (r) => o(r, tien(r.ky)) },
        { ten: 'Kỳ so sánh', so: true, o: (r) => o(r, tien(r.so_sanh)) },
        { ten: 'Chênh lệch', so: true, o: (r) => o(r, tien(r.ky - r.so_sanh)) },
      ]}
    />
  );
}

export function TrangLaiLo() {
  const [tu, setTu] = useState(() => `${homNay().slice(0, 4)}-01`);
  const [den, setDen] = useState(() => homNay().slice(0, 7));
  const [soSanh, setSoSanh] = useState<'nam' | 'truoc'>('nam');
  const q = useQuery({
    queryKey: ['profit-loss', tu, den, soSanh],
    queryFn: () =>
      lay(
        api.GET('/v1/profit-loss', {
          params: { query: { tu: tu || undefined, den: den || undefined, so_sanh: soSanh } },
        }),
      ),
  });
  return (
    <>
      <TieuDe ten="Lãi lỗ" phu="Kết quả toàn công ty theo tháng.">
        {q.data ? (
          <NutXuat
            dung={async () => ({ tep: tenTepXuat('lai-lo'), trang: trangXuatLaiLo(q.data) })}
          />
        ) : null}
      </TieuDe>
      <ThanhLoc dang={soSanh === 'truoc' ? 1 : 0}>
        <O ten="Từ tháng" type="month" value={tu} onChange={(e) => setTu(e.target.value)} />
        <O ten="Đến tháng" type="month" value={den} onChange={(e) => setDen(e.target.value)} />
        <OChon
          ten="So sánh với"
          luaChon={[
            { ma: 'nam', nhan: 'Cùng kỳ năm trước' },
            { ma: 'truoc', nhan: 'Kỳ liền trước' },
          ]}
          value={soSanh}
          onChange={(e) => setSoSanh(e.target.value as 'nam' | 'truoc')}
        />
      </ThanhLoc>
      <Tai q={q}>
        {(d) => {
          const b = bangKetQua(d);
          const kyTruoc = kyBaoCao({ thang: d.thang_so_sanh });
          return (
            <>
              <p className="mo">
                Kỳ này {kyBaoCao(d)}, so với {kyTruoc}.
              </p>
              <SoChinh
                ds={[
                  { ten: 'Doanh thu thuần', gia_tri: tien(d.tong.thuan) },
                  { ten: 'Lãi gộp', gia_tri: tien(d.tong.gop) },
                  { ten: 'Chi phí', gia_tri: tien(d.tong.cp) },
                  {
                    ten: 'Lãi (lỗ)',
                    gia_tri: tien(d.tong.ln),
                    mau: d.tong.ln < 0 ? 'xau' : 'tot',
                  },
                  { ten: 'Biên lãi', gia_tri: `${d.tong.bien_ln.toLocaleString('vi-VN')}%` },
                ]}
              />
              <The ten="Kết quả">
                <BangSoSanh moTa="Kết quả kinh doanh" rows={b.ket_qua} />
              </The>
              <The ten="Doanh thu theo nhóm">
                <BangSoSanh moTa="Doanh thu theo nhóm" rows={b.doanh_thu} />
              </The>
              <The ten="Chi phí theo khoản mục">
                <BangSoSanh moTa="Chi phí theo khoản mục" rows={b.chi_phi} />
              </The>
              <The ten="Theo tháng">
                <Bang
                  moTa="Lãi lỗ theo tháng"
                  rows={d.theo_thang.map((t, i) => ({ ...t, id: d.thang[i]! }))}
                  cot={[
                    { ten: 'Tháng', o: (t) => thangNam(t.id) },
                    { ten: 'Doanh thu thuần', so: true, o: (t) => tien(t.thuan) },
                    { ten: 'Giá vốn', so: true, o: (t) => tien(t.gv) },
                    { ten: 'Chi phí', so: true, o: (t) => tien(t.cp) },
                    { ten: 'Lãi (lỗ)', so: true, o: (t) => tien(t.ln) },
                    { ten: 'Tiền thu', so: true, o: (t) => tien(t.thu) },
                    { ten: 'Tiền chi', so: true, o: (t) => tien(t.chi) },
                  ]}
                />
              </The>
              <p className="mo">{d.ghi_chu}</p>
            </>
          );
        }}
      </Tai>
    </>
  );
}
