'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  Bang,
  CacTruong,
  Form,
  LoiHop,
  Nhan,
  NutHop,
  OChon,
  Tai,
  TaiThem,
  The,
  TieuDe,
  TrangThai,
  Truong,
  LocNhanh,
  O,
  SoChinh,
} from '../../components/ui';
import { BuocTrangThai } from '../../components/buoc-trang-thai';
import { NutXuat } from '../../components/nut-xuat';
import { TraoDoi } from '../../components/trao-doi';
import { api, lay } from '../../lib/api';
import { luaChon, ngay, nhan, tien } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useQuyen, useTre } from '../../lib/hooks';
import { layHetTrang, tenTepXuat } from '../../lib/xuat';
import type { S } from '../../lib/kieu';
import { BangViec } from '../tasks/bang';
import { FormViec } from '../tasks/form';
import { FormSuaDuAn } from './form-sua';
import { DongThoiGianDuAn } from './dong-thoi-gian';
import { FormDuAn } from './form';
import { TheKpiDuAn } from './the-kpi';
import { coNhanCamKet, conLai } from './quy-tac';
import { bangXuatDuAn } from './xuat';

type TtDa = S['ProjectStatus']['trang_thai'];

export function DanhSachDuAn() {
  const router = useRouter();
  const coQuyen = useQuyen();
  const [tt, setTt] = useState('');
  const [cuaToi, setCuaToi] = useState(false);
  const [tim, setTim] = useState('');
  const q = useTre(tim.trim());
  // Màn hình và nút xuất Excel dùng chung lệnh gọi này nên cùng bộ lọc, cùng quyền.
  const tai = (cursor?: string) =>
    lay(
      api.GET('/v1/projects', {
        params: {
          query: {
            q: q || undefined,
            trang_thai: (tt || undefined) as TtDa | undefined,
            cua_toi: cuaToi ? 'true' : undefined,
            cursor,
          },
        },
      }),
    );
  const ds = useDanhSach(['projects', q, tt, cuaToi], tai);
  return (
    <>
      <TieuDe ten="Dự án">
        <NutXuat
          dung={async () => ({
            tep: tenTepXuat('du-an'),
            trang: [bangXuatDuAn(await layHetTrang(tai))],
          })}
        />
        {coQuyen('DA_TAO') ? (
          <NutHop nut="Tạo dự án" chinh>
            {(dong) => (
              <FormDuAn
                xong={(p) => {
                  dong();
                  router.push(`/projects/${p.id}`);
                }}
              />
            )}
          </NutHop>
        ) : null}
      </TieuDe>
      <LocNhanh ten="Trạng thái" luaChon={luaChon('TT_DA')} value={tt} doi={setTt} />
      <div className="loc">
        <O
          ten="Tìm dự án"
          type="search"
          placeholder="Mã hoặc tên dự án"
          value={tim}
          onChange={(e) => setTim(e.target.value)}
        />
        <label>
          <input type="checkbox" checked={cuaToi} onChange={(e) => setCuaToi(e.target.checked)} />
          Dự án của tôi
        </label>
      </div>
      <The>
        <LoiHop loi={ds.error} />
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách dự án"
            rows={ds.rows}
            cot={[
              {
                ten: 'Dự án',
                o: (r) => <Link href={`/projects/${r.id}`}>{r.ten_da ?? r.code}</Link>,
              },
              { ten: 'Khách', o: (r) => r.ten_khach_hang ?? '—' },
              { ten: 'Quản lý', o: (r) => r.ten_quan_ly ?? '—' },
              { ten: 'Hạn', o: (r) => ngay(r.han_hoan_thanh) },
              {
                ten: 'Hạn cam kết',
                o: (r) => <CamKet p={r} />,
              },
              { ten: 'Doanh thu', so: true, o: (r) => tien(r.gia_tri) },
              {
                ten: 'Trạng thái',
                o: (r) => <TrangThai ma={r.trang_thai} nhan={nhan('TT_DA', r.trang_thai)} />,
              },
              {
                ten: 'Tiến độ',
                o: (r) => (
                  <>
                    {r.viec_xong}/{r.so_viec} việc ({r.tien_do}%)
                    {r.viec_qua_han ? <Nhan mau="xau">{r.viec_qua_han} quá hạn</Nhan> : null}
                  </>
                ),
              },
            ]}
          />
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}

export function ChiTietDuAn({ id }: { id: string }) {
  const coQuyen = useQuyen();
  const q = useQuery({
    queryKey: ['projects', id],
    queryFn: () => lay(api.GET('/v1/projects/{id}', { params: { path: { id } } })),
  });
  const viec = useDanhSach(['tasks', 'du_an', id], (cursor) =>
    // Không gửi `mo=false` thì máy chủ chỉ trả việc chưa đóng.
    lay(
      api.GET('/v1/tasks', {
        params: { query: { du_an_id: id, mo: 'false', limit: 200, cursor } },
      }),
    ),
  );
  const sinh = useGhi((version: number, khoa) =>
    lay(
      api.POST('/v1/projects/{id}:generate-tasks', {
        params: { path: { id }, header: { 'Idempotency-Key': khoa, 'If-Match': `"${version}"` } },
      }),
    ),
  );

  return (
    <Tai q={q}>
      {(p) => (
        <>
          <TieuDe
            ten={p.ten_da ?? p.code}
            phu={p.code}
            ve={{ href: '/projects', nhan: 'Danh sách dự án' }}
          >
            <NutHop nut="Sửa" ten="Sửa dự án">
              {(dong) => <FormSuaDuAn p={p} xong={dong} />}
            </NutHop>
            {p.duoc_sua && p.so_viec === 0 ? (
              <button
                type="button"
                disabled={sinh.isPending}
                onClick={() => sinh.mutate(p.version)}
              >
                Sinh việc theo mẫu
              </button>
            ) : null}
            {coQuyen('CV_SUA') && p.khach_hang_id ? (
              <NutHop nut="Thêm việc">
                {(dong) => <FormViec duAnId={p.id} khachHangId={p.khach_hang_id!} xong={dong} />}
              </NutHop>
            ) : null}
          </TieuDe>
          <LoiHop loi={sinh.error} />
          <BuocTrangThai loai="du_an" ma={p.trang_thai} />
          <SoChinh
            ds={[
              { ten: 'Tiến độ', gia_tri: `${p.tien_do}%` },
              { ten: 'Việc xong', gia_tri: `${p.viec_xong}/${p.so_viec}` },
              { ten: 'Hạn', gia_tri: ngay(p.han_hoan_thanh) },
            ]}
          />
          <div className="ct">
            <div className="ct-chinh">
              <The ten="Thông tin">
                <p>
                  <TrangThai ma={p.trang_thai} nhan={nhan('TT_DA', p.trang_thai)} />{' '}
                  <Nhan>
                    {p.viec_xong}/{p.so_viec} việc ({p.tien_do}%)
                  </Nhan>
                </p>
                <progress value={p.tien_do} max={100} aria-label="Tiến độ dự án" />
                <CacTruong>
                  <Truong ten="Khách hàng">
                    {p.khach_hang_id ? (
                      <Link href={`/customers/${p.khach_hang_id}`}>{p.ten_khach_hang}</Link>
                    ) : null}
                  </Truong>
                  <Truong ten="Loại">{p.loai_da}</Truong>
                  <Truong ten="Quản lý">{p.ten_quan_ly}</Truong>
                  <Truong ten="Thành viên">{p.ten_thanh_vien.join(', ')}</Truong>
                  <Truong ten="Bắt đầu">{ngay(p.ngay_bat_dau)}</Truong>
                  <Truong ten="Kết thúc">{ngay(p.ngay_ket_thuc)}</Truong>
                  {p.don_hang_id ? (
                    <Truong ten="Đơn hàng">
                      <Link href={`/orders/${p.don_hang_id}`}>Xem đơn hàng</Link>
                    </Truong>
                  ) : null}
                  <Truong ten="Ngày đủ hồ sơ">{ngay(p.ngay_nhan_hs)}</Truong>
                  <Truong ten="Phụ trách hồ sơ">{p.ten_phu_trach_hs}</Truong>
                  <Truong ten="Cam kết">
                    {p.ck_so ? `${p.ck_so} ${nhan('TG_DONVI', p.ck_don_vi).toLowerCase()}` : null}
                  </Truong>
                  <Truong ten="Nguồn cam kết">{p.ck_nguon}</Truong>
                  <Truong ten="Hạn cam kết">{p.han_cam_ket ? <CamKet p={p} /> : null}</Truong>
                  <Truong ten="Doanh thu">{tien(p.gia_tri)}</Truong>
                  <Truong ten="Lý do sửa doanh thu">{p.dt_ly_do}</Truong>
                  <Truong ten="Mô tả">{p.mo_ta}</Truong>
                  <Truong ten="Kết luận">{p.ket_luan}</Truong>
                </CacTruong>
              </The>
              <The ten="Công việc">
                <LoiHop loi={viec.error} />
                <BangViec rows={viec.rows} />
                <TaiThem q={viec} />
              </The>
              <TheKpiDuAn id={p.id} />
              <DongThoiGianDuAn rows={viec.rows} />
              <TraoDoi loai="du_an" id={p.id} />
            </div>
            {p.duoc_sua ? (
              <aside className="ct-phu">
                <DoiTrangThai p={p} />
              </aside>
            ) : null}
          </div>
        </>
      )}
    </Tai>
  );
}

function CamKet({ p }: { p: S['ProjectListItem'] | S['Project'] }) {
  if (!p.han_cam_ket) return <>—</>;
  const n = coNhanCamKet(p);
  return (
    <>
      {ngay(p.han_cam_ket)} {n ? <Nhan mau={n.mau}>{n.nhan}</Nhan> : null}
      {p.trang_thai === 'hoan_thanh' || p.trang_thai === 'huy' ? null : (
        <small className="mo"> {conLai(p.ck_con_lai)}</small>
      )}
    </>
  );
}

function DoiTrangThai({ p }: { p: S['Project'] }) {
  const [tt, setTt] = useState('');
  const [boQua, setBoQua] = useState(false);
  const m = useGhi(
    (v: { version: number; body: S['ProjectStatus'] }, khoa) =>
      lay(
        api.POST('/v1/projects/{id}:move-status', {
          params: {
            path: { id: p.id },
            header: { 'Idempotency-Key': khoa, 'If-Match': `"${v.version}"` },
          },
          body: v.body,
        }),
      ),
    () => setTt(''),
  );
  return (
    <The ten="Đổi trạng thái dự án">
      <Form
        nut="Cập nhật trạng thái"
        dangGui={m.isPending}
        loi={m.error}
        onGui={() =>
          m.mutate({
            version: p.version,
            body: { trang_thai: tt as TtDa, bo_qua_viec_mo: boQua },
          })
        }
      >
        <OChon
          ten="Trạng thái mới"
          required
          trong="— Chọn —"
          luaChon={luaChon('TT_DA').filter((l) => l.ma !== p.trang_thai)}
          value={tt}
          onChange={(e) => setTt(e.target.value)}
        />
        {tt === 'hoan_thanh' && p.viec_xong < p.so_viec ? (
          <label className="rong">
            <input type="checkbox" checked={boQua} onChange={(e) => setBoQua(e.target.checked)} />
            Vẫn hoàn thành dù còn việc đang mở
          </label>
        ) : null}
      </Form>
    </The>
  );
}
