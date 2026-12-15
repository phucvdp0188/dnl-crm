'use client';

import { LOAI_HOAT_DONG_NHAP_TAY, type GiaiDoan } from '@dnl/domain';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import {
  Bang,
  CacTruong,
  Form,
  NutHop,
  O,
  OChon,
  OVan,
  Tai,
  The,
  TieuDe,
  TrangThai,
  Truong,
  SoChinh,
} from '../../components/ui';
import { BuocTrangThai } from '../../components/buoc-trang-thai';
import { api, lay } from '../../lib/api';
import { hoacNull, luaChon, ngay, nhan, thoiDiem, tien } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { useChuyenGiaiDoan } from './chuyen-giai-doan';
import { FormCoHoi } from './form';
import { FormGanCoHoi } from './form-gan';

export function ChiTietCoHoi({ id }: { id: string }) {
  const coQuyen = useQuyen();
  const chuyen = useChuyenGiaiDoan();
  const q = useQuery({
    queryKey: ['leads', id],
    queryFn: () => lay(api.GET('/v1/leads/{id}', { params: { path: { id } } })),
  });

  return (
    <Tai q={q}>
      {({ co_hoi: c, lien_he, hoat_dong, bao_gia }) => (
        <>
          <TieuDe
            ten={c.ten_ch ?? c.code}
            phu={c.code}
            ve={{ href: '/leads', nhan: 'Danh sách cơ hội' }}
          >
            <NutHop nut="Sửa" ten="Sửa cơ hội">
              {(dong) => <FormCoHoi lead={c} xong={dong} />}
            </NutHop>
            {coQuyen('HD_SUA') ? (
              <Link
                className="nut chinh"
                href={`/quotes/new?co_hoi_id=${c.id}${c.khach_hang_id ? `&khach_hang_id=${c.khach_hang_id}` : ''}`}
              >
                Tạo báo giá
              </Link>
            ) : null}
            {coQuyen('CO_HOI') && c.khach_hang_id ? (
              <NutHop nut="Gắn đơn / dự án" ten="Gắn đơn hàng, dự án vào cơ hội">
                {(dong) => <FormGanCoHoi c={c} xong={dong} />}
              </NutHop>
            ) : null}
            {!c.khach_hang_id && coQuyen('CO_HOI', 'HD_SUA') ? <TaoKhach c={c} /> : null}
          </TieuDe>
          {chuyen.hop}
          <BuocTrangThai loai="co_hoi" ma={c.giai_doan} />
          <SoChinh
            ds={[
              { ten: 'Giá trị dự kiến', gia_tri: tien(c.gia_tri_du_kien) },
              { ten: 'Dự kiến chốt', gia_tri: ngay(c.ngay_du_kien_chot) },
              { ten: 'Hẹn tiếp', gia_tri: ngay(c.ngay_hen_tiep) },
            ]}
          />
          <div className="ct">
            <div className="ct-chinh">
              <The ten="Thông tin">
                <OChon
                  ten="Giai đoạn"
                  luaChon={luaChon('GD_CH')}
                  value={c.giai_doan ?? ''}
                  disabled={chuyen.dangGui}
                  onChange={(e) => chuyen.chuyen(c.id, e.target.value as GiaiDoan)}
                />
                <CacTruong>
                  <Truong ten="Khách hàng">
                    {c.khach_hang_id ? (
                      <Link href={`/customers/${c.khach_hang_id}`}>{c.ten_dn}</Link>
                    ) : (
                      c.ten_dn_moi
                    )}
                  </Truong>
                  <Truong ten="Người liên hệ">
                    {lien_he ? (
                      <Link href={`/contacts/${lien_he.id}`}>
                        {[lien_he.ho_ten, lien_he.sdt].filter(Boolean).join(' · ')}
                      </Link>
                    ) : null}
                  </Truong>
                  <Truong ten="Dịch vụ">{c.ten_dich_vu.join(', ')}</Truong>
                  <Truong ten="Nguồn khách">{nhan('NGUON_KH', c.nguon_khach)}</Truong>
                  <Truong ten="Người phụ trách">{c.ten_nguoi_phu_trach}</Truong>
                  {c.ly_do_thua ? <Truong ten="Lý do thua">{c.ly_do_thua}</Truong> : null}
                  {c.don_hang_id ? (
                    <Truong ten="Đơn hàng">
                      <Link href={`/orders/${c.don_hang_id}`}>Xem đơn</Link>
                    </Truong>
                  ) : null}
                  {c.du_an_id ? (
                    <Truong ten="Dự án">
                      <Link href={`/projects/${c.du_an_id}`}>Xem dự án</Link>
                    </Truong>
                  ) : null}
                  <Truong ten="Ghi chú">{c.ghi_chu}</Truong>
                </CacTruong>
              </The>
              <The ten="Báo giá">
                <Bang
                  moTa="Báo giá của cơ hội"
                  rows={bao_gia}
                  rong="Chưa có báo giá."
                  cot={[
                    { ten: 'Mã', o: (b) => <Link href={`/quotes/${b.id}`}>{b.code}</Link> },
                    { ten: 'Ngày lập', o: (b) => ngay(b.ngay_lap) },
                    {
                      ten: 'Trạng thái',
                      o: (b) => <TrangThai ma={b.trang_thai} nhan={nhan('TT_BG', b.trang_thai)} />,
                    },
                    { ten: 'Tổng tiền', so: true, o: (b) => tien(b.tong_tien) },
                  ]}
                />
              </The>
            </div>
            <aside className="ct-phu">
              <The ten="Lịch sử chăm sóc">
                <FormHoatDong id={c.id} />
                <ul className="ds">
                  {hoat_dong.map((h) => (
                    <li key={h.id}>
                      <strong>{nhan('LOAI_HDCH', h.loai)}</strong> ·{' '}
                      <span className="mo">
                        {thoiDiem(h.thoi_gian)} · {h.ten_nguoi_thuc_hien ?? 'Hệ thống'}
                      </span>
                      <div>{h.noi_dung}</div>
                    </li>
                  ))}
                </ul>
              </The>
            </aside>
          </div>
        </>
      )}
    </Tai>
  );
}

