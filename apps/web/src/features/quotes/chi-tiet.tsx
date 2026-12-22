'use client';

import { bao_gia_gui_duoc, bao_gia_sua_duoc, bao_gia_tu_choi_duoc } from '@dnl/domain';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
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
  ThongBaoTot,
  The,
  TieuDe,
  TrangThai,
  Truong,
  SoChinh,
} from '../../components/ui';
import { BuocTrangThai } from '../../components/buoc-trang-thai';
import { api, API_URL, lay, phien } from '../../lib/api';
import { homNay, hoacNull, luaChon, ngay, nhan, thoiDiem, tien } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { docPdf, moPdf } from '../../lib/tai-tep';
import { FormBaoGia } from './form';
import { coTheTaoBanMoi, LichSuPhienBan, NutTaoBanMoi } from './phien-ban';

export function ChiTietBaoGia({ id }: { id: string }) {
  const coQuyen = useQuyen();
  const q = useQuery({
    queryKey: ['quotes', id],
    queryFn: () => lay(api.GET('/v1/quotes/{id}', { params: { path: { id } } })),
  });
  const [gui, setGui] = useState<S['QuoteSend'] | null>(null);
  const [kq, setKq] = useState<S['QuoteAcceptResult'] | null>(null);
  const [loiPdf, setLoiPdf] = useState<Error | null>(null);

  const send = useGhi(
    (version: number, khoa) =>
      lay(
        api.POST('/v1/quotes/{id}:send', {
          params: {
            path: { id },
            header: { 'Idempotency-Key': khoa, 'If-Match': `"${version}"` },
          },
        }),
      ),
    setGui,
  );

  return (
    <Tai q={q}>
      {(b) => {
        const sua = coQuyen('HD_SUA');
        const chapNhanDuoc = ['nhap', 'da_gui', 'khach_dong_y'].includes(b.trang_thai ?? '');
        return (
          <>
            <TieuDe
              ten={`Báo giá ${b.code}`}
              phu={b.ten_khach ?? undefined}
              ve={{ href: '/quotes', nhan: 'Danh sách báo giá' }}
            >
              <button
                type="button"
                onClick={() => {
                  setLoiPdf(null);
                  void moPdf(
                    () => docPdf(() => phien.fetch(new Request(`${API_URL}/v1/quotes/${id}/pdf`))),
                    `${b.code}.pdf`,
                  ).catch((e: Error) => setLoiPdf(e));
                }}
              >
                Xem PDF
              </button>
              {sua && bao_gia_sua_duoc(b.trang_thai) ? (
                <NutHop nut="Sửa" ten="Sửa báo giá">
                  {(dong) => (
                    <FormBaoGia
                      baoGia={b}
                      xong={() => {
                        setGui(null);
                        dong();
                      }}
                    />
                  )}
                </NutHop>
              ) : null}
              {sua && bao_gia_gui_duoc(b.trang_thai) ? (
                <button
                  type="button"
                  disabled={send.isPending}
                  onClick={() => send.mutate(b.version)}
                >
                  Gửi khách
                </button>
              ) : null}
              {sua && coTheTaoBanMoi(b.trang_thai) ? <NutTaoBanMoi b={b} /> : null}
              {sua && bao_gia_tu_choi_duoc(b.trang_thai) ? <TuChoi b={b} /> : null}
              {sua && chapNhanDuoc ? (
                <NutHop nut="Chấp nhận" ten="Chấp nhận báo giá" chinh>
                  {(dong) => (
                    <FormChapNhan
                      b={b}
                      xong={(x) => {
                        setKq(x);
                        setGui(null);
                        dong();
                      }}
                    />
                  )}
                </NutHop>
              ) : null}
            </TieuDe>
            <LoiHop loi={loiPdf ?? send.error} />
            {gui ? <LinkGui gui={gui} /> : null}
            {kq ? <KetQuaChapNhan kq={kq} /> : null}
            {b.trang_thai === 'thay_the' ? (
              <p role="note" className="bao">
                Bản này đã được thay bằng phiên bản mới, chỉ để xem.{' '}
                <Link href="/quotes">Mở danh sách báo giá</Link> để tìm bản hiện hành.
              </p>
            ) : null}
            <BuocTrangThai loai="bao_gia" ma={b.trang_thai} />
            <SoChinh
              ds={[
                { ten: 'Trước thuế', gia_tri: tien(b.tong_truoc_thue) },
                { ten: 'VAT', gia_tri: tien(b.tien_vat) },
                { ten: 'Tổng cộng', gia_tri: tien(b.tong_tien) },
              ]}
            />

            <The ten="Thông tin">
              <p>
                <TrangThai ma={b.trang_thai} nhan={nhan('TT_BG', b.trang_thai)} />
              </p>
              {b.kh_luc ? (
                <p className="bao tot">
                  Khách phản hồi lúc {thoiDiem(b.kh_luc)}
                  {b.kh_ten ? ` (${b.kh_ten})` : ''}
                  {b.kh_y_kien ? `: ${b.kh_y_kien}` : ''}
                </p>
              ) : null}
              <CacTruong>
                <Truong ten="Khách hàng">
                  {b.khach_hang_id ? (
                    <Link href={`/customers/${b.khach_hang_id}`}>{b.ten_khach}</Link>
                  ) : (
                    b.ten_khach
                  )}
                </Truong>
                <Truong ten="Mã số thuế">{b.mst}</Truong>
                <Truong ten="Người liên hệ">
                  {[b.nguoi_lien_he, b.sdt].filter(Boolean).join(' · ')}
                </Truong>
                <Truong ten="Ngày lập">{ngay(b.ngay_lap)}</Truong>
                <Truong ten="Hiệu lực đến">{ngay(b.hieu_luc_den)}</Truong>
                <Truong ten="Người lập">{b.ten_nguoi_lap}</Truong>
                {b.co_hoi_id ? (
                  <Truong ten="Cơ hội">
                    <Link href={`/leads/${b.co_hoi_id}`}>Xem cơ hội</Link>
                  </Truong>
                ) : null}
                {b.don_hang_id ? (
                  <Truong ten="Đơn hàng">
                    <Link href={`/orders/${b.don_hang_id}`}>Xem đơn hàng</Link>
                  </Truong>
                ) : null}
                <Truong ten="Ghi chú">{b.ghi_chu}</Truong>
              </CacTruong>
              {b.trang_thai === 'chap_nhan' && !b.don_hang_id ? (
                <p role="note">
                  Báo giá này không có đơn hàng đi kèm. Đơn hàng chỉ được tạo cho dịch vụ thu một
                  lần; dịch vụ định kỳ không có đơn và chưa thu tiền được trên web.
                </p>
              ) : null}
            </The>
            <LichSuPhienBan id={b.id} />
            <The ten="Dịch vụ">
              <Bang
                moTa="Dòng báo giá"
                rows={b.dong}
                cot={[
                  {
                    ten: 'Dịch vụ',
                    o: (l) => (
                      <>
                        {l.ten_dv} {l.tuy_chon ? <Nhan>Tùy chọn</Nhan> : null}
                        {l.cach_ban === 'gioi_thieu_ncc_thu' ? <Nhan>NCC thu</Nhan> : null}
                      </>
                    ),
                  },
                  { ten: 'Số lượng', so: true, o: (l) => l.so_luong ?? 1 },
                  { ten: 'Đơn giá', so: true, o: (l) => tien(l.don_gia) },
                  { ten: 'VAT', o: (l) => nhan('VAT', l.thue_vat || b.thue_vat) },
                  { ten: 'Thành tiền', so: true, o: (l) => tien(l.thanh_tien) },
                ]}
              />
              <p>
                Trước thuế {tien(b.tong_truoc_thue)} · VAT {tien(b.tien_vat)} ·{' '}
                <strong>Tổng cộng {tien(b.tong_tien)}</strong>
              </p>
            </The>
          </>
        );
      }}
    </Tai>
  );
}

