'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
  OVan,
  Tai,
  TaiThem,
  The,
  TieuDe,
  TrangThai,
  Truong,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { hoacNull, nhan, tien } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useMe, useQuyen, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { FormGanDoanhNghiep, useSuaLienHe } from '../customers/lien-he';
import { TenNguoiGioiThieu } from '../doi-tac/ten';
import { useXemZalo, ZaloLienHe } from '../zalo/lien-he';

export function DanhSachLienHe() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const tre = useTre(q.trim());
  const ds = useDanhSach(['contacts', tre], (cursor) =>
    lay(api.GET('/v1/contacts', { params: { query: { q: tre || undefined, cursor } } })),
  );
  return (
    <>
      <TieuDe ten="Người liên hệ">
        <NutHop nut="Thêm người liên hệ" chinh>
          {(dong) => (
            <FormLienHe
              xong={(c) => {
                dong();
                router.push(`/contacts/${c.id}`);
              }}
            />
          )}
        </NutHop>
      </TieuDe>
      <div className="loc">
        <O ten="Tìm" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <The>
        <LoiHop loi={ds.error} />
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách người liên hệ"
            rows={ds.rows}
            cot={[
              {
                ten: 'Họ tên',
                o: (r) => (
                  <>
                    <Link href={`/contacts/${r.id}`}>{r.ho_ten ?? r.code}</Link>
                    {r.ngt_code ? <Nhan mau="chinh">Người giới thiệu</Nhan> : null}
                  </>
                ),
              },
              { ten: 'SĐT', o: (r) => r.sdt ?? '—' },
              { ten: 'Doanh nghiệp', o: (r) => r.doanh_nghiep ?? '—' },
              { ten: 'Cơ hội đang mở', so: true, o: (r) => r.co_hoi_mo },
              { ten: 'Phụ trách', o: (r) => r.ten_nguoi_phu_trach ?? '—' },
            ]}
          />
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}

function tuLienHe(c: S['Contact'] | undefined, nguoi: string) {
  return {
    ho_ten: c?.ho_ten ?? '',
    sdt: c?.sdt ?? '',
    email: c?.email ?? '',
    chuc_danh: c?.chuc_danh ?? '',
    dia_chi: c?.dia_chi ?? '',
    nguoi_phu_trach: c ? (c.nguoi_phu_trach ?? '') : nguoi,
    ghi_chu: c?.ghi_chu ?? '',
  };
}

const thanhBody = (v: ReturnType<typeof tuLienHe>): S['ContactInput'] => ({
  ho_ten: hoacNull(v.ho_ten),
  sdt: hoacNull(v.sdt),
  email: hoacNull(v.email),
  chuc_danh: hoacNull(v.chuc_danh),
  dia_chi: hoacNull(v.dia_chi),
  nguoi_phu_trach: v.nguoi_phu_trach || null,
  ghi_chu: hoacNull(v.ghi_chu),
});

