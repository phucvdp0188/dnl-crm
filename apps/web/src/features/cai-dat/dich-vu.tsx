'use client';

/**
 * Dịch vụ và bảng giá (`CH_DichVu`, S53): `CAIDAT` thêm, sửa, ngừng, xóa. Dòng giá riêng của một khách
 * cần thêm `KH_PHI` (API không trả dòng đó cho người thiếu quyền). Giá mới chỉ áp cho lần lập sau.
 */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { ChonDoiTac, ChonKhach } from '../../components/chon';
import {
  Bang,
  Form,
  LocNhanh,
  Nhan,
  NutHop,
  O,
  OChon,
  OVan,
  Tai,
  The,
  ThanhLoc,
  TieuDe,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { luaChon, nhan, tien } from '../../lib/dinh-dang';
import { useGhi, useQuyen, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { KhongCoQuyen } from '../bang-viec/chung';
import { TabCaiDat } from './chung';
import {
  bodyDichVu,
  kiemDichVu,
  laGiaRieng,
  NHOM_O_DV,
  tuDichVu,
  viLoiDichVu,
  type DichVu,
  type FormDv,
  type ODv,
} from './quy-tac';

function OTheoKieu({
  o,
  v,
  dat,
  khoa,
}: {
  o: ODv;
  v: FormDv;
  dat: (k: ODv['k'], gt: string) => void;
  khoa: boolean;
}) {
  const gt = v[o.k];
  if (o.k === 'doi_tac_code') {
    return <ChonDoiTac ten={o.ten} giaTri={gt} disabled={khoa} doi={(ma) => dat(o.k, ma)} />;
  }
  switch (o.kieu) {
    case 'chon':
      return (
        <OChon
          ten={o.ten}
          trong="— Không chọn —"
          luaChon={luaChon(o.enum!)}
          value={gt}
          disabled={khoa}
          onChange={(e) => dat(o.k, e.target.value)}
        />
      );
    case 'van':
      return (
        <OVan
          ten={o.ten}
          maxLength={o.toiDa}
          value={gt}
          disabled={khoa}
          onChange={(e) => dat(o.k, e.target.value)}
        />
      );
    case 'tick':
      return (
        <label className="tick">
          <input
            type="checkbox"
            checked={gt === 'co'}
            disabled={khoa}
            onChange={(e) => dat(o.k, e.target.checked ? 'co' : 'khong')}
          />{' '}
          {o.ten}
        </label>
      );
    case 'tick3':
      return (
        <OChon
          ten={o.ten}
          trong="— Theo mặc định —"
          luaChon={[
            { ma: 'co', nhan: 'Có' },
            { ma: 'khong', nhan: 'Không' },
          ]}
          value={gt}
          disabled={khoa}
          onChange={(e) => dat(o.k, e.target.value)}
        />
      );
    case 'so':
    case 'tien':
      return (
        <O
          ten={o.ten}
          inputMode="numeric"
          value={gt}
          disabled={khoa}
          onChange={(e) => dat(o.k, e.target.value)}
        />
      );
    default:
      return (
        <O
          ten={o.ten}
          maxLength={o.toiDa}
          required={o.k === 'ten_dv'}
          value={gt}
          disabled={khoa}
          onChange={(e) => dat(o.k, e.target.value)}
        />
      );
  }
}

function FormDichVu({ r, xong }: { r?: DichVu; xong: () => void }) {
  const coQuyen = useQuyen();
  const coKhPhi = coQuyen('KH_PHI');
  const coGiaNhap = coQuyen('GIA_NHAP');
  const [goc] = useState(() => tuDichVu(r));
  const [v, setV] = useState<FormDv>(goc);
  const [version, setVersion] = useState(r?.version ?? 0);
  const [maDv, setMaDv] = useState('');
  const [linhVuc, setLinhVuc] = useState('');
  const [khach, setKhach] = useState('');
  const [loiForm, setLoiForm] = useState<string | null>(null);
  const dat = (k: ODv['k'], gt: string) => setV((x) => ({ ...x, [k]: gt }));
  const m = useGhi((body: Record<string, unknown>, khoa) => {
    if (r) {
      return lay(
        api.PATCH('/v1/services/{id}', {
          params: { path: { id: r.id }, header: { 'If-Match': khop(version) } },
          body: body as S['ServiceUpdate'],
        }),
      );
    }
    return lay(
      api.POST('/v1/services', {
        params: { header: { 'Idempotency-Key': khoa } },
        body: body as S['ServiceCreate'],
      }),
    );
  }, xong);
  const nhom = NHOM_O_DV.map((n) => ({
    ...n,
    // Không có GIA_NHAP thì API ẩn cột này: không hiện và không gửi, kẻo ghi đè thành rỗng.
    o: n.o.filter((o) => !o.nhay || coGiaNhap),
  })).filter((n) => n.o.length);
  return (
    <Form
      nut="Lưu"
      dangGui={m.isPending}
      loi={loiForm ? new Error(loiForm) : viLoiDichVu(m.error)}
      phu={
        r ? (
          <XungDotPhienBan
            loi={m.error}
            moi={r.version}
            dangDung={version}
            dung={() => {
              setVersion(r.version);
              m.reset();
            }}
          />
        ) : null
      }
      onGui={() => {
        const l = kiemDichVu(v, r ? null : { ma_dv: maDv });
        setLoiForm(l);
        if (l) return;
        const moi = bodyDichVu(v);
        if (r) {
          const gui = thayDoi(moi, bodyDichVu(goc));
          if (!Object.keys(gui).length) return xong();
          return m.mutate(gui);
        }
        if (!coGiaNhap) {
          for (const n of NHOM_O_DV) for (const o of n.o) if (o.nhay) delete moi[o.k];
        }
        m.mutate({
          ...moi,
          ma_dv: maDv.trim(),
          linh_vuc: linhVuc || null,
          khach_hang_id: khach || null,
        });
      }}
    >
      {r ? (
        <p className="rong mo">
          Mã <strong>{r.ma_dv}</strong>
          {r.khach_hang_id ? ' · giá riêng của một khách' : ''} không đổi được sau khi tạo. Giá mới
          chỉ áp cho lần lập sau; đơn, báo giá đã lập giữ giá cũ.
        </p>
      ) : (
        <>
          <O
            ten="Mã dịch vụ"
            required
            maxLength={50}
            value={maDv}
            onChange={(e) => setMaDv(e.target.value)}
          />
          <OChon
            ten="Lĩnh vực"
            trong="— Chung —"
            luaChon={luaChon('LINH_VUC')}
            value={linhVuc}
            onChange={(e) => setLinhVuc(e.target.value)}
          />
          {coKhPhi ? (
            <ChonKhach ten="Giá riêng cho khách" giaTri={khach} doi={setKhach} />
          ) : (
            <p className="rong mo">
              Giá riêng cho một khách cần thêm quyền KH_PHI (Quản lý hoặc Admin); bạn chỉ thêm được
              dòng giá chung.
            </p>
          )}
        </>
      )}
      {nhom.map((n) => (
        <fieldset key={n.ten} className="rong nhom-o">
          <legend>{n.ten}</legend>
          <div className="luoi-o">
            {n.o.map((o) => (
              <OTheoKieu key={o.k} o={o} v={v} dat={dat} khoa={false} />
            ))}
          </div>
        </fieldset>
      ))}
    </Form>
  );
}

function ThaoTac({ r }: { r: DichVu }) {
  const coKhPhi = useQuyen()('KH_PHI');
  const xoa = useGhi(() =>
    lay(
      api.DELETE('/v1/services/{id}', {
        params: { path: { id: r.id }, header: { 'If-Match': khop(r.version) } },
      }),
    ),
  );
  const ten = `${r.ma_dv} ${r.ten_dv}`;
  const thieuQuyen = laGiaRieng(r) && !coKhPhi;
  return (
    <div className="nhom-nut">
      <NutHop nut="Sửa" ten={`Sửa dịch vụ ${r.ma_dv}`}>
        {(dong) => <FormDichVu r={r} xong={dong} />}
      </NutHop>
      <NutHop nut="Xóa" ten={`Xóa dịch vụ ${r.ma_dv}`} nguyHiem>
        {(dong) => (
          <Form
            nut="Xóa dịch vụ"
            dangGui={xoa.isPending}
            voHieu={thieuQuyen}
            loi={viLoiDichVu(xoa.error)}
            onGui={() => xoa.mutate(undefined, { onSuccess: dong })}
          >
            <p className="rong">
              Xóa dòng “{ten}” khỏi bảng giá? Báo giá, đơn đã lập vẫn giữ giá cũ. Nếu dịch vụ đã
              dùng thì nên bỏ chọn “Đang bán” (ngừng) thay vì xóa.
            </p>
          </Form>
        )}
      </NutHop>
    </div>
  );
}

export function TrangDichVu() {
  const coQuyen = useQuyen();
  const sua = coQuyen('CAIDAT');
  const [q, setQ] = useState('');
  const [nhomDv, setNhomDv] = useState('');
  const [trang, setTrang] = useState('');
  const tre = useTre(q.trim());
  const ds = useQuery({
    queryKey: ['services', 'quan-ly', tre, nhomDv, trang],
    queryFn: () =>
      lay(
        api.GET('/v1/services', {
          params: {
            query: {
              quan_ly: true,
              q: tre || undefined,
              nhom_dv: (nhomDv || undefined) as 'khac' | undefined,
              kich_hoat: trang === '' ? undefined : trang === 'dang_ban',
            },
          },
        }),
      ) as unknown as Promise<{ rows: DichVu[] }>,
    enabled: sua,
  });
  return (
    <>
      <TieuDe
        ten="Dịch vụ và giá"
        phu="Bảng giá dùng cho báo giá, đơn hàng và lập phí. Giá mới chỉ áp cho lần lập sau."
      >
        {sua ? (
          <NutHop nut="Thêm dịch vụ" ten="Thêm dịch vụ" chinh>
            {(dong) => <FormDichVu xong={dong} />}
          </NutHop>
        ) : null}
      </TieuDe>
      <TabCaiDat />
      {!sua ? (
        <KhongCoQuyen viec="quản lý dịch vụ và giá" />
      ) : (
        <>
          <ThanhLoc
            dang={[nhomDv].filter(Boolean).length}
            tim={<O ten="Tìm" type="search" value={q} onChange={(e) => setQ(e.target.value)} />}
          >
            <OChon
              ten="Nhóm dịch vụ"
              trong="Tất cả"
              luaChon={luaChon('NHOM_DV')}
              value={nhomDv}
              onChange={(e) => setNhomDv(e.target.value)}
            />
          </ThanhLoc>
          <LocNhanh
            ten="Trạng thái bán"
            luaChon={[
              { ma: 'dang_ban', nhan: 'Đang bán' },
              { ma: 'ngung', nhan: 'Đã ngừng' },
            ]}
            value={trang}
            doi={setTrang}
          />
          <Tai q={ds}>
            {(d) => (
              <The>
                <Bang
                  moTa="Dịch vụ và giá"
                  rows={d.rows}
                  rong="Chưa có dịch vụ nào khớp."
                  cot={[
                    { ten: 'Mã', o: (r) => r.ma_dv },
                    {
                      ten: 'Dịch vụ',
                      o: (r) => (
                        <>
                          {r.ten_dv}
                          {r.khach_hang_id ? (
                            <>
                              {' '}
                              <Nhan mau="chinh">Giá riêng</Nhan>{' '}
                              <Link href={`/customers/${r.khach_hang_id}`}>Mở khách</Link>
                            </>
                          ) : null}
                        </>
                      ),
                    },
                    { ten: 'Nhóm', o: (r) => nhan('NHOM_DV', r.nhom_dv) },
                    { ten: 'Cách tính', o: (r) => nhan('CACH_TINH', r.cach_tinh_phi) },
                    { ten: 'Chu kỳ', o: (r) => nhan('CHU_KY_THU', r.chu_ky_thu) },
                    { ten: 'Đơn giá', so: true, o: (r) => tien(r.don_gia) },
                    {
                      ten: 'Trạng thái',
                      o: (r) =>
                        r.kich_hoat ? <Nhan mau="tot">Đang bán</Nhan> : <Nhan>Đã ngừng</Nhan>,
                    },
                    { ten: 'Thao tác', o: (r) => <ThaoTac r={r} /> },
                  ]}
                />
              </The>
            )}
          </Tai>
        </>
      )}
    </>
  );
}
