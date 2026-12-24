'use client';

/**
 * Khách gửi đối tác (`/v1/partner-referrals`): xem cần `DH_XEM`, cập nhật cần `DH_SUA`; máy chủ lọc theo
 * phạm vi khách. API chưa có lệnh tạo lượt mới.
 */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { ChonDoiTac } from '../../components/chon';
import {
  Bang,
  CacTruong,
  Form,
  LocNhanh,
  NutHop,
  O,
  OChon,
  OVan,
  Tai,
  ThanhLoc,
  The,
  TieuDe,
  TrangThai,
  Truong,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { luaChon, ngay, nhan } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { ChonDon } from '../gia-han-dich-vu/don';

type Luot = S['PartnerReferral'];
type TtGtd = NonNullable<Luot['trang_thai']>;

function FormLuot({ l, xong }: { l: Luot; xong: () => void }) {
  const [version, setVersion] = useState(l.version);
  const [goc] = useState(() => ({
    trang_thai: l.trang_thai ?? '',
    don_hang_id: l.don_hang_id ?? '',
  }));
  const [v, setV] = useState(goc);
  const [ghiChu, setGhiChu] = useState('');
  const m = useGhi(
    (body: S['PartnerReferralUpdate']) =>
      lay(
        api.PATCH('/v1/partner-referrals/{id}', {
          params: { path: { id: l.id }, header: { 'If-Match': khop(version) } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lưu"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() => {
        const body: S['PartnerReferralUpdate'] = {
          ...(v.trang_thai !== goc.trang_thai && v.trang_thai
            ? { trang_thai: v.trang_thai as TtGtd }
            : {}),
          ...(v.don_hang_id !== goc.don_hang_id ? { don_hang_id: v.don_hang_id || null } : {}),
          ...(ghiChu.trim() ? { ghi_chu: ghiChu.trim() } : {}),
        };
        if (!Object.keys(body).length) return xong();
        m.mutate(body);
      }}
      phu={
        <XungDotPhienBan
          loi={m.error}
          moi={l.version}
          dangDung={version}
          dung={() => {
            setVersion(l.version);
            m.reset();
          }}
        />
      }
    >
      <div className="rong">
        <CacTruong anThieu>
          <Truong ten="Tiêu đề">{l.tieu_de}</Truong>
          <Truong ten="Nội dung">{l.noi_dung}</Truong>
          <Truong ten="Tài liệu">{l.tai_lieu}</Truong>
          <Truong ten="Đồng ý chia sẻ thông tin">{l.dong_y_chia_se ? 'Có' : 'Chưa'}</Truong>
          <Truong ten="Nhật ký">
            {l.ghi_chu_dt ? <span style={{ whiteSpace: 'pre-line' }}>{l.ghi_chu_dt}</span> : null}
          </Truong>
        </CacTruong>
      </div>
      <OChon
        ten="Trạng thái"
        trong="—"
        luaChon={luaChon('TT_GTD')}
        value={v.trang_thai}
        onChange={(e) => setV((x) => ({ ...x, trang_thai: e.target.value }))}
      />
      {l.khach_hang_id ? (
        <ChonDon
          khachId={l.khach_hang_id}
          giaTri={v.don_hang_id}
          doi={(id) => setV((x) => ({ ...x, don_hang_id: id }))}
        />
      ) : null}
      <p className="mo rong">Gắn đơn thì trạng thái thành &quot;Khách đồng ý dùng&quot;.</p>
      <OVan
        ten="Thêm ghi chú"
        maxLength={500}
        value={ghiChu}
        onChange={(e) => setGhiChu(e.target.value)}
      />
    </Form>
  );
}

export function TrangLuotGioiThieu() {
  const coQuyen = useQuyen();
  const [tt, setTt] = useState('');
  const [maDt, setMaDt] = useState('');
  const [ky, setKy] = useState({ tu: '', den: '' });
  const ds = useQuery({
    queryKey: ['partner-referrals', tt, maDt, ky],
    queryFn: () =>
      lay(
        api.GET('/v1/partner-referrals', {
          params: {
            query: {
              trang_thai: (tt || undefined) as TtGtd | undefined,
              ma_dt: maDt || undefined,
              tu: ky.tu || undefined,
              den: ky.den || undefined,
            },
          },
        }),
      ),
  });
  return (
    <>
      <TieuDe ten="Khách gửi đối tác" phu="Theo dõi khách đã giới thiệu sang đối tác." />
      <LocNhanh ten="Trạng thái" luaChon={luaChon('TT_GTD')} value={tt} doi={setTt} />
      <ThanhLoc dang={[maDt, ky.tu, ky.den].filter(Boolean).length}>
        <ChonDoiTac giaTri={maDt} doi={setMaDt} trong="Tất cả" />
        <O
          ten="Gửi từ ngày"
          type="date"
          value={ky.tu}
          onChange={(e) => setKy((x) => ({ ...x, tu: e.target.value }))}
        />
        <O
          ten="Đến ngày"
          type="date"
          value={ky.den}
          onChange={(e) => setKy((x) => ({ ...x, den: e.target.value }))}
        />
      </ThanhLoc>
      <Tai q={ds}>
        {(d) => (
          <The>
            <Bang
              moTa="Danh sách khách gửi đối tác"
              rows={d.rows}
              rong="Chưa có lượt giới thiệu."
              cot={[
                { ten: 'Mã', o: (r) => r.code },
                { ten: 'Ngày gửi', o: (r) => ngay(r.ngay_gui) },
                {
                  ten: 'Khách',
                  o: (r) =>
                    r.khach_hang_id ? (
                      <Link href={`/customers/${r.khach_hang_id}`}>{r.ten_khach_hang ?? '—'}</Link>
                    ) : (
                      '—'
                    ),
                },
                { ten: 'Đối tác', o: (r) => r.ten_doi_tac ?? r.doi_tac_code ?? '—' },
                { ten: 'Dịch vụ', o: (r) => r.dich_vu ?? '—' },
                { ten: 'Người gửi', o: (r) => r.ten_nguoi_gui ?? '—' },
                {
                  ten: 'Trạng thái',
                  o: (r) => <TrangThai ma={r.trang_thai} nhan={nhan('TT_GTD', r.trang_thai)} />,
                },
                { ten: 'Đơn', o: (r) => r.ma_don ?? '—' },
                ...(coQuyen('DH_SUA')
                  ? [
                      {
                        ten: 'Thao tác',
                        o: (r: Luot) => (
                          <NutHop nut="Cập nhật" ten={`Cập nhật ${r.code}`}>
                            {(dong) => <FormLuot l={r} xong={dong} />}
                          </NutHop>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </The>
        )}
      </Tai>
    </>
  );
}
