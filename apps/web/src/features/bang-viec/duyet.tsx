'use client';

/**
 * Duyệt một việc: checklist, đối chiếu tài khoản, gửi duyệt, xác nhận, trả lại, lịch sử.
 * Nút theo cờ API (`can_xac_nhan`, `duoc_xac_nhan`, `da_khoa_so`); luật nghiệp vụ không kiểm lại ở đây,
 * API từ chối thì hiện đúng câu lỗi trả về.
 */
import { ENUM_VIEC_DINH_KY } from '@dnl/domain';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import {
  Bang,
  CacTruong,
  Form,
  HopThoai,
  LoiHop,
  Nhan,
  OVan,
  Tai,
  The,
  ThongBaoTot,
  TrangThai,
  Truong,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { ngay, nhan, thoiDiem } from '../../lib/dinh-dang';
import { useGhi, useMe, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { OTick } from '../viec-dinh-ky/chung';
import { tenHanhDong, tenKy } from './quy-tac';

function useDuyet(id: string) {
  return useQuery({
    queryKey: ['tasks', id, 'review'],
    queryFn: () => lay(api.GET('/v1/tasks/{id}/review', { params: { path: { id } } })),
  });
}

function useViec(id: string) {
  return useQuery({
    queryKey: ['tasks', id],
    queryFn: () => lay(api.GET('/v1/tasks/{id}', { params: { path: { id } } })),
  });
}

/** Giờ Việt Nam `yyyy-MM-dd HH:mm…` → `dd/MM/yyyy HH:mm`. */
const gio = (v: string | null) => (v ? `${ngay(v)} ${v.slice(11, 16)}`.trim() : '—');

const tenBaoCao = (ma: string | null) =>
  ma ? (ENUM_VIEC_DINH_KY.TT_BC.nhan_cua_ma[ma] ?? ma) : '—';

function bat<T>(ds: T[], x: T, chon: boolean): T[] {
  return chon ? [...ds, x] : ds.filter((y) => y !== x);
}

const HAU_QUA_LAM_THAY =
  'bạn được tính là người đã làm việc này và sẽ không xác nhận được nó nữa, kể cả sau khi trả lại.';

/**
 * Người có quyền duyệt mà không phải người thực hiện: tick hay gửi thay là mất quyền xác nhận việc này,
 * nên ô tick khóa cho tới khi họ chọn làm thay.
 */
function useLamThay(v: S['Task']) {
  const me = useMe();
  const coQuyen = useQuyen();
  const d = useDuyet(v.id);
  const [dongY, setDongY] = useState(false);
  const nguoiKhac = v.nguoi_thuc_hien !== me.id && coQuyen('CV_SUA', 'BV_DUYET');
  const tt = d.data?.trang_thai ?? '';
  const can =
    nguoiKhac && !!d.data?.can_xac_nhan && !['cho_duyet', 'hoan_thanh', 'huy'].includes(tt);
  return {
    can,
    // Chưa tải xong trạng thái duyệt thì cũng chưa cho tick.
    khoaTick: (can && !dongY) || (nguoiKhac && d.isPending),
    // API không cho sửa checklist của việc cần xác nhận đang chờ duyệt.
    khoaChoDuyet: !!d.data?.can_xac_nhan && tt === 'cho_duyet',
    dongY: () => setDongY(true),
  };
}

type LamThay = ReturnType<typeof useLamThay>;

/** Một lần đồng ý làm thay dùng chung cho checklist, đối chiếu và nút gửi bên trong. */
export function VungLamThay({
  v,
  children,
}: {
  v: S['Task'];
  children: (lamThay: LamThay) => ReactNode;
}) {
  return children(useLamThay(v));
}

export function CanhBaoLamThay({ lamThay }: { lamThay: LamThay }) {
  if (!lamThay.can) return null;
  return (
    <div className="bao loi" role="note" aria-label="Cảnh báo làm thay">
      <p>Bạn không phải người thực hiện. Nếu tick hoặc gửi duyệt thay, {HAU_QUA_LAM_THAY}</p>
      {lamThay.khoaTick ? (
        <button type="button" onClick={lamThay.dongY}>
          Tôi vẫn tick thay
        </button>
      ) : null}
    </div>
  );
}

function Checklist({ v, khoa: daKhoa }: { v: S['Task']; khoa: boolean }) {
  const coQuyen = useQuyen();
  const tick = useGhi((x: { itemId: string; xong: boolean }, khoa) =>
    lay(
      api.POST('/v1/tasks/{id}/checklist/{itemId}:check', {
        params: { path: { id: v.id, itemId: x.itemId }, header: { 'Idempotency-Key': khoa } },
        body: { xong: x.xong },
      }),
    ),
  );
  if (!v.checklist.length) return null;
  return (
    <fieldset className="rong">
      <legend>Đầu mục kiểm tra</legend>
      <LoiHop loi={tick.error} />
      {v.checklist.map((c) => (
        <div key={c.id}>
          <OTick
            ten={c.noi_dung}
            chon={c.xong}
            disabled={tick.isPending || daKhoa || !coQuyen('CV_SUA')}
            doi={(xong) => tick.mutate({ itemId: c.id, xong })}
          />
          {c.xong ? (
            <small className="mo">
              {c.ten_nguoi_tick} · {thoiDiem(c.luc)}
            </small>
          ) : null}
        </div>
      ))}
    </fieldset>
  );
}

function DoiChieu({ d, khoa: daKhoa }: { d: S['TaskReview']; khoa: boolean }) {
  const coQuyen = useQuyen();
  const tick = useGhi((x: S['TaskReconcile'], khoa) =>
    lay(
      api.POST('/v1/tasks/{id}:reconcile', {
        params: { path: { id: d.id }, header: { 'Idempotency-Key': khoa } },
        body: x,
      }),
    ),
  );
  if (!d.la_viec_nhap_lieu) return null;
  return (
    <fieldset className="rong">
      <legend>Đối chiếu tài khoản</legend>
      <LoiHop loi={tick.error} />
      {d.doi_chieu.length ? (
        d.doi_chieu.map((t) => (
          <div key={t.tai_khoan}>
            <OTick
              ten={`TK ${t.tai_khoan}`}
              chon={t.xong}
              disabled={tick.isPending || daKhoa || !coQuyen('CV_SUA')}
              doi={(xong) => tick.mutate({ tai_khoan: t.tai_khoan, xong })}
            />
            {t.xong ? (
              <small className="mo">
                {t.ten_nguoi} · {gio(t.luc)}
              </small>
            ) : null}
          </div>
        ))
      ) : (
        <p className="mo">Khách này chưa khai tài khoản cần đối chiếu.</p>
      )}
    </fieldset>
  );
}

function FormXacNhan({ d, xong }: { d: S['TaskReview']; xong: () => void }) {
  const [muc, setMuc] = useState<number[]>([]);
  const [ghiChu, setGhiChu] = useState('');
  const m = useGhi((x: { version: number; body: S['TaskConfirm'] }, khoa) =>
    lay(
      api.POST('/v1/tasks/{id}:confirm', {
        params: {
          path: { id: d.id },
          header: { 'Idempotency-Key': khoa, 'If-Match': khop(x.version) },
        },
        body: x.body,
      }),
    ),
  );
  return (
    <Form
      nut="Xác nhận hoàn thành"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() =>
        m.mutate(
          { version: d.version, body: { muc, ghi_chu: ghiChu.trim() || undefined } },
          { onSuccess: xong },
        )
      }
      phu={
        <button type="button" onClick={xong}>
          Thôi
        </button>
      }
    >
      <fieldset className="rong">
        <legend>Mục đã kiểm tra</legend>
        {d.muc_kiem_tra.map((ten, i) => (
          <OTick
            key={ten}
            ten={ten}
            chon={muc.includes(i)}
            doi={(c) => setMuc((x) => bat(x, i, c))}
          />
        ))}
      </fieldset>
      <OVan
        ten="Ghi chú"
        maxLength={500}
        value={ghiChu}
        onChange={(e) => setGhiChu(e.target.value)}
      />
    </Form>
  );
}

function FormTraLai({
  d,
  buocCua,
  xong,
}: {
  d: S['TaskReview'];
  buocCua: S['Task']['checklist'];
  xong: () => void;
}) {
  const [lyDo, setLyDo] = useState('');
  const [buoc, setBuoc] = useState<number[]>([]);
  const [tk, setTk] = useState<string[]>([]);
  const m = useGhi((x: { version: number; body: S['TaskReturn'] }, khoa) =>
    lay(
      api.POST('/v1/tasks/{id}:return', {
        params: {
          path: { id: d.id },
          header: { 'Idempotency-Key': khoa, 'If-Match': khop(x.version) },
        },
        body: x.body,
      }),
    ),
  );
  return (
    <Form
      nut="Trả lại việc"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() =>
        m.mutate(
          { version: d.version, body: { ly_do: lyDo.trim(), buoc, tai_khoan: tk } },
          { onSuccess: xong },
        )
      }
      phu={
        <button type="button" onClick={xong}>
          Thôi
        </button>
      }
    >
      <OVan
        ten="Lý do trả lại"
        required
        maxLength={500}
        value={lyDo}
        onChange={(e) => setLyDo(e.target.value)}
      />
      {buocCua.length ? (
        <fieldset className="rong">
          <legend>Bước làm sai (sẽ bỏ tick)</legend>
          {buocCua.map((c, i) => (
            <OTick
              key={c.id}
              ten={c.noi_dung}
              chon={buoc.includes(i)}
              doi={(x) => setBuoc((a) => bat(a, i, x))}
            />
          ))}
        </fieldset>
      ) : null}
      {d.doi_chieu.length ? (
        <fieldset className="rong">
          <legend>Tài khoản đối chiếu sai (sẽ bỏ tick)</legend>
          {d.doi_chieu.map((t) => (
            <OTick
              key={t.tai_khoan}
              ten={`TK ${t.tai_khoan}`}
              chon={tk.includes(t.tai_khoan)}
              doi={(x) => setTk((a) => bat(a, t.tai_khoan, x))}
            />
          ))}
        </fieldset>
      ) : null}
    </Form>
  );
}

