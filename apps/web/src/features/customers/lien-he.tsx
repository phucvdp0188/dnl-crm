'use client';

/** Người liên hệ của một khách: gắn, sửa quan hệ, đặt đầu mối chính, gỡ (`Leads.js:lk_khSave_`). */
import { BANG_KENH_MAC_DINH, type LoaiTinKhach } from '@dnl/domain';
import Link from 'next/link';
import { useId, useState } from 'react';
import { ChonKhach, ChonLienHe } from '../../components/chon';
import { Bang, Form, LoiHop, Nhan, NutHop, O, OChon, OVan, The } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { hoacNull } from '../../lib/dinh-dang';
import { useGhi, useMe, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { useXemZalo, ZaloLienHe } from '../zalo/lien-he';

export type DongLienHe = S['Customer360']['lien_he'][number];

const LOAI_TIN = (Object.keys(BANG_KENH_MAC_DINH) as LoaiTinKhach[])
  .filter((k) => BANG_KENH_MAC_DINH[k].nhom === 'kh')
  .map((ma) => ({ ma: ma as string, nhan: BANG_KENH_MAC_DINH[ma].ten }));

/** Gợi ý vai trò (`Leads.js:VAI_TRO_LH_MD`); vẫn gõ tự do được. */
const VAI_TRO_GOI_Y = [
  'Chủ DN',
  'Giám đốc',
  'Kế toán',
  'Thủ quỹ',
  'Nhân sự',
  'Người nhận hàng / chứng từ',
  'Khác',
];

/** Sửa người liên hệ của khách: nhân viên có `KH_SUA` hoặc `CO_HOI`. */
export function useSuaLienHe() {
  const me = useMe();
  const coQuyen = useQuyen();
  return me.actor_type === 'staff' && (coQuyen('KH_SUA') || coQuyen('CO_HOI'));
}

function tuQuanHe(l: DongLienHe | undefined) {
  return {
    vai_tro: l?.vai_tro ?? '',
    nhan_tb: l?.nhan_tb ?? false,
    ghi_chu: l?.ghi_chu ?? '',
    loai_tin: l?.loai_tin ?? [],
    kenh_tin: l?.kenh_tin ?? '',
    la_chinh: l?.la_chinh ?? false,
  };
}
type QuanHe = ReturnType<typeof tuQuanHe>;

const thanhQuanHe = (v: QuanHe): S['CustomerContactUpdate'] => ({
  vai_tro: hoacNull(v.vai_tro),
  nhan_tb: v.nhan_tb,
  ghi_chu: hoacNull(v.ghi_chu),
  loai_tin: v.loai_tin.length
    ? LOAI_TIN.map((t) => t.ma).filter((ma) => v.loai_tin.includes(ma))
    : null,
  kenh_tin: (v.kenh_tin || null) as S['CustomerContactUpdate']['kenh_tin'],
});

function FormQuanHe({
  khachId,
  l,
  xong,
}: {
  khachId: string;
  /** Không có: gắn thêm người mới. */
  l?: DongLienHe;
  xong: () => void;
}) {
  const coChonCu = useQuyen()('CO_HOI');
  const idVaiTro = useId();
  const [goc] = useState(() => tuQuanHe(l));
  const [version] = useState(l?.version ?? null);
  const [v, setV] = useState(goc);
  const [chonId, setChonId] = useState('');
  const [moi, setMoi] = useState({ ho_ten: '', sdt: '', email: '', chuc_danh: '' });
  const m = useGhi((_: void, khoa) => {
    // Đã có dòng liên kết thì sửa; đầu mối chính chưa có dòng (`version` null) thì gắn.
    if (l && version !== null) {
      const doi: S['CustomerContactUpdate'] = thayDoi(thanhQuanHe(v), thanhQuanHe(goc));
      if (v.la_chinh && !goc.la_chinh) doi.la_chinh = true;
      return lay(
        api.PATCH('/v1/customers/{id}/contacts/{lienHeId}', {
          params: {
            path: { id: khachId, lienHeId: l.lien_he_id },
            header: { 'If-Match': `"${version}"` },
          },
          body: doi,
        }),
      );
    }
    const nguoi: S['CustomerContactCreate'] = l
      ? { lien_he_id: l.lien_he_id }
      : chonId
        ? { lien_he_id: chonId }
        : {
            moi: {
              ho_ten: moi.ho_ten.trim(),
              sdt: hoacNull(moi.sdt),
              email: hoacNull(moi.email),
              chuc_danh: hoacNull(moi.chuc_danh),
            },
          };
    return lay(
      api.POST('/v1/customers/{id}/contacts', {
        params: { path: { id: khachId }, header: { 'Idempotency-Key': khoa } },
        body: { ...nguoi, ...thanhQuanHe(v), la_chinh: v.la_chinh },
      }),
    );
  }, xong);
  const datMoi = (k: keyof typeof moi) => (e: { target: { value: string } }) =>
    setMoi((x) => ({ ...x, [k]: e.target.value }));
  return (
    <Form nut="Lưu" dangGui={m.isPending} loi={m.error} onGui={() => m.mutate()}>
      {l ? (
        <p className="rong">{[l.ho_ten, l.sdt].filter(Boolean).join(' · ')}</p>
      ) : (
        <>
          {coChonCu ? <ChonLienHe giaTri={chonId} doi={setChonId} /> : null}
          {chonId ? null : (
            <>
              <O ten="Họ tên người mới" required value={moi.ho_ten} onChange={datMoi('ho_ten')} />
              <O ten="Số điện thoại" inputMode="tel" value={moi.sdt} onChange={datMoi('sdt')} />
              <O ten="Email" type="email" value={moi.email} onChange={datMoi('email')} />
              <O ten="Chức danh" value={moi.chuc_danh} onChange={datMoi('chuc_danh')} />
            </>
          )}
        </>
      )}
      <O
        ten="Vai trò"
        list={idVaiTro}
        maxLength={60}
        value={v.vai_tro}
        onChange={(e) => setV((x) => ({ ...x, vai_tro: e.target.value }))}
      />
      <datalist id={idVaiTro}>
        {VAI_TRO_GOI_Y.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      <OChon
        ten="Kênh nhận tin"
        trong="Theo cài đặt (Zalo và email)"
        luaChon={[
          { ma: 'Chỉ Email', nhan: 'Chỉ Email' },
          { ma: 'Chỉ Zalo', nhan: 'Chỉ Zalo' },
        ]}
        value={v.kenh_tin}
        onChange={(e) => setV((x) => ({ ...x, kenh_tin: e.target.value }))}
      />
      <label className="rong">
        <input
          type="checkbox"
          checked={v.nhan_tb}
          onChange={(e) => setV((x) => ({ ...x, nhan_tb: e.target.checked }))}
        />{' '}
        Nhận thông báo
      </label>
      <label className="rong">
        <input
          type="checkbox"
          checked={v.la_chinh}
          // Muốn đổi đầu mối chính thì đặt người khác, không bỏ trống được.
          disabled={goc.la_chinh}
          onChange={(e) => setV((x) => ({ ...x, la_chinh: e.target.checked }))}
        />{' '}
        Đầu mối chính
      </label>
      <fieldset className="rong o">
        <legend>Loại tin nhận (không chọn: theo vai trò)</legend>
        {LOAI_TIN.map((t) => (
          <label key={t.ma} style={{ display: 'block' }}>
            <input
              type="checkbox"
              checked={v.loai_tin.includes(t.ma)}
              onChange={(e) =>
                setV((x) => ({
                  ...x,
                  loai_tin: e.target.checked
                    ? [...x.loai_tin, t.ma]
                    : x.loai_tin.filter((ma) => ma !== t.ma),
                }))
              }
            />{' '}
            {t.nhan}
          </label>
        ))}
      </fieldset>
      <OVan
        ten="Ghi chú"
        maxLength={500}
        value={v.ghi_chu}
        onChange={(e) => setV((x) => ({ ...x, ghi_chu: e.target.value }))}
      />
    </Form>
  );
}

function XacNhanGo({ khachId, l, dong }: { khachId: string; l: DongLienHe; dong: () => void }) {
  const m = useGhi(
    () =>
      lay(
        api.DELETE('/v1/customers/{id}/contacts/{lienHeId}', {
          params: { path: { id: khachId, lienHeId: l.lien_he_id } },
        }),
      ),
    dong,
  );
  return (
    <div className="luoi-o">
      <p>Gỡ {l.ho_ten} khỏi khách này? Người này vẫn còn trong danh bạ.</p>
      <LoiHop loi={m.error} />
      <div className="nhom-nut">
        <button
          type="button"
          className="nguy-hiem"
          disabled={m.isPending}
          onClick={() => m.mutate()}
        >
          {m.isPending ? 'Đang gửi…' : 'Gỡ'}
        </button>
        <button type="button" onClick={dong}>
          Hủy
        </button>
      </div>
    </div>
  );
}

export function TheLienHeKhach({ khachId, rows }: { khachId: string; rows: DongLienHe[] }) {
  const coQuyen = useQuyen();
  const sua = useSuaLienHe();
  const zalo = useXemZalo();
  return (
    <The ten="Người liên hệ">
      {sua ? (
        <div className="nhom-nut">
          <NutHop nut="Gắn người liên hệ" ten="Gắn người liên hệ">
            {(dong) => <FormQuanHe khachId={khachId} xong={dong} />}
          </NutHop>
        </div>
      ) : null}
      <Bang
        toiDa={5}
        moTa="Người liên hệ của khách"
        rows={rows.map((l) => ({ ...l, id: l.lien_he_id }))}
        cot={[
          {
            ten: 'Họ tên',
            o: (l) => (
              <>
                {coQuyen('CO_HOI') ? <Link href={`/contacts/${l.id}`}>{l.ho_ten}</Link> : l.ho_ten}
                {l.la_chinh ? <Nhan mau="chinh">Đầu mối chính</Nhan> : null}
              </>
            ),
          },
          { ten: 'SĐT', o: (l) => l.sdt ?? '—' },
          { ten: 'Vai trò', o: (l) => l.vai_tro ?? '—' },
          { ten: 'Nhận tin', o: (l) => (l.nhan_tb ? 'Có' : '—') },
          {
            ten: 'Loại tin',
            o: (l) =>
              l.loai_tin?.length
                ? l.loai_tin.map((m) => LOAI_TIN.find((t) => t.ma === m)?.nhan ?? m).join(', ')
                : '—',
          },
          { ten: 'Kênh', o: (l) => l.kenh_tin ?? '—' },
          { ten: 'Ghi chú', o: (l) => l.ghi_chu ?? '—' },
          ...(sua || zalo
            ? [
                {
                  ten: 'Thao tác',
                  o: (l: DongLienHe) => (
                    <div className="nhom-nut">
                      {zalo ? (
                        <NutHop nut="Zalo" ten={`Zalo của ${l.ho_ten}`}>
                          {() => <ZaloLienHe lienHeId={l.lien_he_id} />}
                        </NutHop>
                      ) : null}
                      {sua ? (
                        <>
                          <NutHop nut="Sửa quan hệ" ten={`Sửa quan hệ với ${l.ho_ten}`}>
                            {(dong) => <FormQuanHe khachId={khachId} l={l} xong={dong} />}
                          </NutHop>
                          <NutHop nut="Gỡ" ten={`Gỡ ${l.ho_ten}`} nguyHiem>
                            {(dong) => <XacNhanGo khachId={khachId} l={l} dong={dong} />}
                          </NutHop>
                        </>
                      ) : null}
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />
    </The>
  );
}

/** Từ hồ sơ người liên hệ: gắn người này vào một doanh nghiệp khác. */
export function FormGanDoanhNghiep({ lienHeId, xong }: { lienHeId: string; xong: () => void }) {
  const [khachId, setKhachId] = useState('');
  const [vaiTro, setVaiTro] = useState('');
  const m = useGhi(
    (_: void, khoa) =>
      lay(
        api.POST('/v1/customers/{id}/contacts', {
          params: { path: { id: khachId }, header: { 'Idempotency-Key': khoa } },
          body: { lien_he_id: lienHeId, vai_tro: hoacNull(vaiTro) },
        }),
      ),
    xong,
  );
  return (
    <Form nut="Gắn" dangGui={m.isPending} loi={m.error} onGui={() => m.mutate()}>
      <ChonKhach required giaTri={khachId} doi={setKhachId} />
      <O ten="Vai trò" maxLength={60} value={vaiTro} onChange={(e) => setVaiTro(e.target.value)} />
    </Form>
  );
}
