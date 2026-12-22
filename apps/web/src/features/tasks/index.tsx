'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ChonKhach, ChonNhanVien } from '../../components/chon';
import { NutXuat } from '../../components/nut-xuat';
import { DsTep, PhienBan } from '../../components/tep';
import { TraoDoi } from '../../components/trao-doi';
import {
  CacTruong,
  Form,
  LoiHop,
  Nhan,
  NutHop,
  O,
  OChon,
  Tai,
  TaiThem,
  The,
  TieuDe,
  TrangThai,
  Truong,
  LocNhanh,
  ThanhLoc,
  SoChinh,
} from '../../components/ui';
import { BuocTrangThai } from '../../components/buoc-trang-thai';
import { api, lay } from '../../lib/api';
import { luaChon, ngay, nhan, thoiDiem } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useQuyen, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { CanhBaoLamThay, TheDuyet, VungLamThay } from '../bang-viec/duyet';
import { layHetTrang, tenTepXuat } from '../../lib/xuat';
import { EmailKhach } from '../email-khach/trong-viec';
import { BangViec } from './bang';
import { FormChuyenGiao } from './chuyen-giao';
import { KanbanViec } from './kanban';
import { FormViec } from './form';
import { FormSuaViec } from './form-sua';
import { bangXuatViec } from './xuat';

/** Trạng thái khách do Tổng quan truyền sang; giá trị lạ bỏ qua. */
const docKhachTt = (v: string | null) =>
  v === 'dang_hop_tac' || v === 'tam_dung' || v === 'tat_ca' ? v : undefined;

type TtCv = S['TaskStatus']['trang_thai'];
const TT_THEO_LOC: Record<string, TtCv | undefined> = {
  cho_duyet: 'cho_duyet',
  xong: 'hoan_thanh',
};