function ThaoTac({ d, v, lamThay }: { d: S['TaskReview']; v: S['Task']; lamThay: boolean }) {
  const coQuyen = useQuyen();
  const [form, setForm] = useState<'xac_nhan' | 'tra_lai' | null>(null);
  const [hoiThay, setHoiThay] = useState(false);
  const gui = useGhi((x: { version: number }, khoa) =>
    lay(
      api.POST('/v1/tasks/{id}:submit', {
        params: {
          path: { id: d.id },
          header: { 'Idempotency-Key': khoa, 'If-Match': khop(x.version) },
        },
      }),
    ),
  );
  if (!d.can_xac_nhan) {
    return <p className="mo">Việc này không cần quản lý xác nhận.</p>;
  }
  const choDuyet = d.trang_thai === 'cho_duyet';
  const dong = d.trang_thai === 'hoan_thanh' || d.trang_thai === 'huy';
  return (
    <>
      {gui.isSuccess && choDuyet ? <ThongBaoTot>Đã gửi duyệt.</ThongBaoTot> : null}
      <LoiHop loi={gui.error} />
      {choDuyet && !d.duoc_xac_nhan ? (
        <p className="mo" role="note">
          Đang chờ {d.ten_nguoi_duyet_mac_dinh ?? 'quản lý'} xác nhận.
        </p>
      ) : null}
      {!choDuyet && !dong && coQuyen('CV_SUA') && !hoiThay ? (
        <div className="nhom-nut">
          <button
            type="button"
            className={lamThay ? undefined : 'chinh'}
            disabled={gui.isPending}
            onClick={() => (lamThay ? setHoiThay(true) : gui.mutate({ version: d.version }))}
          >
            {gui.isPending ? 'Đang gửi…' : lamThay ? 'Gửi duyệt thay' : 'Gửi duyệt'}
          </button>
        </div>
      ) : null}
      {!choDuyet && !dong && hoiThay ? (
        <div className="bao loi" role="group" aria-label="Xác nhận gửi duyệt thay">
          <p>
            Gửi duyệt thay {v.ten_nguoi_thuc_hien ?? 'người thực hiện'}? Sau khi gửi,{' '}
            {HAU_QUA_LAM_THAY}
          </p>
          <div className="nhom-nut">
            <button
              type="button"
              className="nguy-hiem"
              onClick={() => {
                setHoiThay(false);
                gui.mutate({ version: d.version });
              }}
            >
              Vẫn gửi thay
            </button>
            <button type="button" onClick={() => setHoiThay(false)}>
              Thôi
            </button>
          </div>
        </div>
      ) : null}
      {d.duoc_xac_nhan && !form ? (
        <div className="nhom-nut">
          <button type="button" className="chinh" onClick={() => setForm('xac_nhan')}>
            Xác nhận
          </button>
          <button type="button" className="nguy-hiem" onClick={() => setForm('tra_lai')}>
            Trả lại
          </button>
        </div>
      ) : null}
      {d.duoc_xac_nhan && form === 'xac_nhan' ? (
        <FormXacNhan d={d} xong={() => setForm(null)} />
      ) : null}
      {d.duoc_xac_nhan && form === 'tra_lai' ? (
        <FormTraLai d={d} buocCua={v.checklist} xong={() => setForm(null)} />
      ) : null}
    </>
  );
}

