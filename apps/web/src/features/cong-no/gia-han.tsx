'use client';

/** Đề nghị gia hạn thanh toán: lập từ khách 360, danh sách, duyệt, từ chối, hủy. */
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
  O,
  OVan,
  Tai,
  TaiThem,
  The,
  TieuDe,
  Truong,
  LocNhanh,
  SoChinh,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { homNay, luaChon, ngay, nhan, thoiDiem, tien } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useMe, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { TabCongNo, useTenNhanVien } from './chung';
import { MAU_GIA_HAN } from './quy-tac-van-hanh';

type DeNghi = S['PaymentExtension'];

const NhanGiaHan = ({ tt }: { tt: DeNghi['trang_thai'] }) => (
  <Nhan mau={MAU_GIA_HAN[tt]}>{nhan('TT_GH', tt)}</Nhan>
);

export function FormGiaHan({
  khachId,
  dong,
}: {
  khachId: string;
  dong: Pick<S['Receivable'], 'id' | 'code' | 'ky' | 'ma_dv' | 'con_lai' | 'han_hieu_luc'>[];
}) {
  const router = useRouter();
  const [chon, setChon] = useState(() => new Set<string>());
  const [hanMoi, setHanMoi] = useState('');
  const [thoaThuan, setThoaThuan] = useState('');
  const m = useGhi(
    (body: S['PaymentExtensionCreate'], khoa) =>
      lay(
        api.POST('/v1/payment-extensions', {
          params: { header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    (g) => router.push(`/payment-extensions/${g.id}`),
  );
  return (
    <Form
      nut="Gửi đề nghị"
      dangGui={m.isPending}
      voHieu={chon.size === 0 || !hanMoi || !thoaThuan.trim()}
      loi={m.error}
      onGui={() =>
        m.mutate({
          khach_hang_id: khachId,
          cong_no_ids: [...chon],
          han_moi: hanMoi,
          thoa_thuan: thoaThuan.trim(),
        })
      }
    >
      <fieldset className="rong">
        <legend>Khoản xin gia hạn</legend>
        {dong.map((d) => (
          <label key={d.id} style={{ display: 'block' }}>
            <input
              type="checkbox"
              checked={chon.has(d.id)}
              onChange={(e) =>
                setChon((c) => {
                  const n = new Set(c);
                  if (e.target.checked) n.add(d.id);
                  else n.delete(d.id);
                  return n;
                })
              }
            />{' '}
            {d.code} · {d.ma_dv ?? '—'} · kỳ {d.ky} · còn {tien(d.con_lai)} · hạn{' '}
            {ngay(d.han_hieu_luc)}
          </label>
        ))}
      </fieldset>
      <O
        ten="Hạn mới"
        type="date"
        required
        min={homNay()}
        value={hanMoi}
        onChange={(e) => setHanMoi(e.target.value)}
      />
      <OVan
        ten="Thỏa thuận với khách"
        required
        maxLength={2000}
        value={thoaThuan}
        onChange={(e) => setThoaThuan(e.target.value)}
      />
    </Form>
  );
}

export function DanhSachGiaHan() {
  const ten = useTenNhanVien();
  const [tt, setTt] = useState('');
  const ds = useDanhSach(['payment-extensions', tt], (cursor) =>
    lay(
      api.GET('/v1/payment-extensions', {
        params: {
          query: {
            trang_thai: (tt || undefined) as DeNghi['trang_thai'] | undefined,
            cursor,
          },
        },
      }),
    ),
  );
  return (
    <>
      <TieuDe ten="Gia hạn thanh toán" phu="Đề nghị lập từ thẻ Công nợ của từng khách." />
      <TabCongNo />
      <LocNhanh ten="Trạng thái" luaChon={luaChon('TT_GH')} value={tt} doi={setTt} />
      <The ten="Danh sách đề nghị">
        <LoiHop loi={ds.error} />
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách đề nghị gia hạn"
            rows={ds.rows}
            rong="Chưa có đề nghị."
            cot={[
              { ten: 'Mã', o: (r) => <Link href={`/payment-extensions/${r.id}`}>{r.code}</Link> },
              {
                ten: 'Khách',
                o: (r) => (
                  <Link href={`/customers/${r.khach_hang_id}`}>
                    {r.ten_khach_hang ?? r.ma_khach_hang}
                  </Link>
                ),
              },
              { ten: 'Số tiền', so: true, o: (r) => tien(r.so_tien) },
              { ten: 'Hạn mới', o: (r) => ngay(r.han_moi) },
              { ten: 'Cấp duyệt', o: (r) => nhan('CAP_DUYET_GH', r.cap_duyet) },
              { ten: 'Người đề nghị', o: (r) => ten(r.nguoi_de_nghi) },
              { ten: 'Trạng thái', o: (r) => <NhanGiaHan tt={r.trang_thai} /> },
            ]}
          />
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}

export function ChiTietGiaHan({ id }: { id: string }) {
  const me = useMe();
  const coQuyen = useQuyen();
  const ten = useTenNhanVien();
  const q = useQuery({
    queryKey: ['payment-extensions', id],
    queryFn: () => lay(api.GET('/v1/payment-extensions/{id}', { params: { path: { id } } })),
  });
  return (
    <Tai q={q}>
      {(d) => {
        const cho = d.trang_thai === 'cho_duyet';
        const cuaToi = d.nguoi_de_nghi === me.id;
        const duyet = cho && d.duoc_quyet_dinh && !cuaToi;
        return (
          <>
            <TieuDe
              ten={`Gia hạn ${d.code}`}
              phu={d.ten_khach_hang ?? undefined}
              ve={{ href: '/payment-extensions', nhan: 'Danh sách đề nghị' }}
            >
              {duyet ? (
                <>
                  <NutHop nut="Duyệt" ten="Duyệt gia hạn" chinh>
                    {(dong) => <FormQuyetDinh d={d} duyet xong={dong} />}
                  </NutHop>
                  <NutHop nut="Không duyệt" ten="Không duyệt gia hạn" nguyHiem>
                    {(dong) => <FormQuyetDinh d={d} duyet={false} xong={dong} />}
                  </NutHop>
                </>
              ) : null}
              {cho && (cuaToi || coQuyen('CN_DUYET')) ? (
                <NutHop nut="Hủy đề nghị">{(dong) => <FormHuy d={d} xong={dong} />}</NutHop>
              ) : null}
            </TieuDe>
            <TabCongNo />
            <SoChinh
              ds={[
                { ten: 'Số tiền', gia_tri: tien(d.so_tien) },
                { ten: 'Hạn cũ', gia_tri: ngay(d.han_cu) },
                { ten: 'Hạn mới', gia_tri: ngay(d.han_moi) },
              ]}
            />
            <The ten="Thông tin">
              <p>
                <NhanGiaHan tt={d.trang_thai} />
              </p>
              <CacTruong>
                <Truong ten="Khách">
                  <Link href={`/customers/${d.khach_hang_id}`}>
                    {d.ten_khach_hang ?? d.ma_khach_hang}
                  </Link>
                </Truong>
                <Truong ten="Lần gia hạn">{d.lan}</Truong>
                <Truong ten="Cấp duyệt">{nhan('CAP_DUYET_GH', d.cap_duyet)}</Truong>
                <Truong ten="Người đề nghị">{ten(d.nguoi_de_nghi)}</Truong>
                <Truong ten="Ngày đề nghị">{thoiDiem(d.ngay_de_nghi)}</Truong>
                <Truong ten="Người duyệt dự kiến">{ten(d.nguoi_duyet_du_kien)}</Truong>
                <Truong ten="Người quyết định">{ten(d.nguoi_quyet_dinh)}</Truong>
                <Truong ten="Thỏa thuận">{d.thoa_thuan}</Truong>
                <Truong ten="Ý kiến">{d.y_kien}</Truong>
              </CacTruong>
            </The>
            <The ten="Khoản công nợ">
              <Bang
                moTa="Khoản công nợ xin gia hạn"
                rows={d.cong_no}
                cot={[
                  { ten: 'Mã', o: (r) => <Link href={`/receivables/${r.id}`}>{r.code}</Link> },
                  { ten: 'Kỳ', o: (r) => r.ky },
                  { ten: 'Còn lại', so: true, o: (r) => tien(r.con_lai) },
                ]}
              />
            </The>
          </>
        );
      }}
    </Tai>
  );
}

function FormQuyetDinh({ d, duyet, xong }: { d: DeNghi; duyet: boolean; xong: () => void }) {
  const [yKien, setYKien] = useState('');
  const m = useGhi((y: string, khoa) => {
    const params = {
      path: { id: d.id },
      header: { 'Idempotency-Key': khoa, 'If-Match': khop(d.version) },
    };
    return lay(
      duyet
        ? api.POST('/v1/payment-extensions/{id}:approve', {
            params,
            body: y ? { y_kien: y } : {},
          })
        : api.POST('/v1/payment-extensions/{id}:reject', { params, body: { y_kien: y } }),
    );
  }, xong);
  return (
    <Form
      nut={duyet ? 'Xác nhận duyệt' : 'Xác nhận không duyệt'}
      dangGui={m.isPending}
      voHieu={!duyet && !yKien.trim()}
      loi={m.error}
      onGui={() => m.mutate(yKien.trim())}
    >
      <OVan
        ten={duyet ? 'Ý kiến' : 'Lý do không duyệt'}
        required={!duyet}
        maxLength={1000}
        value={yKien}
        onChange={(e) => setYKien(e.target.value)}
      />
    </Form>
  );
}

function FormHuy({ d, xong }: { d: DeNghi; xong: () => void }) {
  const m = useGhi(
    (version: number, khoa) =>
      lay(
        api.POST('/v1/payment-extensions/{id}:cancel', {
          params: {
            path: { id: d.id },
            header: { 'Idempotency-Key': khoa, 'If-Match': khop(version) },
          },
        }),
      ),
    xong,
  );
  return (
    <Form nut="Xác nhận hủy" dangGui={m.isPending} loi={m.error} onGui={() => m.mutate(d.version)}>
      <p className="rong">Hủy đề nghị {d.code}? Hạn của các khoản giữ nguyên.</p>
    </Form>
  );
}
