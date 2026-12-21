'use client';

/**
 * Phân mảng Kế toán / Pháp lý (`CH_MangNghiepVu`, S53): mỗi loại dữ liệu liệt kê giá trị thuộc từng mảng; loại
 * không có dòng nào là dùng chung. Có hiệu lực ngay cho phạm vi dữ liệu của tài khoản một mảng.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Nhan, OVan, Form, O, Tai, The, TieuDe, XungDotPhienBan } from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { hoacNull } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KhongCoQuyen } from '../bang-viec/chung';
import { TabCaiDat } from './chung';
import { giaTriTrungMang, NHAN_LOAI_MANG, tachGiaTri } from './quy-tac';

type Mang = S['BusinessArea'];

function FormMang({ r }: { r: Mang }) {
  const [kt, setKt] = useState(r.ke_toan.join('\n'));
  const [pl, setPl] = useState(r.phap_ly.join('\n'));
  const [ghiChu, setGhiChu] = useState(r.ghi_chu ?? '');
  const [version, setVersion] = useState(r.version);
  const [loi, setLoi] = useState<string | null>(null);
  const [daLuu, setDaLuu] = useState(false);
  const ten = NHAN_LOAI_MANG[r.loai];
  const m = useGhi(
    (body: S['BusinessAreaUpdate']) =>
      lay(
        api.PUT('/v1/business-areas/{loai}', {
          params: { path: { loai: r.loai }, header: { 'If-Match': khop(version) } },
          body,
        }),
      ),
    (kq) => {
      setVersion(kq.version);
      setDaLuu(true);
    },
  );
  return (
    <The ten={ten}>
      <Form
        nut={`Lưu ${ten.toLowerCase()}`}
        dangGui={m.isPending}
        loi={loi ? new Error(loi) : m.error}
        phu={
          <XungDotPhienBan
            loi={m.error}
            moi={r.version}
            dangDung={version}
            dung={() => {
              setVersion(r.version);
              m.reset();
            }}
          />
        }
        onGui={() => {
          setDaLuu(false);
          const ke_toan = tachGiaTri(kt);
          const phap_ly = tachGiaTri(pl);
          const trung = giaTriTrungMang(ke_toan, phap_ly);
          if (trung.length) {
            return setLoi(`Giá trị chỉ thuộc một mảng: bỏ khỏi một bên “${trung.join('”, “')}”.`);
          }
          setLoi(null);
          m.mutate({ ke_toan, phap_ly, ghi_chu: hoacNull(ghiChu) });
        }}
      >
        {!r.dang_ap_dung ? (
          <p className="rong">
            <Nhan>Chỉ lưu</Nhan> Hệ thống mới chưa đọc loại này; giá trị được giữ để dùng sau.
          </p>
        ) : null}
        <OVan
          ten={`${ten}: mảng Kế toán`}
          goiY="Mỗi dòng một giá trị."
          value={kt}
          onChange={(e) => setKt(e.target.value)}
        />
        <OVan
          ten={`${ten}: mảng Pháp lý`}
          goiY="Mỗi dòng một giá trị."
          value={pl}
          onChange={(e) => setPl(e.target.value)}
        />
        <O
          ten={`${ten}: ghi chú`}
          maxLength={1000}
          value={ghiChu}
          onChange={(e) => setGhiChu(e.target.value)}
        />
        {daLuu ? (
          <p role="status" className="bao tot">
            Đã lưu.
          </p>
        ) : null}
      </Form>
    </The>
  );
}

export function TrangPhanMang() {
  const sua = useQuyen()('CAIDAT');
  const q = useQuery({
    queryKey: ['business-areas'],
    queryFn: () => lay(api.GET('/v1/business-areas')),
    enabled: sua,
  });
  return (
    <>
      <TieuDe
        ten="Phân mảng"
        phu="Giá trị thuộc mảng Kế toán hay Pháp lý. Tài khoản chỉ một mảng chỉ thấy dữ liệu của mảng mình."
      />
      <TabCaiDat />
      {!sua ? (
        <KhongCoQuyen viec="xem và sửa phân mảng" />
      ) : (
        <Tai q={q}>
          {(d) => (
            <>
              <p className="mo">
                {d.nguon === 'mac_dinh'
                  ? 'Đang dùng bảng mặc định. Lần lưu đầu tiên chép toàn bộ mặc định vào bảng cấu hình, từ đó bảng cấu hình thay mặc định.'
                  : 'Đang dùng bảng cấu hình. Loại không có giá trị nào ở cả hai mảng là dùng chung.'}{' '}
                Có hiệu lực ngay.
              </p>
              {d.rows.map((r) => (
                <FormMang key={r.loai} r={r} />
              ))}
            </>
          )}
        </Tai>
      )}
    </>
  );
}