function FormHoatDong({ id }: { id: string }) {
  const trong = { loai: 'goi_dien', noi_dung: '', ngay_hen_tiep: '' };
  const [v, setV] = useState(trong);
  const m = useGhi(
    (body: S['ActivityCreate'], khoa) =>
      lay(
        api.POST('/v1/leads/{id}/activities', {
          params: { path: { id }, header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    () => setV(trong),
  );
  return (
    <Form
      nut="Ghi hoạt động"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() =>
        m.mutate({
          loai: v.loai as S['ActivityCreate']['loai'],
          noi_dung: v.noi_dung,
          ngay_hen_tiep: v.ngay_hen_tiep || null,
        })
      }
    >
      <OChon
        ten="Hình thức"
        luaChon={LOAI_HOAT_DONG_NHAP_TAY.map((ma) => ({ ma, nhan: nhan('LOAI_HDCH', ma) }))}
        value={v.loai}
        onChange={(e) => setV({ ...v, loai: e.target.value })}
      />
      <O
        ten="Hẹn liên hệ tiếp"
        type="date"
        value={v.ngay_hen_tiep}
        onChange={(e) => setV({ ...v, ngay_hen_tiep: e.target.value })}
      />
      <OVan
        ten="Nội dung"
        required
        value={v.noi_dung}
        onChange={(e) => setV({ ...v, noi_dung: e.target.value })}
      />
    </Form>
  );
}

function TaoKhach({ c }: { c: S['Lead'] }) {
  return <NutHop nut="Tạo hồ sơ khách">{(dong) => <FormTaoKhach c={c} xong={dong} />}</NutHop>;
}

function FormTaoKhach({ c, xong }: { c: S['Lead']; xong: () => void }) {
  const [v, setV] = useState({
    ten_dn: c.ten_dn_moi ?? '',
    mst: '',
    loai_kh: 'doanh_nghiep',
    dia_chi: '',
  });
  const m = useGhi(
    (body: S['ConvertLead'], khoa) =>
      lay(
        api.POST('/v1/leads/{id}:convert', {
          params: { path: { id: c.id }, header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    xong,
  );
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  return (
    <Form
      nut="Tạo hồ sơ"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() =>
        m.mutate({
          ten_dn: hoacNull(v.ten_dn),
          mst: hoacNull(v.mst),
          loai_kh: v.loai_kh as S['ConvertLead']['loai_kh'],
          dia_chi: hoacNull(v.dia_chi),
        })
      }
    >
      <O ten="Tên doanh nghiệp" value={v.ten_dn} onChange={dat('ten_dn')} />
      <O ten="Mã số thuế" value={v.mst} onChange={dat('mst')} />
      <OChon
        ten="Loại khách"
        luaChon={luaChon('LOAI_KH')}
        value={v.loai_kh}
        onChange={dat('loai_kh')}
      />
      <O ten="Địa chỉ" value={v.dia_chi} onChange={dat('dia_chi')} />
    </Form>
  );
}