function LinkGui({ gui }: { gui: S['QuoteSend'] }) {
  const [daChep, setDaChep] = useState('');
  const chep = (ten: string, s: string) =>
    void navigator.clipboard.writeText(s).then(() => setDaChep(`Đã sao chép ${ten}.`));
  return (
    <The ten="Link gửi khách">
      <p className="mo">
        Hệ thống không tự gửi email. Sao chép link hoặc nội dung mẫu để gửi khách. Link dùng đến{' '}
        {ngay(gui.han)}; gửi lại sẽ thu hồi link cũ.
      </p>
      <O ten="Link duyệt báo giá" readOnly value={gui.link} onFocus={(e) => e.target.select()} />
      <OVan ten="Nội dung mẫu" readOnly value={gui.noi_dung_mau} />
      <div className="nhom-nut">
        <button type="button" onClick={() => chep('link', gui.link)}>
          Sao chép link
        </button>
        <button type="button" onClick={() => chep('nội dung', gui.noi_dung_mau)}>
          Sao chép nội dung
        </button>
        <a href={gui.link} target="_blank" rel="noreferrer">
          Mở trang khách xem
        </a>
      </div>
      {daChep ? <ThongBaoTot>{daChep}</ThongBaoTot> : null}
    </The>
  );
}

function TuChoi({ b }: { b: S['Quote'] }) {
  return (
    <NutHop nut="Từ chối" ten="Đánh dấu khách từ chối" nguyHiem>
      {(dong) => <FormTuChoi b={b} xong={dong} />}
    </NutHop>
  );
}