function FormLienHe({ c, xong }: { c?: S['Contact']; xong: (c: S['Contact']) => void }) {
  const me = useMe();
  const [goc] = useState(() => tuLienHe(c, me.id));
  const [version] = useState(c?.version ?? 0);
  const [v, setV] = useState(goc);
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi(
    (body: S['ContactInput'], khoa) =>
      c
        ? lay(
            api.PATCH('/v1/contacts/{id}', {
              params: { path: { id: c.id }, header: { 'If-Match': `"${version}"` } },
              body,
            }),
          )
        : lay(api.POST('/v1/contacts', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    xong,
  );
  return (
    <Form
      nut="Lưu"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() => m.mutate(c ? thayDoi(thanhBody(v), thanhBody(goc)) : thanhBody(v))}
    >
      <O ten="Họ tên" required value={v.ho_ten} onChange={dat('ho_ten')} />
      <O ten="Số điện thoại" inputMode="tel" value={v.sdt} onChange={dat('sdt')} />
      <O ten="Email" type="email" value={v.email} onChange={dat('email')} />
      <O ten="Chức danh" value={v.chuc_danh} onChange={dat('chuc_danh')} />
      <O ten="Địa chỉ" value={v.dia_chi} onChange={dat('dia_chi')} />
      <ChonNhanVien
        ten="Người phụ trách"
        giaTri={v.nguoi_phu_trach}
        doi={(id) => setV((x) => ({ ...x, nguoi_phu_trach: id }))}
      />
      <OVan ten="Ghi chú" value={v.ghi_chu} onChange={dat('ghi_chu')} />
    </Form>
  );
}

export function ChiTietLienHe({ id }: { id: string }) {
  const coQuyen = useQuyen();
  const ganDuoc = useSuaLienHe() && coQuyen('KH_XEM');
  const xemZalo = useXemZalo();
  const q = useQuery({
    queryKey: ['contacts', id],
    queryFn: () => lay(api.GET('/v1/contacts/{id}', { params: { path: { id } } })),
  });
  return (
    <Tai q={q}>
      {({ lien_he: c, doanh_nghiep, co_hoi }) => (
        <>
          <TieuDe
            ten={c.ho_ten ?? c.code}
            phu={c.code}
            ve={{ href: '/contacts', nhan: 'Danh sách người liên hệ' }}
          >
            <NutHop nut="Sửa" ten="Sửa người liên hệ">
              {(dong) => <FormLienHe c={c} xong={dong} />}
            </NutHop>
          </TieuDe>
          <The ten="Thông tin">
            <CacTruong>
              <Truong ten="Số điện thoại">
                {c.sdt ? <a href={`tel:${c.sdt}`}>{c.sdt}</a> : null}
              </Truong>
              <Truong ten="Email">{c.email}</Truong>
              <Truong ten="Chức danh">{c.chuc_danh}</Truong>
              <Truong ten="Địa chỉ">{c.dia_chi}</Truong>
              <Truong ten="Phụ trách">{c.ten_nguoi_phu_trach}</Truong>
              <Truong ten="Người giới thiệu">
                {c.ngt_code ? <TenNguoiGioiThieu ma={c.ngt_code} /> : null}
              </Truong>
              <Truong ten="Ghi chú">{c.ghi_chu}</Truong>
            </CacTruong>
          </The>
          {xemZalo ? (
            <The ten="Zalo">
              <ZaloLienHe lienHeId={c.id} />
            </The>
          ) : null}
          <The ten="Doanh nghiệp">
            {ganDuoc ? (
              <div className="nhom-nut">
                <NutHop nut="Gắn doanh nghiệp" ten="Gắn vào doanh nghiệp">
                  {(dong) => <FormGanDoanhNghiep lienHeId={c.id} xong={dong} />}
                </NutHop>
              </div>
            ) : null}
            <Bang
              moTa="Doanh nghiệp của người liên hệ"
              rows={doanh_nghiep}
              rong="Chưa gắn doanh nghiệp."
              cot={[
                {
                  ten: 'Tên',
                  o: (d) =>
                    d.co_quyen ? <Link href={`/customers/${d.id}`}>{d.ten_dn}</Link> : d.ten_dn,
                },
                { ten: 'MST', o: (d) => d.mst ?? '—' },
                { ten: 'Vai trò', o: (d) => d.vai_tro ?? '—' },
              ]}
            />
          </The>
          <The ten="Cơ hội">
            <Bang
              moTa="Cơ hội của người liên hệ"
              rows={co_hoi}
              rong="Chưa có cơ hội."
              cot={[
                { ten: 'Tên', o: (r) => <Link href={`/leads/${r.id}`}>{r.ten_ch ?? r.code}</Link> },
                {
                  ten: 'Giai đoạn',
                  o: (r) => <TrangThai ma={r.giai_doan} nhan={nhan('GD_CH', r.giai_doan)} />,
                },
                { ten: 'Giá trị dự kiến', so: true, o: (r) => tien(r.gia_tri_du_kien) },
              ]}
            />
          </The>
        </>
      )}
    </Tai>
  );
}
