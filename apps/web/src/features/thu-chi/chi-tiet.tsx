'use client';

/** Một phiếu trong hộp thoại: xem, đính chứng từ, sửa, hủy theo đúng quyền API trả về. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { DsTep, OTep } from '../../components/tep';
import {
  CacTruong,
  Form,
  O,
  OVan,
  Tai,
  ThongBaoTot,
  Truong,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { homNay, ngay, nhan, thoiDiem, tien } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { TruongPhieu } from './form';
import { kiemPhieu, nhapTuPhieu, thanhSua, thieuLyDo, type NhapPhieuTc } from './quy-tac';

type Phieu = S['CashEntry'];

const suaPhieu = (id: string, version: number, body: S['CashEntryUpdate']) =>
  lay(
    api.PATCH('/v1/cash-entries/{id}', {
      params: { path: { id }, header: { 'If-Match': khop(version) } },
      body,
    }),
  );

const TRANG_GOC: Record<string, { href: string; ten: string } | undefined> = {
  cong_no: { href: '/receivables', ten: 'Công nợ' },
  hoa_hong_ncc: { href: '/partners', ten: 'Đối tác' },
  doi_tac: { href: '/partners', ten: 'Đối tác' },
  hoa_hong_ngt: { href: '/commissions', ten: 'Hoa hồng' },
};

function ChungTu({ p }: { p: Phieu }) {
  const [goc, setGoc] = useState({ version: p.version, link: p.link_chung_tu ?? '' });
  const [link, setLink] = useState(goc.link);
  const m = useGhi(
    (gui: { version: number; link: string | null }) =>
      suaPhieu(p.id, gui.version, { link_chung_tu: gui.link }),
    (moi) => {
      setGoc({ version: moi.version, link: moi.link_chung_tu ?? '' });
      setLink(moi.link_chung_tu ?? '');
    },
  );
  if (!p.muc_sua) {
    return (
      <>
        <h3>Chứng từ đính kèm</h3>
        <DsTep
          loai="thu_chi"
          doiTuongId={p.id}
          ds={(p.link_chung_tu ?? '').split('\n').filter(Boolean)}
        />
      </>
    );
  }
  return (
    <>
      <h3>Chứng từ đính kèm</h3>
      <Form
        nut="Lưu chứng từ"
        voHieu={link === goc.link}
        dangGui={m.isPending}
        loi={m.error}
        onGui={() => m.mutate({ version: goc.version, link: link.trim() || null })}
      >
        <OTep
          ten="Tệp hoặc link chứng từ"
          loai="thu_chi"
          doiTuongId={p.id}
          giaTri={link}
          doi={(sua) => setLink(sua)}
        />
      </Form>
      <XungDotPhienBan
        loi={m.error}
        moi={p.version}
        dangDung={goc.version}
        dung={() => {
          setGoc({ version: p.version, link: p.link_chung_tu ?? '' });
          m.reset();
        }}
      />
    </>
  );
}

function FormSua({ p, xong }: { p: Phieu; xong: () => void }) {
  // Giữ bản lúc mở form: người khác sửa trong lúc này thì API trả 409.
  const [goc, setGoc] = useState(p);
  const [v, setV] = useState(() => nhapTuPhieu(p));
  const [lyDo, setLyDo] = useState('');
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const m = useGhi(
    (gui: { version: number; body: S['CashEntryUpdate'] }) => suaPhieu(p.id, gui.version, gui.body),
    xong,
  );
  const muc = goc.muc_sua!;
  return (
    <>
      <Form
        nut="Lưu"
        dangGui={m.isPending}
        loi={loiWeb ?? m.error}
        onGui={() => {
          const body = thanhSua(v, nhapTuPhieu(goc), muc, lyDo);
          // Trường bị khóa hoặc không đổi thì không kiểm: phiếu cũ có thể thiếu mã đối tượng.
          const l =
            (body.so_tien !== undefined || body.ngay !== undefined || body.doi_tuong !== undefined
              ? kiemPhieu(body.doi_tuong === undefined ? { ...v, doi_tuong: 'khac' } : v, homNay())
              : null) ??
            (thieuLyDo(body, goc.can_ly_do) ? 'Ghi lý do sửa (VD: nhập nhầm số tiền).' : null) ??
            (Object.keys(body).length ? null : 'Bạn chưa đổi gì.');
          setLoiWeb(l ? new Error(l) : null);
          if (!l) m.mutate({ version: goc.version, body });
        }}
      >
        {muc !== 'du' ? (
          <p className="mo rong">
            Phiếu thuộc {goc.nhan_nguon?.toLowerCase() ?? 'chứng từ khác'}:{' '}
            {muc === 'tien'
              ? 'sửa được số tiền, ngày và thông tin phụ.'
              : 'chỉ sửa được hình thức, khoản mục, nội dung.'}
          </p>
        ) : null}
        <TruongPhieu
          v={v}
          dat={(x: Partial<NhapPhieuTc>) => setV((c) => ({ ...c, ...x }))}
          khoa={{ doiTuong: muc !== 'du', tien: muc === 'ghi_chu' }}
          tenDoiTuong={goc.ten_doi_tuong}
        />
        {goc.can_ly_do ? (
          <O
            ten="Lý do sửa"
            maxLength={300}
            value={lyDo}
            onChange={(e) => setLyDo(e.target.value)}
            goiY="Bắt buộc khi đổi số tiền hoặc ngày."
          />
        ) : null}
      </Form>
      <XungDotPhienBan
        loi={m.error}
        moi={p.version}
        dangDung={goc.version}
        dung={() => {
          // Chỉ mang phần người dùng đã đổi sang bản mới.
          const cu = nhapTuPhieu(goc);
          const doi = Object.fromEntries(
            Object.entries(v).filter(([k, x]) => x !== cu[k as keyof NhapPhieuTc]),
          );
          setGoc(p);
          setV({ ...nhapTuPhieu(p), ...doi });
          m.reset();
        }}
      />
    </>
  );
}

function FormHuy({ p, xong }: { p: Phieu; xong: () => void }) {
  const [goc] = useState(p);
  const [lyDo, setLyDo] = useState('');
  const m = useGhi(
    (body: S['CashEntryCancel'], khoa) =>
      lay(
        api.POST('/v1/cash-entries/{id}:cancel', {
          params: {
            path: { id: goc.id },
            header: { 'Idempotency-Key': khoa, 'If-Match': khop(goc.version) },
          },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Xác nhận hủy phiếu"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() => m.mutate({ ly_do: lyDo.trim() || null })}
    >
      <p className="rong">
        Hủy phiếu {goc.code}, {tien(goc.so_tien)}?
        {goc.can_ly_do ? ' Đơn hoặc công nợ của phiếu được tính lại.' : ''}
      </p>
      <OVan
        ten="Lý do hủy"
        maxLength={300}
        required={goc.can_ly_do}
        value={lyDo}
        onChange={(e) => setLyDo(e.target.value)}
      />
    </Form>
  );
}

export function ChiTietPhieu({
  id,
  moiLap,
  daHuy,
}: {
  id: string;
  moiLap?: boolean;
  daHuy: (code: string) => void;
}) {
  const [che, setChe] = useState<'xem' | 'sua' | 'huy'>('xem');
  const q = useQuery({
    queryKey: ['cash-entries', id],
    queryFn: () => lay(api.GET('/v1/cash-entries/{id}', { params: { path: { id } } })),
  });
  return (
    <Tai q={q}>
      {(p) => {
        const trangGoc = p.nguon ? TRANG_GOC[p.nguon] : undefined;
        if (che !== 'xem') {
          return (
            <>
              <button type="button" onClick={() => setChe('xem')}>
                ← Quay lại phiếu
              </button>
              {che === 'sua' ? (
                <FormSua p={p} xong={() => setChe('xem')} />
              ) : (
                <FormHuy p={p} xong={() => daHuy(p.code)} />
              )}
            </>
          );
        }
        return (
          <>
            {moiLap ? (
              <ThongBaoTot>Đã lập phiếu. Có thể đính chứng từ bên dưới.</ThongBaoTot>
            ) : null}
            <CacTruong>
              <Truong ten="Loại">{nhan('LOAI_TC', p.loai)}</Truong>
              <Truong ten="Số tiền">{tien(p.so_tien)}</Truong>
              <Truong ten="Ngày">{ngay(p.ngay_tt)}</Truong>
              <Truong ten="Hình thức">
                {p.hinh_thuc ? nhan('HINH_THUC_TT', p.hinh_thuc) : null}
              </Truong>
              <Truong ten="Đối tượng">
                {[nhan('DOI_TUONG_TC', p.doi_tuong), p.ten_doi_tuong].filter(Boolean).join(' · ')}
              </Truong>
              <Truong ten="Khoản mục">{p.khoan_muc}</Truong>
              <Truong ten="Chứng từ gốc">
                {p.nhan_nguon ? (
                  <>
                    {p.nhan_nguon}
                    {trangGoc ? (
                      <>
                        {' · '}
                        <Link href={trangGoc.href}>{trangGoc.ten}</Link>
                      </>
                    ) : null}
                  </>
                ) : null}
              </Truong>
              <Truong ten="Đề xuất">
                {p.de_xuat ? (
                  <Link href={`/requests/${p.de_xuat.id}`}>{p.de_xuat.code}</Link>
                ) : null}
              </Truong>
              <Truong ten="Đơn hàng">
                {p.don_hang_id ? (
                  <Link href={`/orders/${p.don_hang_id}`}>{p.ma_don ?? 'Xem đơn'}</Link>
                ) : null}
              </Truong>
              <Truong ten="Nội dung">{p.ghi_chu}</Truong>
              <Truong ten="Người lập">{p.ten_nguoi_thu}</Truong>
              <Truong ten="Lập lúc">{thoiDiem(p.created_at)}</Truong>
            </CacTruong>
            {p.phan_bo.length ? (
              <>
                <h3>Phân bổ công nợ</h3>
                <ul>
                  {p.phan_bo.map((x, i) => (
                    <li key={`${x.cong_no_id}-${i}`}>
                      {x.code ?? '—'}
                      {x.ky ? ` · kỳ ${x.ky}` : ''} · {tien(x.so_tien)}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <ChungTu p={p} />
            {p.muc_sua || p.duoc_huy ? (
              <div className="nhom-nut">
                {p.muc_sua ? (
                  <button type="button" className="chinh" onClick={() => setChe('sua')}>
                    Sửa phiếu
                  </button>
                ) : null}
                {p.duoc_huy ? (
                  <button type="button" className="nguy-hiem" onClick={() => setChe('huy')}>
                    Hủy phiếu
                  </button>
                ) : null}
              </div>
            ) : null}
          </>
        );
      }}
    </Tai>
  );
}