/** `gonLai`: trang chi tiết việc đã có checklist và thông tin việc, chỉ thêm phần duyệt. */
function NoiDungDuyet({
  d,
  v,
  lamThay,
  gonLai,
}: {
  d: S['TaskReview'];
  v: S['Task'];
  lamThay: LamThay;
  gonLai?: boolean;
}) {
  // Cùng điều kiện API từ chối: checklist khi việc cần xác nhận đang chờ duyệt; đối chiếu cả khi đã xong.
  const choDuyet = d.trang_thai === 'cho_duyet';
  return (
    <div className="noi-dung-duyet">
      {gonLai ? null : (
        <p>
          <strong>{v.tieu_de ?? v.code}</strong>
          <br />
          <span className="mo">
            {v.code} · {v.ten_khach_hang ?? 'Không gắn khách'} · {v.ten_nguoi_thuc_hien}
          </span>
        </p>
      )}
      <p>
        <TrangThai ma={d.trang_thai} nhan={nhan('TT_CV', d.trang_thai)} />{' '}
        {d.da_khoa_so && d.ky_nhap_lieu ? (
          <Nhan mau="tot">Đã khóa sổ {tenKy(d.ky_nhap_lieu)}</Nhan>
        ) : null}
      </p>
      <CacTruong>
        <Truong ten="Hạn xử lý">{ngay(v.han_xu_ly)}</Truong>
        <Truong ten="Gửi duyệt lúc">{gio(d.ngay_gui_duyet)}</Truong>
        <Truong ten="Hạn duyệt">{ngay(d.han_duyet)}</Truong>
        <Truong ten="Người duyệt">{d.ten_nguoi_duyet_mac_dinh}</Truong>
        <Truong ten="Số lần trả lại">{d.so_lan_tra_lai}</Truong>
        {d.bao_cao ? (
          <Truong ten="Phiếu báo cáo">
            {d.bao_cao.code} · {tenBaoCao(d.bao_cao.trang_thai)}
          </Truong>
        ) : null}
      </CacTruong>
      {gonLai ? null : <CanhBaoLamThay lamThay={lamThay} />}
      {gonLai ? null : (
        <Checklist v={v} khoa={d.da_khoa_so || (d.can_xac_nhan && choDuyet) || lamThay.khoaTick} />
      )}
      <DoiChieu
        d={d}
        khoa={d.da_khoa_so || choDuyet || d.trang_thai === 'hoan_thanh' || lamThay.khoaTick}
      />
      <ThaoTac d={d} v={v} lamThay={lamThay.can} />
      {d.lich_su.length ? (
        <>
          <h3>Lịch sử duyệt</h3>
          <Bang
            moTa="Lịch sử duyệt"
            rows={d.lich_su.map((e, i) => ({ ...e, id: `${i}` })).reverse()}
            cot={[
              { ten: 'Lúc', o: (e) => gio(e.luc) },
              { ten: 'Người', o: (e) => e.ten_nguoi ?? '—' },
              { ten: 'Hành động', o: (e) => tenHanhDong(e.hanh_dong) },
              { ten: 'Ghi chú', o: (e) => e.ly_do ?? '' },
            ]}
          />
        </>
      ) : null}
    </div>
  );
}

