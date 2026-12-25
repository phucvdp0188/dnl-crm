'use client';

/** Biên bản bàn giao hồ sơ cho khách (`/v1/customer-handovers`): danh sách và lập mới. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ChonKhach } from '../../components/chon';
import {
  Bang,
  Form,
  HopThoai,
  LoiHop,
  Nhan,
  O,
  OChon,
  TaiThem,
  ThanhLoc,
  The,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay, luaChon, ngay, nhan } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { MAU_TRANG_THAI } from './chung';

export const GOI_Y_KY = 'Dạng 2026, 2026-09 hoặc 2026-Q3.';
export const MAU_KY = '\\d{4}(-(0[1-9]|1[0-2])|-Q[1-4])?';

function FormLap({ xong }: { xong: (b: S['CustomerHandover']) => void }) {
  const [v, setV] = useState(() => ({
    khach_hang_id: '',
    ly_do: 'ket_thuc_hop_dong',
    ngay_ban_giao: homNay(),
    tu_ky: '',
    den_ky: '',
    ben_nhan: '',
    chuc_vu_nhan: '',
    sdt_nhan: '',
  }));
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi(
    (body: S['CustomerHandoverCreate'], khoa) =>
      lay(
        api.POST('/v1/customer-handovers', {
          params: { header: { 'Idempotency-Key': khoa } },
          body,
        }),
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
          khach_hang_id: v.khach_hang_id,
          ly_do: v.ly_do as S['CustomerHandoverReason'],
          ...(v.ngay_ban_giao ? { ngay_ban_giao: v.ngay_ban_giao } : {}),
          ...(v.tu_ky.trim() ? { tu_ky: v.tu_ky.trim() } : {}),
          ...(v.den_ky.trim() ? { den_ky: v.den_ky.trim() } : {}),
          // Bỏ trống thì API lấy người đại diện, "Giám đốc", SĐT của khách.
          ...(v.ben_nhan.trim() ? { ben_nhan: v.ben_nhan.trim() } : {}),
          ...(v.chuc_vu_nhan.trim() ? { chuc_vu_nhan: v.chuc_vu_nhan.trim() } : {}),
          ...(v.sdt_nhan.trim() ? { sdt_nhan: v.sdt_nhan.trim() } : {}),
        })
      }
    >
      <ChonKhach
        required
        giaTri={v.khach_hang_id}
        doi={(x) => setV((c) => ({ ...c, khach_hang_id: x }))}
      />
      <OChon ten="Lý do" luaChon={luaChon('LY_DO_BGKH')} value={v.ly_do} onChange={dat('ly_do')} />
      <O ten="Ngày bàn giao" type="date" value={v.ngay_ban_giao} onChange={dat('ngay_ban_giao')} />
      <O ten="Từ kỳ" pattern={MAU_KY} goiY={GOI_Y_KY} value={v.tu_ky} onChange={dat('tu_ky')} />
      <O ten="Đến kỳ" pattern={MAU_KY} goiY={GOI_Y_KY} value={v.den_ky} onChange={dat('den_ky')} />
      <O
        ten="Người nhận"
        maxLength={200}
        goiY="Bỏ trống: người đại diện của khách."
        value={v.ben_nhan}
        onChange={dat('ben_nhan')}
      />
      <O ten="Chức vụ" maxLength={100} value={v.chuc_vu_nhan} onChange={dat('chuc_vu_nhan')} />
      <O
        ten="SĐT người nhận"
        inputMode="tel"
        maxLength={50}
        value={v.sdt_nhan}
        onChange={dat('sdt_nhan')}
      />
      <p className="mo rong">
        Sau khi tạo, danh mục hồ sơ được điền sẵn theo mẫu và dữ liệu của khách trong khoảng kỳ.
      </p>
    </Form>
  );
}

export function BanGiaoHoSo() {
  const coQuyen = useQuyen();
  const router = useRouter();
  const [loc, setLoc] = useState({ khach_hang_id: '', trang_thai: '' });
  const [lap, setLap] = useState(false);
  const q = useDanhSach<S['CustomerHandover']>(['customer-handovers', 'ds', loc], (cursor) =>
    lay(
      api.GET('/v1/customer-handovers', {
        params: {
          query: {
            khach_hang_id: loc.khach_hang_id || undefined,
            trang_thai: (loc.trang_thai || undefined) as S['CustomerHandoverStatus'] | undefined,
            cursor,
          },
        },
      }),
    ),
  );
  return (
    <>
      {coQuyen('BG_KH') ? (
        <div className="nhom-nut">
          <button type="button" className="chinh" onClick={() => setLap(true)}>
            Lập biên bản hồ sơ
          </button>
        </div>
      ) : null}
      <ThanhLoc dang={Object.values(loc).filter(Boolean).length}>
        <ChonKhach
          giaTri={loc.khach_hang_id}
          doi={(v) => setLoc((x) => ({ ...x, khach_hang_id: v }))}
        />
        <OChon
          ten="Trạng thái"
          trong="Tất cả"
          luaChon={luaChon('TT_BGKH')}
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
              moTa="Danh sách bàn giao hồ sơ"
              rows={q.rows}
              rong="Chưa có biên bản nào."
              cot={[
                { ten: 'Mã', o: (r) => <Link href={`/customer-handovers/${r.id}`}>{r.code}</Link> },
                { ten: 'Khách hàng', o: (r) => r.ten_khach ?? r.ma_khach ?? '—' },
                { ten: 'Lý do', o: (r) => nhan('LY_DO_BGKH', r.ly_do) },
                { ten: 'Ngày bàn giao', o: (r) => ngay(r.ngay_ban_giao) },
                { ten: 'Kỳ', o: (r) => [r.tu_ky, r.den_ky].filter(Boolean).join(' – ') || '—' },
                { ten: 'Người nhận', o: (r) => r.ben_nhan ?? '—' },
                { ten: 'Người bàn giao', o: (r) => r.ten_nguoi_giao ?? '—' },
                {
                  ten: 'Trạng thái',
                  o: (r) => (
                    <Nhan mau={MAU_TRANG_THAI[r.trang_thai]}>{nhan('TT_BGKH', r.trang_thai)}</Nhan>
                  ),
                },
              ]}
            />
            <TaiThem q={q} />
          </>
        ) : null}
      </The>
      <HopThoai ten="Lập biên bản bàn giao hồ sơ" mo={lap} dong={() => setLap(false)}>
        <FormLap xong={(b) => router.push(`/customer-handovers/${b.id}`)} />
      </HopThoai>
    </>
  );
}
