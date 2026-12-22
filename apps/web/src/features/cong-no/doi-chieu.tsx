'use client';

/** Biên bản đối chiếu công nợ: danh sách, chi tiết, lập (xem trước), gửi, xử lý chênh lệch. */
import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import {
  Bang,
  CacTruong,
  Form,
  LoiHop,
  Nhan,
  NutHop,
  O,
  OChon,
  OVan,
  Tai,
  TaiThem,
  The,
  ThongBaoTot,
  TieuDe,
  Truong,
  LocNhanh,
  SoChinh,
} from '../../components/ui';
import { api, API_URL, khop, lay, phien, type LoiApi } from '../../lib/api';
import { homNay, luaChon, ngay, nhan, thoiDiem, tien } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { docPdf, moPdf } from '../../lib/tai-tep';
import { BangSo } from './bang-so';
import { NoiDungMau, TabCongNo, useTenNhanVien } from './chung';
import { FormDoiChieuHangLoat } from './doi-chieu-hang-loat';
import { daChot, MAU_DOI_CHIEU } from './quy-tac-van-hanh';

type BienBan = S['Reconciliation'];

const NhanDoiChieu = ({ tt }: { tt: BienBan['trang_thai'] }) => (
  <Nhan mau={MAU_DOI_CHIEU[tt]}>{nhan('TT_DC', tt)}</Nhan>
);

