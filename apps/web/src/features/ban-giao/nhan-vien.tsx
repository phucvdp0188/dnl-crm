'use client';

/** Biên bản bàn giao công việc khi nhân viên nghỉ (`/v1/staff-handovers`): danh sách và lập mới. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import {
  Bang,
  Form,
  HopThoai,
  LoiHop,
  Nhan,
  O,
  OChon,
  OVan,
  TaiThem,
  ThanhLoc,
  The,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay, luaChon, ngay, nhan } from '../../lib/dinh-dang';
import { useDanhSach, useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { MAU_TRANG_THAI } from './chung';

function FormLap({ xong }: { xong: (b: S['StaffHandover']) => void }) {
  const [v, setV] = useState(() => ({
    nguoi_giao: '',
    nguoi_nhan: '',
    nguoi_xac_nhan: '',
    ly_do: 'Nghỉ việc',
    ngay_ban_giao: homNay(),
    tu_ngay: `${homNay().slice(0, 4)}-01-01`,
    tinh_den_ngay: homNay(),
    noi_dung_khac: '',
  }));
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi(
    (body: S['StaffHandoverCreate'], khoa) =>
      lay(
        api.POST('/v1/staff-handovers', { params: { header: { 'Idempotency-Key': khoa } }, body }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lập biên bản"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() =>
        m.mutate({
          nguoi_giao: v.nguoi_giao,
          nguoi_nhan: v.nguoi_nhan,
          ...(v.nguoi_xac_nhan ? { nguoi_xac_nhan: v.nguoi_xac_nhan } : {}),
          ...(v.ly_do.trim() ? { ly_do: v.ly_do.trim() } : {}),
          ...(v.ngay_ban_giao ? { ngay_ban_giao: v.ngay_ban_giao } : {}),
          ...(v.tu_ngay ? { tu_ngay: v.tu_ngay } : {}),
          ...(v.tinh_den_ngay ? { tinh_den_ngay: v.tinh_den_ngay } : {}),
          ...(v.noi_dung_khac.trim() ? { noi_dung_khac: v.noi_dung_khac.trim() } : {}),
        })
      }
    >
      <ChonNhanVien
        ten="Người bàn giao"
        trong="— Chưa chọn —"
        required
        giaTri={v.nguoi_giao}
        doi={(x) => setV((c) => ({ ...c, nguoi_giao: x }))}
      />
      <ChonNhanVien
        ten="Người nhận"
        trong="— Chưa chọn —"
        required
        giaTri={v.nguoi_nhan}
        doi={(x) => setV((c) => ({ ...c, nguoi_nhan: x }))}
      />
      <ChonNhanVien
        ten="Quản lý xác nhận"
        trong="— Tự chọn —"
        giaTri={v.nguoi_xac_nhan}
        doi={(x) => setV((c) => ({ ...c, nguoi_xac_nhan: x }))}
      />
      <O ten="Lý do" maxLength={200} value={v.ly_do} onChange={dat('ly_do')} />
      <O ten="Ngày bàn giao" type="date" value={v.ngay_ban_giao} onChange={dat('ngay_ban_giao')} />
      <O ten="Thống kê từ ngày" type="date" value={v.tu_ngay} onChange={dat('tu_ngay')} />
      <O ten="Tính đến ngày" type="date" value={v.tinh_den_ngay} onChange={dat('tinh_den_ngay')} />
      <OVan
        ten="Nội dung bàn giao khác"
        maxLength={4000}
        value={v.noi_dung_khac}
        onChange={dat('noi_dung_khac')}
      />
    </Form>
  );
}

export function BanGiaoNhanVien() {
  const router = useRouter();
  const [loc, setLoc] = useState({ nguoi_giao: '', nguoi_nhan: '', trang_thai: '' });
  const [lap, setLap] = useState(false);
  const q = useDanhSach<S['StaffHandover']>(['staff-handovers', 'ds', loc], (cursor) =>
    lay(
      api.GET('/v1/staff-handovers', {
        params: {
          query: {
            nguoi_giao: loc.nguoi_giao || undefined,
            nguoi_nhan: loc.nguoi_nhan || undefined,
            trang_thai: (loc.trang_thai || undefined) as S['StaffHandoverStatus'] | undefined,
            cursor,
          },
        },
      }),
    ),
  );
  return (
    <>
      <div className="nhom-nut">
        <button type="button" className="chinh" onClick={() => setLap(true)}>
          Lập biên bản bàn giao
        </button>
      </div>
      <ThanhLoc dang={Object.values(loc).filter(Boolean).length}>
        <ChonNhanVien
          ten="Người bàn giao"
          trong="Tất cả"
          giaTri={loc.nguoi_giao}
          doi={(v) => setLoc((x) => ({ ...x, nguoi_giao: v }))}
        />
        <ChonNhanVien
          ten="Người nhận"
          trong="Tất cả"
          giaTri={loc.nguoi_nhan}
          doi={(v) => setLoc((x) => ({ ...x, nguoi_nhan: v }))}
        />
        <OChon
          ten="Trạng thái"
          trong="Tất cả"
          luaChon={luaChon('TT_BGNV')}
          value={loc.trang_thai}
          onChange={(e) => setLoc((x) => ({ ...x, trang_thai: e.target.value }))}
        />
      </ThanhLoc>
      <LoiHop loi={q.error} />
      <The>
        {q.isPending ? (
          <p className="mo" role="status">
            Đang tải…
          </p>
        ) : q.data ? (
          <>
            <Bang
              moTa="Danh sách bàn giao công việc"
              rows={q.rows}
              rong="Chưa có biên bản nào."
              cot={[
                { ten: 'Mã', o: (r) => <Link href={`/staff-handovers/${r.id}`}>{r.code}</Link> },
                { ten: 'Người bàn giao', o: (r) => r.ten_nguoi_giao ?? '—' },
                { ten: 'Người nhận', o: (r) => r.ten_nguoi_nhan ?? '—' },
                { ten: 'Lý do', o: (r) => r.ly_do ?? '—' },
                { ten: 'Ngày bàn giao', o: (r) => ngay(r.ngay_ban_giao) },
                { ten: 'Khách', so: true, o: (r) => r.so_lieu.ds_khach.length },
                { ten: 'Việc còn mở', so: true, o: (r) => r.so_lieu.cong_viec.dang_mo },
                {
                  ten: 'Trạng thái',
                  o: (r) => (
                    <Nhan mau={MAU_TRANG_THAI[r.trang_thai]}>{nhan('TT_BGNV', r.trang_thai)}</Nhan>
                  ),
                },
              ]}
            />
            <TaiThem q={q} />
          </>
        ) : null}
      </The>
      <HopThoai ten="Lập biên bản bàn giao công việc" mo={lap} dong={() => setLap(false)}>
        <FormLap xong={(b) => router.push(`/staff-handovers/${b.id}`)} />
      </HopThoai>
    </>
  );
}
