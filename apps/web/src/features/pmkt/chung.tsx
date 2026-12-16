'use client';

/** Phần dùng chung của bốn tab PMKT: thanh xuất, in và hộp lịch sử một khách một tháng. */
import { useQuery } from '@tanstack/react-query';
import { NutXuat } from '../../components/nut-xuat';
import { HopThoai, Tai } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { thoiDiem } from '../../lib/dinh-dang';
import { tenTepXuat } from '../../lib/xuat';
import type { TrangTinh } from '../../lib/xlsx';
import { tenHanhDong, tenKy } from '../bang-viec/quy-tac';

export function XuatVaIn({ man, trang }: { man: string; trang: () => TrangTinh }) {
  return (
    <div className="nhom-nut khong-in">
      <NutXuat dung={() => Promise.resolve({ tep: tenTepXuat(man), trang: [trang()] })} />
      <button type="button" onClick={() => window.print()}>
        In
      </button>
    </div>
  );
}

export interface OLichSu {
  khachId: string;
  ten: string;
  ky: string;
}

const tenSuKien = (e: { nguon: string; hanh_dong: string }) =>
  e.nguon === 'chung_tu' ? 'Nhận chứng từ' : tenHanhDong(e.hanh_dong);

function NoiDung({ o }: { o: OLichSu }) {
  const q = useQuery({
    queryKey: ['accounting-history', o.khachId, o.ky],
    queryFn: () =>
      lay(
        api.GET('/v1/accounting-entry/history', {
          params: { query: { khach_hang_id: o.khachId, ky: o.ky } },
        }),
      ),
  });
  return (
    <Tai q={q}>
      {({ su_kien }) =>
        su_kien.length ? (
          <ul className="ds-tep">
            {su_kien.map((e, i) => (
              <li key={i}>
                <strong>{tenSuKien(e)}</strong>
                <div className="mo">
                  {thoiDiem(e.luc)} · {e.ten_nguoi ?? '—'}
                </div>
                {e.ghi_chu ? <div>{e.ghi_chu}</div> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mo">Chưa có sự kiện nào.</p>
        )
      }
    </Tai>
  );
}

export function HopLichSu({ o, dong }: { o: OLichSu | null; dong: () => void }) {
  return (
    <HopThoai ten={o ? `Lịch sử ${tenKy(o.ky)}: ${o.ten}` : 'Lịch sử'} mo={!!o} dong={dong}>
      {o ? <NoiDung o={o} /> : null}
    </HopThoai>
  );
}
