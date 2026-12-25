'use client';

/** Báo cáo công việc định kỳ của nhân viên (`/v1/staff-reports`). */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import {
  Bang,
  Form,
  HopThoai,
  LoiHop,
  Nhan,
  O,
  OChon,
  Tai,
  TaiThem,
  ThanhLoc,
  The,
  TieuDe,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { luaChon, ngay, nhan, thoiDiem } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useQuyen, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { MAU_TRANG_THAI } from '../ban-giao/chung';

type LoaiKy = S['StaffReportPeriodType'];

function useKy() {
  return useQuery({
    queryKey: ['staff-reports', 'periods'],
    queryFn: () => lay(api.GET('/v1/staff-reports/periods')),
  });
}

function FormLap({ xong }: { xong: (b: S['StaffReport']) => void }) {
  const coQuyen = useQuyen();
  const q = useKy();
  const [nv, setNv] = useState('');
  const [loai, setLoai] = useState<LoaiKy>('tuan');
  const [ky, setKy] = useState('');
  const m = useGhi(
    (body: S['StaffReportCreate'], khoa) =>
      lay(api.POST('/v1/staff-reports', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    xong,
  );
  return (
    <Tai q={q}>
      {({ rows }) => {
        const cua = rows.filter((r) => r.loai_ky === loai);
        const chon = cua.some((r) => r.ky === ky) ? ky : (cua[0]?.ky ?? '');
        return (
          <Form
            nut="Tạo báo cáo"
            dangGui={m.isPending}
            loi={m.error}
            onGui={() => m.mutate({ loai_ky: loai, ky: chon, ...(nv ? { nhan_vien_id: nv } : {}) })}
          >
            {coQuyen('BCNV_XEM') ? (
              <ChonNhanVien ten="Nhân viên" trong="— Bản thân —" giaTri={nv} doi={setNv} />
            ) : null}
            <OChon
              ten="Loại kỳ"
              luaChon={luaChon('LOAI_KY_NV')}
              value={loai}
              onChange={(e) => setLoai(e.target.value as LoaiKy)}
            />
            <OChon
              ten="Kỳ báo cáo"
              luaChon={cua.map((r) => ({ ma: r.ky, nhan: r.ky_text }))}
              value={chon}
              onChange={(e) => setKy(e.target.value)}
            />
            <p className="mo rong">
              Số liệu công việc trong kỳ được tính tự động; bạn viết nội dung ở bước sau.
            </p>
          </Form>
        );
      }}
    </Tai>
  );
}

export function DanhSachBaoCaoNv() {
  const coQuyen = useQuyen();
  const router = useRouter();
  const dsKy = useId();
  const [loc, setLoc] = useState({ nhan_vien_id: '', loai_ky: '', trang_thai: '', ky: '' });
  const [lap, setLap] = useState(false);
  const ky = useTre(loc.ky.trim());
  const periods = useKy();
  const q = useDanhSach<S['StaffReport']>(
    ['staff-reports', 'ds', loc.nhan_vien_id, loc.loai_ky, loc.trang_thai, ky],
    (cursor) =>
      lay(
        api.GET('/v1/staff-reports', {
          params: {
            query: {
              nhan_vien_id: loc.nhan_vien_id || undefined,
              loai_ky: (loc.loai_ky || undefined) as LoaiKy | undefined,
              trang_thai: (loc.trang_thai || undefined) as S['StaffReportStatus'] | undefined,
              ky: ky || undefined,
              cursor,
            },
          },
        }),
      ),
  );
  const goiY = (periods.data?.rows ?? []).filter((r) => !loc.loai_ky || r.loai_ky === loc.loai_ky);

  return (
    <>
      <TieuDe ten="Báo cáo công việc" phu="Báo cáo tuần, tháng, quý, năm gửi quản lý.">
        {coQuyen('BCNV_LAP') ? (
          <button type="button" className="chinh" onClick={() => setLap(true)}>
            Lập báo cáo
          </button>
        ) : null}
      </TieuDe>
      <ThanhLoc dang={Object.values(loc).filter(Boolean).length}>
        {coQuyen('BCNV_XEM') ? (
          <ChonNhanVien
            ten="Nhân viên"
            trong="Tất cả"
            giaTri={loc.nhan_vien_id}
            doi={(v) => setLoc((x) => ({ ...x, nhan_vien_id: v }))}
          />
        ) : null}
        <OChon
          ten="Loại kỳ"
          trong="Tất cả"
          luaChon={luaChon('LOAI_KY_NV')}
          value={loc.loai_ky}
          onChange={(e) => setLoc((x) => ({ ...x, loai_ky: e.target.value, ky: '' }))}
        />
        <O
          ten="Kỳ"
          list={dsKy}
          placeholder="2026-09, 2026-W40…"
          value={loc.ky}
          onChange={(e) => setLoc((x) => ({ ...x, ky: e.target.value }))}
        />
        <datalist id={dsKy}>
          {goiY.map((r) => (
            <option key={`${r.loai_ky}-${r.ky}`} value={r.ky}>
              {r.ky_text}
            </option>
          ))}
        </datalist>
        <OChon
          ten="Trạng thái"
          trong="Tất cả"
          luaChon={luaChon('TT_BCNV')}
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
              moTa="Danh sách báo cáo công việc"
              rows={q.rows}
              rong="Chưa có báo cáo nào."
              cot={[
                { ten: 'Mã', o: (r) => <Link href={`/staff-reports/${r.id}`}>{r.code}</Link> },
                { ten: 'Nhân viên', o: (r) => r.ten_nhan_vien ?? '—' },
                { ten: 'Kỳ', o: (r) => r.ky_text },
                { ten: 'Khoảng ngày', o: (r) => `${ngay(r.tu_ngay)} – ${ngay(r.den_ngay)}` },
                { ten: 'Việc xong', so: true, o: (r) => r.so_lieu.cong_viec.hoan_thanh },
                { ten: 'Quá hạn', so: true, o: (r) => r.so_lieu.cong_viec.qua_han },
                {
                  ten: 'Trạng thái',
                  o: (r) => (
                    <Nhan mau={MAU_TRANG_THAI[r.trang_thai]}>{nhan('TT_BCNV', r.trang_thai)}</Nhan>
                  ),
                },
                { ten: 'Người nhận', o: (r) => r.ten_nguoi_nhan ?? '—' },
                { ten: 'Ngày gửi', o: (r) => thoiDiem(r.ngay_gui) },
              ]}
            />
            <TaiThem q={q} />
          </>
        ) : null}
      </The>
      <HopThoai ten="Lập báo cáo công việc" mo={lap} dong={() => setLap(false)}>
        <FormLap xong={(b) => router.push(`/staff-reports/${b.id}`)} />
      </HopThoai>
    </>
  );
}