function ChiTietDuyet({ id }: { id: string }) {
  const d = useDuyet(id);
  const v = useViec(id);
  return (
    <Tai q={d}>
      {(dd) => (
        <Tai q={v}>
          {(vv) => (
            <>
              <VungLamThay v={vv}>
                {(lamThay) => <NoiDungDuyet d={dd} v={vv} lamThay={lamThay} />}
              </VungLamThay>
              <p>
                <Link href={`/tasks/${id}`}>Mở trang công việc</Link>
              </p>
            </>
          )}
        </Tai>
      )}
    </Tai>
  );
}

export function HopDuyet({ viecId, dong }: { viecId: string | null; dong: () => void }) {
  return (
    <HopThoai ten="Duyệt việc" mo={!!viecId} dong={dong}>
      {viecId ? <ChiTietDuyet key={viecId} id={viecId} /> : null}
    </HopThoai>
  );
}

/** Thẻ trên trang chi tiết việc (thông báo "Chờ bạn duyệt" dẫn vào đây). */
export function TheDuyet({ v, lamThay }: { v: S['Task']; lamThay: LamThay }) {
  const d = useDuyet(v.id);
  if (!d.data) return <LoiHop loi={d.error} />;
  if (!d.data.can_xac_nhan && !d.data.la_viec_nhap_lieu) return null;
  return (
    <The ten="Duyệt việc">
      <NoiDungDuyet d={d.data} v={v} lamThay={lamThay} gonLai />
    </The>
  );
}