export function DanhSachViec() {
  const router = useRouter();
  const sp = useSearchParams();
  const coQuyen = useQuyen();
  const [cuaToi, setCuaToi] = useState(sp.get('cua_toi') !== 'false');
  // Thẻ Tổng quan mở màn này kèm bộ lọc của API (`khach_tt`, `han_tu`, `han_den`, `qua_han`, `nguoi_thuc_hien`).
  const khachTt = docKhachTt(sp.get('khach_tt'));
  const hanTu = sp.get('han_tu') ?? undefined;
  const hanDen = sp.get('han_den') ?? undefined;
  const [loc, setLoc] = useState(
    sp.get('loc') ??
      (sp.get('qua_han') === 'true' ? 'qua_han' : hanTu || hanDen ? 'han_khoang' : 'mo'),
  );
  const [xem, setXem] = useState(sp.get('xem') === 'kanban' ? 'kanban' : 'ds');
  const [tt, setTt] = useState('');
  const [tim, setTim] = useState('');
  const q = useTre(tim.trim());
  const [nguoi, setNguoi] = useState(sp.get('nguoi_thuc_hien') ?? '');
  const [khach, setKhach] = useState('');
  // Màn hình và nút xuất Excel dùng chung lệnh gọi này nên cùng bộ lọc, cùng quyền.
  const tai = (cursor?: string) =>
    lay(
      api.GET('/v1/tasks', {
        params: {
          query: {
            cua_toi: cuaToi ? 'true' : undefined,
            // Không gửi gì thì máy chủ chỉ trả việc chưa đóng.
            mo: tt ? undefined : loc === 'mo' ? 'true' : loc === 'tat_ca' ? 'false' : undefined,
            qua_han: loc === 'qua_han' ? 'true' : undefined,
            han: loc === 'hom_nay' || loc === '7_ngay' ? loc : undefined,
            han_tu: loc === 'han_khoang' ? hanTu : undefined,
            han_den: loc === 'han_khoang' ? hanDen : undefined,
            khach_tt: khachTt,
            q: q || undefined,
            nguoi_thuc_hien: nguoi || undefined,
            khach_hang_id: khach || undefined,
            trang_thai: (tt || TT_THEO_LOC[loc] || undefined) as TtCv | undefined,
            limit: xem === 'kanban' ? 200 : undefined,
            cursor,
          },
        },
      }),
    );
  const ds = useDanhSach(
    ['tasks', cuaToi, loc, tt, q, nguoi, khach, xem, khachTt, hanTu, hanDen],
    tai,
  );
  return (
    <>
      <TieuDe ten="Công việc">
        <NutXuat
          dung={async () => ({
            tep: tenTepXuat('cong-viec'),
            trang: [bangXuatViec(await layHetTrang(tai))],
          })}
        />
        {coQuyen('CV_SUA') ? (
          <Link className="nut" href="/tasks/emails">
            Gửi email hàng loạt
          </Link>
        ) : null}
        {coQuyen('CV_GIAO') ? (
          <NutHop nut="Chuyển giao" ten="Chuyển giao công việc">
            {() => <FormChuyenGiao />}
          </NutHop>
        ) : null}
        {coQuyen('CV_SUA') ? (
          <NutHop nut="Thêm việc" chinh>
            {(dong) => (
              <FormViec
                xong={(v) => {
                  dong();
                  router.push(`/tasks/${v.id}`);
                }}
              />
            )}
          </NutHop>
        ) : null}
      </TieuDe>
      <LocNhanh
        ten="Kiểu xem"
        tatCa={false}
        luaChon={[
          { ma: 'ds', nhan: 'Danh sách' },
          { ma: 'kanban', nhan: 'Kanban' },
        ]}
        value={xem}
        doi={(v) => {
          setXem(v);
          router.replace(v === 'kanban' ? '/tasks?xem=kanban' : '/tasks', { scroll: false });
        }}
      />
      <LocNhanh
        ten="Hiển thị"
        tatCa={false}
        luaChon={[
          { ma: 'mo', nhan: 'Đang mở' },
          { ma: 'hom_nay', nhan: 'Hạn hôm nay' },
          { ma: '7_ngay', nhan: 'Hạn 7 ngày tới' },
          { ma: 'qua_han', nhan: 'Quá hạn' },
          ...(hanTu || hanDen ? [{ ma: 'han_khoang', nhan: 'Hạn trong khoảng' }] : []),
          { ma: 'cho_duyet', nhan: 'Chờ duyệt' },
          { ma: 'xong', nhan: 'Đã xong' },
          { ma: 'tat_ca', nhan: 'Tất cả' },
        ]}
        value={loc}
        doi={setLoc}
      />
      <ThanhLoc
        dang={[tt, nguoi, khach].filter(Boolean).length}
        tim={
          <O
            ten="Tìm việc"
            type="search"
            placeholder="Mã hoặc tiêu đề"
            value={tim}
            onChange={(e) => setTim(e.target.value)}
          />
        }
      >
        <OChon
          ten="Trạng thái"
          trong="Tất cả"
          luaChon={luaChon('TT_CV')}
          value={tt}
          onChange={(e) => setTt(e.target.value)}
        />
        <ChonNhanVien
          ten="Người thực hiện"
          trong="Tất cả"
          giaTri={nguoi}
          doi={(v) => {
            setNguoi(v);
            // Chọn người khác mà còn lọc "của tôi" thì danh sách luôn rỗng.
            if (v) setCuaToi(false);
          }}
        />
        <ChonKhach giaTri={khach} doi={setKhach} />
        <label>
          <input
            type="checkbox"
            checked={cuaToi}
            onChange={(e) => {
              setCuaToi(e.target.checked);
              if (e.target.checked) setNguoi('');
            }}
          />
          Việc của tôi
        </label>
      </ThanhLoc>
      <The>
        <LoiHop loi={ds.error} />
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : xem === 'kanban' ? (
          <KanbanViec rows={ds.rows} />
        ) : (
          <BangViec rows={ds.rows} />
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}

export function ChiTietViec({ id }: { id: string }) {
  const coQuyen = useQuyen();
  const q = useQuery({
    queryKey: ['tasks', id],
    queryFn: () => lay(api.GET('/v1/tasks/{id}', { params: { path: { id } } })),
  });
  const tick = useGhi((v: { itemId: string; xong: boolean }, khoa) =>
    lay(
      api.POST('/v1/tasks/{id}/checklist/{itemId}:check', {
        params: { path: { id, itemId: v.itemId }, header: { 'Idempotency-Key': khoa } },
        body: { xong: v.xong },
      }),
    ),
  );

  return (
    <Tai q={q}>
      {(v) => (
        <>
          <TieuDe
            ten={v.tieu_de ?? v.code}
            phu={v.code}
            ve={{ href: '/tasks', nhan: 'Danh sách công việc' }}
          >
            {coQuyen('CV_SUA') ? (
              <NutHop nut="Sửa" ten="Sửa công việc">
                {(dong) => <FormSuaViec t={v} xong={dong} />}
              </NutHop>
            ) : null}
            {v.du_an_id ? (
              <Link className="nut" href={`/projects/${v.du_an_id}`}>
                Về dự án
              </Link>
            ) : null}
          </TieuDe>
          {v.bi_khoa ? (
            <p className="bao canh" role="status">
              Chưa làm được: bước trước chưa hoàn thành.
            </p>
          ) : null}
          <BuocTrangThai loai="cong_viec" ma={v.trang_thai} />
          <SoChinh
            ds={[
              { ten: 'Hạn', gia_tri: ngay(v.han_xu_ly), mau: v.qua_han ? 'xau' : undefined },
              { ten: 'Ưu tiên', gia_tri: nhan('UU_TIEN', v.uu_tien) },
              {
                ten: 'Đầu mục xong',
                gia_tri: `${v.checklist.filter((c) => c.xong).length}/${v.checklist.length}`,
              },
            ]}
          />
          <div className="ct">
            <div className="ct-chinh">
              <The ten="Thông tin">
                <p>
                  <TrangThai ma={v.trang_thai} nhan={nhan('TT_CV', v.trang_thai)} />{' '}
                  {v.qua_han ? <Nhan mau="xau">Quá hạn</Nhan> : null}
                </p>
                <CacTruong>
                  <Truong ten="Khách hàng">
                    {v.khach_hang_id ? (
                      <Link href={`/customers/${v.khach_hang_id}`}>{v.ten_khach_hang}</Link>
                    ) : null}
                  </Truong>
                  <Truong ten="Người thực hiện">{v.ten_nguoi_thuc_hien}</Truong>
                  <Truong ten="Người giao">{v.ten_nguoi_giao}</Truong>
                  <Truong ten="Giám sát">{v.ten_nguoi_giam_sat}</Truong>
                  <Truong ten="Phối hợp">{v.ten_nguoi_phoi_hop.join(', ')}</Truong>
                  <Truong ten="Danh mục">{v.danh_muc}</Truong>
                  <Truong ten="Loại">{v.loai ? nhan('LOAI_CV', v.loai) : null}</Truong>
                  <Truong ten="Kỳ">{v.ky}</Truong>
                  <Truong ten="Ngày tạo">{ngay(v.ngay_tao)}</Truong>
                  <Truong ten="Bắt đầu">{ngay(v.bat_dau)}</Truong>
                  <Truong ten="Mẫu việc">{v.mau_cong_viec_code}</Truong>
                  <Truong ten="Phiếu báo cáo">
                    {v.phieu_bao_cao ? (
                      <Link href={`/reports/${v.phieu_bao_cao.id}`}>
                        {v.phieu_bao_cao.code} · {v.phieu_bao_cao.loai_bc} {v.phieu_bao_cao.ky}
                      </Link>
                    ) : null}
                  </Truong>
                  <Truong ten="Hoàn thành">{ngay(v.ngay_hoan_thanh)}</Truong>
                  <Truong ten="File đính kèm">
                    {v.file_dinh_kem ? (
                      <>
                        <DsTep loai="cong_viec" doiTuongId={v.id} ds={[v.file_dinh_kem]} />
                        <PhienBan
                          ten="File đính kèm"
                          loai="cong_viec"
                          doiTuongId={v.id}
                          dangDung={[v.file_dinh_kem]}
                        />
                      </>
                    ) : null}
                  </Truong>
                  <Truong ten="Ghi chú">{v.ghi_chu}</Truong>
                </CacTruong>
              </The>
              <VungLamThay v={v}>
                {(lamThay) => (
                  <>
                    <CanhBaoLamThay lamThay={lamThay} />
                    {v.checklist.length ? (
                      <The ten="Đầu mục kiểm tra">
                        <LoiHop loi={tick.error} />
                        <ul className="ds">
                          {v.checklist.map((c) => (
                            <li key={c.id}>
                              <label>
                                <input
                                  type="checkbox"
                                  checked={c.xong}
                                  disabled={
                                    tick.isPending ||
                                    !coQuyen('CV_SUA') ||
                                    lamThay.khoaTick ||
                                    lamThay.khoaChoDuyet
                                  }
                                  onChange={(e) =>
                                    tick.mutate({ itemId: c.id, xong: e.target.checked })
                                  }
                                />
                                {c.noi_dung}
                              </label>
                              {c.xong ? (
                                <small className="mo">
                                  {' '}
                                  {c.ten_nguoi_tick} · {thoiDiem(c.luc)}
                                </small>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </The>
                    ) : null}
                    <TheDuyet v={v} lamThay={lamThay} />
                  </>
                )}
              </VungLamThay>
              {v.buoc_truoc.length || v.buoc_sau.length ? (
                <The ten="Các bước liên quan">
                  {(
                    [
                      ['Bước trước', v.buoc_truoc],
                      ['Bước sau', v.buoc_sau],
                    ] as const
                  ).map(([ten, ds]) =>
                    ds.length ? (
                      <div key={ten}>
                        <h3>{ten}</h3>
                        <ul>
                          {ds.map((b) => (
                            <li key={b.id}>
                              <Link href={`/tasks/${b.id}`}>{b.tieu_de ?? b.code}</Link> ·{' '}
                              {nhan('TT_CV', b.trang_thai)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null,
                  )}
                </The>
              ) : null}
              {coQuyen('CV_SUA') && v.khach_hang_id ? <EmailKhach key={v.id} id={v.id} /> : null}
              <TraoDoi loai="cong_viec" id={v.id} />
            </div>
            {coQuyen('CV_SUA') ? (
              <aside className="ct-phu">
                <DoiTrangThai v={v} />
              </aside>
            ) : null}
          </div>
        </>
      )}
    </Tai>
  );
}

function DoiTrangThai({ v }: { v: S['Task'] }) {
  const [tt, setTt] = useState('');
  const m = useGhi(
    (x: { version: number; trang_thai: TtCv }, khoa) =>
      lay(
        api.POST('/v1/tasks/{id}:move-status', {
          params: {
            path: { id: v.id },
            header: { 'Idempotency-Key': khoa, 'If-Match': `"${x.version}"` },
          },
          body: { trang_thai: x.trang_thai },
        }),
      ),
    () => setTt(''),
  );
  return (
    <The ten="Đổi trạng thái việc">
      <Form
        nut="Cập nhật trạng thái"
        dangGui={m.isPending}
        loi={m.error}
        onGui={() => m.mutate({ version: v.version, trang_thai: tt as TtCv })}
      >
        <OChon
          ten="Trạng thái mới"
          required
          trong="— Chọn —"
          luaChon={luaChon('TT_CV').filter((l) => l.ma !== v.trang_thai)}
          value={tt}
          onChange={(e) => setTt(e.target.value)}
        />
      </Form>
    </The>
  );
}