function FormTuChoi({ b, xong }: { b: S['Quote']; xong: () => void }) {
  const [lyDo, setLyDo] = useState('');
  const [version] = useState(b.version);
  const m = useGhi(
    (body: S['QuoteReject'], khoa) =>
      lay(
        api.POST('/v1/quotes/{id}:reject', {
          params: {
            path: { id: b.id },
            header: { 'Idempotency-Key': khoa, 'If-Match': `"${version}"` },
          },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Đánh dấu Từ chối"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() => m.mutate({ ly_do: hoacNull(lyDo) })}
    >
      <OVan ten="Lý do" value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
    </Form>
  );
}

function FormChapNhan({ b, xong }: { b: S['Quote']; xong: (k: S['QuoteAcceptResult']) => void }) {
  // Chấp nhận đúng bản đang xem: nội dung đổi sau đó thì máy chủ trả 409.
  const [version] = useState(b.version);
  const [v, setV] = useState({
    nv_phu_trach: '',
    truong_nhom: '',
    tu_ngay: homNay(),
    den_ngay: '',
    ngay_ky: homNay(),
    loai_hd: '',
    ky_ke_khai_thue: 'quy',
    loai_hinh: '',
    co_lao_dong: false,
  });
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const chon = (k: keyof typeof v) => (id: string) => setV((x) => ({ ...x, [k]: id }));
  const m = useGhi(
    (body: S['QuoteAccept'], khoa) =>
      lay(
        api.POST('/v1/quotes/{id}:accept', {
          params: {
            path: { id: b.id },
            header: { 'Idempotency-Key': khoa, 'If-Match': `"${version}"` },
          },
          body,
        }),
      ),
    xong,
  );
  const khachMoi = !b.khach_hang_id;
  return (
    <Form
      nut="Xác nhận chấp nhận"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() =>
        m.mutate({
          nv_phu_trach: v.nv_phu_trach || null,
          truong_nhom: v.truong_nhom || null,
          ...(v.tu_ngay ? { tu_ngay: v.tu_ngay } : {}),
          ...(v.den_ngay ? { den_ngay: v.den_ngay } : {}),
          ...(v.ngay_ky ? { ngay_ky: v.ngay_ky } : {}),
          ...(v.loai_hd ? { loai_hd: v.loai_hd as S['QuoteAccept']['loai_hd'] } : {}),
          ...(khachMoi
            ? {
                ky_ke_khai_thue: v.ky_ke_khai_thue as S['QuoteAccept']['ky_ke_khai_thue'],
                co_lao_dong: v.co_lao_dong,
                loai_hinh: (v.loai_hinh || null) as S['QuoteAccept']['loai_hinh'],
              }
            : {}),
        })
      }
    >
      <p className="rong">
        Hệ thống sẽ {khachMoi ? 'tạo hồ sơ khách, ' : ''}tạo đơn hàng cho dịch vụ thu một lần và hợp
        đồng nháp. Báo giá chỉ có dịch vụ định kỳ thì không có đơn hàng.
      </p>
      <ChonNhanVien
        ten="NV kế toán phụ trách"
        trong="— Theo hồ sơ khách —"
        giaTri={v.nv_phu_trach}
        doi={chon('nv_phu_trach')}
      />
      <ChonNhanVien
        ten="Trưởng nhóm"
        trong="— Tự xác định —"
        giaTri={v.truong_nhom}
        doi={chon('truong_nhom')}
      />
      <O ten="Dịch vụ từ ngày" type="date" value={v.tu_ngay} onChange={dat('tu_ngay')} />
      <O ten="Đến ngày" type="date" value={v.den_ngay} onChange={dat('den_ngay')} />
      <O ten="Ngày ký" type="date" value={v.ngay_ky} onChange={dat('ngay_ky')} />
      <OChon
        ten="Loại hợp đồng"
        trong="Theo dịch vụ"
        luaChon={luaChon('LOAI_HD')}
        value={v.loai_hd}
        onChange={dat('loai_hd')}
      />
      {khachMoi ? (
        <>
          <OChon
            ten="Kỳ kê khai thuế"
            luaChon={luaChon('KY_KE_KHAI')}
            value={v.ky_ke_khai_thue}
            onChange={dat('ky_ke_khai_thue')}
          />
          <OChon
            ten="Loại hình"
            trong="Theo loại khách"
            luaChon={luaChon('LOAI_HINH')}
            value={v.loai_hinh}
            onChange={dat('loai_hinh')}
          />
          <label>
            <input
              type="checkbox"
              checked={v.co_lao_dong}
              onChange={(e) => setV((x) => ({ ...x, co_lao_dong: e.target.checked }))}
            />
            Có lao động
          </label>
        </>
      ) : null}
    </Form>
  );
}

function KetQuaChapNhan({ kq }: { kq: S['QuoteAcceptResult'] }) {
  return (
    <ThongBaoTot>
      Đã chấp nhận.{' '}
      <Link href={`/customers/${kq.khach_hang_id}`}>
        {kq.khach_moi ? 'Khách mới' : 'Khách'} {kq.ma_khach_hang}
      </Link>
      {kq.don_hang_id ? (
        <>
          {' · '}
          <Link href={`/orders/${kq.don_hang_id}`}>Đơn hàng {kq.ma_don_hang}</Link>
        </>
      ) : null}
      {' · '}
      <Link href={`/contracts/${kq.hop_dong_id}`}>Hợp đồng nháp {kq.so_hop_dong}</Link>
      {kq.so_dich_vu_dinh_ky ? ` · ${kq.so_dich_vu_dinh_ky} dịch vụ định kỳ` : ''}
    </ThongBaoTot>
  );
}
