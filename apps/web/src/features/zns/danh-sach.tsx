'use client';

/** Danh sách chiến dịch ZNS và số đã chi trong tháng. */
import Link from 'next/link';
import { useState } from 'react';
import { Bang, LocNhanh, LoiHop, Nhan, Tai, TaiThem, The, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { luaChon, nhan, thoiDiem } from '../../lib/dinh-dang';
import { useDanhSach, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KhongCoQuyen } from '../bang-viec/chung';
import { CanhBaoKenh, SoNganSach, TabZns, useCaiDatZns } from './chung';
import { dong, MAU_CD, moTaLich, trangThaiCd } from './quy-tac';

function NoiDung() {
  const coQuyen = useQuyen();
  const caiDat = useCaiDatZns();
  const [trangThai, setTrangThai] = useState<ReturnType<typeof trangThaiCd>>('');
  const ds = useDanhSach<S['ZnsCampaign']>(['zns', 'ds', trangThai], (cursor) =>
    lay(
      api.GET('/v1/zns/campaigns', {
        params: { query: { trang_thai: trangThai || undefined, cursor } },
      }),
    ).then((t) => ({ rows: t.data, next_cursor: t.next_cursor })),
  );
  return (
    <>
      <TieuDe ten="Chiến dịch ZNS" phu="Gửi tin Zalo hàng loạt cho khách. Tin ZNS tính phí.">
        {coQuyen('ZNS_CD') ? (
          <Link className="nut chinh" href="/zns/new">
            Soạn chiến dịch
          </Link>
        ) : null}
      </TieuDe>
      <TabZns />
      <Tai q={caiDat}>
        {(c) => (
          <>
            <CanhBaoKenh c={c} />
            <SoNganSach c={c} />
          </>
        )}
      </Tai>
      <LocNhanh
        ten="Trạng thái chiến dịch"
        luaChon={luaChon('TT_ZNS_CD')}
        value={trangThai}
        doi={(ma) => setTrangThai(trangThaiCd(ma))}
      />
      <LoiHop loi={ds.error} />
      <The>
        {ds.isPending ? (
          <p className="mo" role="status">
            Đang tải…
          </p>
        ) : ds.data ? (
          <>
            <Bang
              moTa="Danh sách chiến dịch ZNS"
              rows={ds.rows}
              rong="Chưa có chiến dịch."
              cot={[
                { ten: 'Mã', o: (r) => <Link href={`/zns/${r.id}`}>{r.code}</Link> },
                { ten: 'Tên', o: (r) => r.ten },
                { ten: 'Mẫu', o: (r) => r.ten_mau ?? r.template_id },
                {
                  ten: 'Trạng thái',
                  o: (r) => (
                    <Nhan mau={MAU_CD[r.trang_thai]}>{nhan('TT_ZNS_CD', r.trang_thai)}</Nhan>
                  ),
                },
                { ten: 'Lịch', o: (r) => moTaLich(r, thoiDiem) },
                { ten: 'ZNS dự kiến', so: true, o: (r) => r.uoc_tinh },
                { ten: 'Chi phí dự kiến', so: true, o: (r) => dong(r.uoc_chi_phi) },
                { ten: 'Đã gửi', so: true, o: (r) => r.tong_ket.da_gui },
                { ten: 'Đã chi', so: true, o: (r) => dong(r.tong_ket.chi_phi) },
                { ten: 'Người tạo', o: (r) => r.ten_nguoi_tao ?? '—' },
              ]}
            />
            <TaiThem q={ds} />
          </>
        ) : null}
      </The>
    </>
  );
}

export function DanhSachZns() {
  const coQuyen = useQuyen();
  if (!coQuyen('ZNS_CD') && !coQuyen('ZNS_DUYET')) {
    return <KhongCoQuyen viec="xem chiến dịch ZNS" />;
  }
  return <NoiDung />;
}