export function DanhSachDoiChieu() {
  const coQuyen = useQuyen();
  const khach = useSearchParams().get('khach_hang_id') ?? undefined;
  const [tt, setTt] = useState('');
  const ds = useDanhSach(['reconciliations', khach, tt], (cursor) =>
    lay(
      api.GET('/v1/reconciliations', {
        params: {
          query: {
            khach_hang_id: khach,
            trang_thai: (tt || undefined) as BienBan['trang_thai'] | undefined,
            cursor,
          },
        },
      }),
    ),
  );
  return (
    <>
      <TieuDe ten="Đối chiếu công nợ" phu="Biên bản lập từ thẻ Công nợ của từng khách.">
        {coQuyen('CN_LAP', 'CN_XEM') ? (
          <NutHop nut="Lập hàng loạt" ten="Lập đối chiếu hàng loạt">
            {(dong) => <FormDoiChieuHangLoat xong={dong} />}
          </NutHop>
        ) : null}
      </TieuDe>
      <TabCongNo />
      <LocNhanh ten="Trạng thái" luaChon={luaChon('TT_DC')} value={tt} doi={setTt} />
      {khach ? (
        <p className="mo">
          Đang lọc theo một khách. <Link href="/reconciliations">Bỏ lọc</Link>
        </p>
      ) : null}
      <The ten="Danh sách biên bản">
        <LoiHop loi={ds.error} />
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách biên bản đối chiếu"
            rows={ds.rows}
            rong="Chưa có biên bản."
            cot={[
              { ten: 'Mã', o: (r) => <Link href={`/reconciliations/${r.id}`}>{r.code}</Link> },
              {
                ten: 'Khách',
                o: (r) => (
                  <Link href={`/customers/${r.khach_hang_id}`}>
                    {r.ten_khach_hang ?? r.ma_khach_hang}
                  </Link>
                ),
              },
              { ten: 'Đến ngày', o: (r) => ngay(r.den_ngay) },
              { ten: 'Số dư cuối kỳ', so: true, o: (r) => tien(r.cuoi_ky) },
              { ten: 'Ngày gửi', o: (r) => thoiDiem(r.ngay_gui) },
              { ten: 'Trạng thái', o: (r) => <NhanDoiChieu tt={r.trang_thai} /> },
            ]}
          />
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}

export function ChiTietDoiChieu({ id }: { id: string }) {
  const coQuyen = useQuyen();
  const ten = useTenNhanVien();
  const [loiPdf, setLoiPdf] = useState<Error | null>(null);
  const q = useQuery({
    queryKey: ['reconciliations', id],
    queryFn: () => lay(api.GET('/v1/reconciliations/{id}', { params: { path: { id } } })),
  });
  return (
    <Tai q={q}>
      {(d) => (
        <>
          <TieuDe
            ten={`Đối chiếu ${d.code}`}
            phu={d.ten_khach_hang ?? undefined}
            ve={{ href: '/reconciliations', nhan: 'Danh sách đối chiếu' }}
          >
            <button
              type="button"
              onClick={() => {
                setLoiPdf(null);
                void moPdf(
                  () =>
                    docPdf(() =>
                      phien.fetch(new Request(`${API_URL}/v1/reconciliations/${id}/pdf`)),
                    ),
                  `${d.code}.pdf`,
                ).catch((e: Error) => setLoiPdf(e));
              }}
            >
              Xem PDF
            </button>
            {coQuyen('CN_LAP') ? (
              <NutHop
                nut={d.trang_thai === 'nhap' ? 'Gửi khách' : 'Gửi lại'}
                ten="Gửi biên bản cho khách"
                chinh={d.trang_thai === 'nhap'}
              >
                {() => <FormGui d={d} />}
              </NutHop>
            ) : null}
            {coQuyen('CN_LAP') && d.trang_thai === 'co_chenh_lech' ? (
              <NutHop nut="Xử lý chênh lệch" chinh>
                {(dong) => <FormXuLy d={d} xong={dong} />}
              </NutHop>
            ) : null}
          </TieuDe>
          <TabCongNo />
          <LoiHop loi={loiPdf} />
          <SoChinh
            ds={[
              { ten: 'Số dư cuối kỳ', gia_tri: tien({ ...d, ...d.chi_tiet }.cuoi_ky) },
              { ten: 'Đến ngày', gia_tri: ngay(d.den_ngay) },
            ]}
          />
          <The ten="Thông tin">
            <p>
              <NhanDoiChieu tt={d.trang_thai} />
            </p>
            <CacTruong>
              <Truong ten="Khách">
                <Link href={`/customers/${d.khach_hang_id}`}>
                  {d.ten_khach_hang ?? d.ma_khach_hang}
                </Link>
              </Truong>
              <Truong ten="Từ ngày">{d.tu_ngay ? ngay(d.tu_ngay) : 'Từ đầu'}</Truong>
              <Truong ten="Đến ngày">{ngay(d.den_ngay)}</Truong>
              <Truong ten="Người lập">{ten(d.nguoi_lap)}</Truong>
              <Truong ten="Ngày lập">{thoiDiem(d.ngay_lap)}</Truong>
              <Truong ten="Ngày gửi">{thoiDiem(d.ngay_gui)}</Truong>
              <Truong ten="Kênh gửi">{nhan('KENH_DC', d.kenh)}</Truong>
            </CacTruong>
          </The>
          {d.kh_luc || d.xu_ly ? (
            <The ten="Phản hồi của khách">
              <CacTruong>
                <Truong ten="Thời điểm">{thoiDiem(d.kh_luc)}</Truong>
                <Truong ten="Người phản hồi">{d.kh_ten}</Truong>
                <Truong ten="Số dư khách tính">{tien(d.kh_so_tien)}</Truong>
                <Truong ten="Ý kiến">{d.kh_y_kien}</Truong>
                <Truong ten="Cách xử lý">{d.xu_ly}</Truong>
              </CacTruong>
            </The>
          ) : null}
          <The ten="Số liệu">
            <BangSo so={{ ...d, ...d.chi_tiet }} />
          </The>
        </>
      )}
    </Tai>
  );
}

function FormGui({ d }: { d: S['ReconciliationDetail'] }) {
  const [kenh, setKenh] = useState('email');
  const [guiLai, setGuiLai] = useState(false);
  const [kq, setKq] = useState<S['ReconciliationSendResult'] | null>(null);
  const chot = daChot(d.trang_thai);
  const m = useGhi(
    (body: S['ReconciliationSend'], khoa) =>
      lay(
        api.POST('/v1/reconciliations/{id}:send', {
          params: {
            path: { id: d.id },
            header: { 'Idempotency-Key': khoa, 'If-Match': khop(d.version) },
          },
          body,
        }),
      ),
    setKq,
  );
  if (kq) {
    return (
      <>
        <ThongBaoTot>
          Đã cấp link, hiệu lực đến {ngay(kq.han)}.{' '}
          {kq.email ? `Email khách: ${kq.email}.` : 'Khách chưa có email.'} Hệ thống chưa tự gửi:
          chép nội dung bên dưới và gửi cho khách.
        </ThongBaoTot>
        <NoiDungMau link={kq.link} tenLink="Link xác nhận đối chiếu" noiDung={kq.noi_dung_mau} />
      </>
    );
  }
  return (
    <Form
      nut="Cấp link gửi khách"
      dangGui={m.isPending}
      voHieu={chot && !guiLai}
      loi={m.error}
      onGui={() => m.mutate({ kenh: kenh as S['ReconciliationSend']['kenh'], gui_lai: guiLai })}
    >
      <p className="mo rong">
        {d.trang_thai === 'nhap'
          ? 'Khách xem và xác nhận qua link, không cần đăng nhập.'
          : 'Link cũ bị thu hồi, phản hồi trước (nếu có) được xóa khỏi biên bản.'}
      </p>
      <OChon
        ten="Kênh gửi"
        luaChon={luaChon('KENH_DC')}
        value={kenh}
        onChange={(e) => setKenh(e.target.value)}
      />
      {chot ? (
        <label className="rong">
          <input type="checkbox" checked={guiLai} onChange={(e) => setGuiLai(e.target.checked)} />{' '}
          Biên bản đã chốt, đối chiếu lại từ đầu
        </label>
      ) : null}
    </Form>
  );
}

function FormXuLy({ d, xong }: { d: BienBan; xong: () => void }) {
  const [xuLy, setXuLy] = useState('');
  const m = useGhi(
    (body: S['ReconciliationResolve'], khoa) =>
      lay(
        api.POST('/v1/reconciliations/{id}:resolve', {
          params: {
            path: { id: d.id },
            header: { 'Idempotency-Key': khoa, 'If-Match': khop(d.version) },
          },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lưu cách xử lý"
      dangGui={m.isPending}
      voHieu={!xuLy.trim()}
      loi={m.error}
      onGui={() => m.mutate({ xu_ly: xuLy.trim() })}
    >
      <OVan
        ten="Cách xử lý"
        required
        maxLength={1000}
        value={xuLy}
        onChange={(e) => setXuLy(e.target.value)}
      />
    </Form>
  );
}

/** Lập biên bản cho một khách: xem trước (không ghi) rồi lập bản nháp. */
export function FormLapDoiChieu({ khachId }: { khachId: string }) {
  const router = useRouter();
  const [v, setV] = useState({ tu: '', den: homNay() });
  const body = (): S['ReconciliationRequest'] => ({
    khach_hang_id: khachId,
    ...(v.tu ? { tu: v.tu } : {}),
    ...(v.den ? { den: v.den } : {}),
  });
  const xem = useMutation<S['ReconciliationPreview'], LoiApi, S['ReconciliationRequest']>({
    mutationFn: (b) => lay(api.POST('/v1/reconciliations:preview', { body: b })),
  });
  const lap = useGhi(
    (b: S['ReconciliationRequest'], khoa) =>
      lay(
        api.POST('/v1/reconciliations', {
          params: { header: { 'Idempotency-Key': khoa } },
          body: b,
        }),
      ),
    (d) => router.push(`/reconciliations/${d.id}`),
  );
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) => {
    setV((x) => ({ ...x, [k]: e.target.value }));
    // Đổi khoảng ngày thì bản xem trước cũ không còn đúng.
    xem.reset();
  };
  return (
    <>
      <Form
        nut="Xem trước"
        dangGui={xem.isPending}
        loi={xem.error}
        onGui={() => xem.mutate(body())}
      >
        <O ten="Từ ngày" type="date" goiY="Trống: từ đầu." value={v.tu} onChange={dat('tu')} />
        <O ten="Đến ngày" type="date" value={v.den} onChange={dat('den')} />
      </Form>
      {xem.data ? (
        <>
          <BangSo so={xem.data} />
          <LoiHop loi={lap.error} />
          <button
            type="button"
            className="chinh"
            disabled={lap.isPending}
            onClick={() => lap.mutate(body())}
          >
            Lập biên bản
          </button>
        </>
      ) : null}
    </>
  );
}
