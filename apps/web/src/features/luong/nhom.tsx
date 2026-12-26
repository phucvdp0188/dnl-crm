'use client';

/** Bảng lương cả nhóm trong một tháng (`GET /v1/pay-sheets`). */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { NutXuat } from '../../components/nut-xuat';
import { Bang, Tai, The, ThongBaoTot } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { tien } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { bangPhang, tenTepXuat } from '../../lib/xuat';
import { NhanBang, NutXacNhan, useMetaLuong } from './chung';
import { thangVn, TT_BANG } from './quy-tac';

const cachTinh = (p: string) => (p === '3p' ? '3P' : 'Công đoạn');

const trangXuat = (rows: S['PaySheetRow'][]) =>
  bangPhang(
    'Bảng lương',
    [
      'Nhân viên',
      'Cấp bậc',
      'Cách tính',
      'Hồ sơ',
      'Tổng thu nhập',
      'Thực lĩnh',
      'Đợt 1',
      'Đợt 2',
      'Trạng thái',
    ],
    rows.map((r) => [
      r.nhan_vien.ho_ten,
      r.cap_bac,
      cachTinh(r.phuong_phap),
      r.so_hs,
      { v: r.gross, tien: true },
      { v: r.net, tien: true },
      { v: r.dot1, tien: true },
      { v: r.dot2, tien: true },
      TT_BANG[r.trang_thai].nhan,
    ]),
  );

function ChotNhom({ ky }: { ky: string }) {
  const meta = useMetaLuong();
  const [choThangNay, setCho] = useState(false);
  const [kq, setKq] = useState<S['PayCloseResult'] | null>(null);
  const m = useGhi(
    (body: S['PayCloseRequest'], khoa) =>
      lay(
        api.POST('/v1/pay-sheets:close', { params: { header: { 'Idempotency-Key': khoa } }, body }),
      ),
    setKq,
  );
  const chuaHet = !!meta.data && ky >= meta.data.hom_nay.slice(0, 7);
  return (
    <>
      <NutXacNhan
        nut="Chốt cả nhóm"
        dongY="Chốt"
        chinh
        loi={m.error}
        dangGui={m.isPending}
        voHieu={chuaHet && !choThangNay}
        moLai={() => {
          m.reset();
          setCho(false);
          setKq(null);
        }}
        gui={(xong) =>
          m.mutate({ ky, ...(chuaHet ? { cho_thang_nay: true } : {}) }, { onSuccess: xong })
        }
      >
        <p className="rong">
          Chốt bảng tháng {thangVn(ky)} cho mọi người bạn được chốt. Người đã xác nhận hoặc đã chi
          được giữ nguyên.
        </p>
        {chuaHet ? (
          <label className="o-tick rong">
            <input
              type="checkbox"
              checked={choThangNay}
              onChange={(e) => setCho(e.target.checked)}
            />{' '}
            Tháng chưa hết, vẫn chốt
          </label>
        ) : null}
      </NutXacNhan>
      {kq ? (
        <ThongBaoTot>
          Đã chốt {kq.da_chot.length} người, bỏ qua {kq.bo_qua.length}.
        </ThongBaoTot>
      ) : null}
    </>
  );
}

export function TabNhom({ ky }: { ky: string }) {
  const meta = useMetaLuong();
  const q = useQuery({
    queryKey: ['pay-sheets', 'nhom', ky],
    queryFn: () => lay(api.GET('/v1/pay-sheets', { params: { query: { ky } } })),
  });
  return (
    <>
      <div className="nhom-nut">
        {meta.data?.chot ? <ChotNhom key={ky} ky={ky} /> : null}
        {q.data ? (
          <NutXuat
            dung={async () => ({ tep: tenTepXuat('bang-luong'), trang: [trangXuat(q.data!.data)] })}
          />
        ) : null}
      </div>
      <Tai q={q}>
        {(d) => (
          <The>
            <Bang
              moTa="Bảng lương cả nhóm"
              rows={d.data.map((r) => ({ ...r, id: r.nhan_vien.id }))}
              rong="Không có ai hưởng lương trong phạm vi."
              cot={[
                {
                  ten: 'Nhân viên',
                  o: (r) => (
                    <Link href={`/pay-sheets/${r.nhan_vien.id}?ky=${ky}`}>
                      {r.nhan_vien.ho_ten}
                    </Link>
                  ),
                },
                { ten: 'Cách tính', o: (r) => cachTinh(r.phuong_phap) },
                { ten: 'Hồ sơ', so: true, o: (r) => r.so_hs },
                { ten: 'Tổng thu nhập', so: true, o: (r) => tien(r.gross) },
                { ten: 'Thực lĩnh', so: true, o: (r) => tien(r.net) },
                { ten: 'Đợt 1', so: true, o: (r) => tien(r.dot1) },
                { ten: 'Đợt 2', so: true, o: (r) => tien(r.dot2) },
                { ten: '3P chạy thử', so: true, o: (r) => tien(r.thu_3p?.net) },
                { ten: 'Trạng thái', o: (r) => <NhanBang tt={r.trang_thai} /> },
              ]}
            />
          </The>
        )}
      </Tai>
    </>
  );
}
