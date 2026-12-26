'use client';

/** Chế độ lương (`/v1/pay-profiles`). Sửa, xóa theo `duoc_sua`; ghi kèm `If-Match`, chỉ trường đã đổi. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import { Bang, Form, NutHop, O, OChon, OVan, Tai, The, XungDotPhienBan } from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { luaChon, ngay, nhan, phanTichTien, tien } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { NutXacNhan } from './chung';
import { soThapPhan, thangVn } from './quy-tac';

type Dong = S['PayProfileRow'];

const TIEN = [
  ['luong_cb', 'Lương cơ bản (₫)'],
  ['luong_hq', 'Lương hiệu quả (₫)'],
  ['tru_khac', 'Trừ khác (₫)'],
] as const;
const SO = [
  ['dinh_muc', 'Định mức hồ sơ', 1000],
  ['bhxh_pt', 'BHXH (%)', 100],
  ['quy_tet_pt', 'Quỹ Tết (%)', 100],
  ['phan_tram_nhom', '% doanh số nhóm', 100],
  ['so_npt', 'Người phụ thuộc', 20],
] as const;
const CHU = [
  'che_do_luong',
  'tu_thang',
  'cap_bac',
  'ngay_vao_lam',
  'bac_p2',
  'thu_viec_den',
  'cach_thue',
  'ghi_chu',
] as const;

const TRUONG = [...TIEN.map((x) => x[0]), ...SO.map((x) => x[0]), ...CHU, 'dong_bhxh'] as const;
type Truong = (typeof TRUONG)[number];
type Nhap = Record<Truong, string>;

const tuDong = (r: Dong | undefined): Nhap =>
  Object.fromEntries(
    TRUONG.map((k) => {
      const v = r?.[k];
      return [k, v === null || v === undefined ? '' : String(v)];
    }),
  ) as Nhap;

/** Giá trị gửi đi; `null` = ô trống. Trả `undefined` khi có ô sai. */
function raBody(v: Nhap): S['PayProfileUpdate'] | undefined {
  const out: Record<string, unknown> = {};
  for (const [k] of TIEN) {
    const r = phanTichTien(v[k]);
    if (r.loi) return undefined;
    out[k] = r.gia_tri;
  }
  for (const [k, , toiDa] of SO) {
    const n = soThapPhan(v[k], toiDa);
    if (n === undefined || ((k === 'dinh_muc' || k === 'so_npt') && n !== null && n % 1)) {
      return undefined;
    }
    out[k] = n;
  }
  for (const k of CHU) out[k] = v[k].trim() || null;
  out.dong_bhxh = v.dong_bhxh === '' ? null : v.dong_bhxh === 'true';
  return out as S['PayProfileUpdate'];
}

function FormCheDo({ r, xong }: { r?: Dong; xong: () => void }) {
  const [goc, setGoc] = useState(() => ({ v: tuDong(r), version: r?.version ?? 0 }));
  const [v, setV] = useState(goc.v);
  const [nv, setNv] = useState('');
  const m = useGhi((body: S['PayProfileUpdate'], khoa) => {
    if (r) {
      return lay(
        api.PATCH('/v1/pay-profiles/{id}', {
          params: { path: { id: r.id }, header: { 'If-Match': khop(goc.version) } },
          body,
        }),
      );
    }
    return lay(
      api.POST('/v1/pay-profiles', {
        params: { header: { 'Idempotency-Key': khoa } },
        body: { ...body, nhan_vien_id: nv },
      }),
    );
  }, xong);
  const moi = raBody(v);
  const dat = (k: Truong) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  return (
    <Form
      nut="Lưu chế độ"
      loi={m.error}
      dangGui={m.isPending}
      voHieu={!moi}
      onGui={() => {
        if (moi) m.mutate(r ? thayDoi(moi, raBody(goc.v)!) : moi);
      }}
    >
      {r ? null : (
        <ChonNhanVien ten="Nhân viên" trong="— Chọn —" required giaTri={nv} doi={setNv} />
      )}
      <OChon
        ten="Cách tính lương"
        trong="— Chưa chọn —"
        luaChon={luaChon('CHE_DO_LUONG')}
        value={v.che_do_luong}
        onChange={dat('che_do_luong')}
      />
      <O ten="Áp dụng từ tháng" type="month" value={v.tu_thang} onChange={dat('tu_thang')} />
      <O ten="Cấp bậc" maxLength={100} value={v.cap_bac} onChange={dat('cap_bac')} />
      <O ten="Bậc P2" maxLength={60} value={v.bac_p2} onChange={dat('bac_p2')} />
      {TIEN.map(([k, ten]) => (
        <O key={k} ten={ten} inputMode="numeric" value={v[k]} onChange={dat(k)} />
      ))}
      {SO.map(([k, ten]) => (
        <O key={k} ten={ten} inputMode="decimal" value={v[k]} onChange={dat(k)} />
      ))}
      <O ten="Ngày vào làm" type="date" value={v.ngay_vao_lam} onChange={dat('ngay_vao_lam')} />
      <O ten="Thử việc đến" type="date" value={v.thu_viec_den} onChange={dat('thu_viec_den')} />
      <OChon
        ten="Đóng BHXH"
        trong="— Theo mặc định —"
        luaChon={[
          { ma: 'true', nhan: 'Có' },
          { ma: 'false', nhan: 'Không' },
        ]}
        value={v.dong_bhxh}
        onChange={dat('dong_bhxh')}
      />
      <OChon
        ten="Cách tính thuế"
        trong="— Theo mặc định —"
        luaChon={luaChon('CACH_THUE')}
        value={v.cach_thue}
        onChange={dat('cach_thue')}
      />
      <OVan ten="Ghi chú" maxLength={500} value={v.ghi_chu} onChange={dat('ghi_chu')} />
      {!moi ? <p className="bao loi rong">Có ô số không hợp lệ.</p> : null}
      {r ? (
        <XungDotPhienBan
          loi={m.error}
          moi={r.version}
          dangDung={goc.version}
          dung={() => {
            const moiNhat = tuDong(r);
            // Giữ phần người dùng đã đổi, lấy bản mới cho phần còn lại.
            setV((x) => ({ ...moiNhat, ...thayDoi(x, goc.v) }));
            setGoc({ v: moiNhat, version: r.version });
            m.reset();
          }}
        />
      ) : null}
    </Form>
  );
}

function NutXoa({ r }: { r: Dong }) {
  const m = useGhi((version: number) =>
    lay(
      api.POST('/v1/pay-profiles/{id}:delete', {
        params: { path: { id: r.id }, header: { 'If-Match': khop(version) } },
      }),
    ),
  );
  return (
    <NutXacNhan
      nut="Xóa"
      ten="Xóa chế độ lương"
      nguyHiem
      loi={m.error}
      dangGui={m.isPending}
      moLai={() => m.reset()}
      gui={(xong) => m.mutate(r.version, { onSuccess: xong })}
    >
      <p className="rong">
        Xóa dòng chế độ {r.code} của {r.nhan_vien.ho_ten}.
      </p>
    </NutXacNhan>
  );
}

export function TabCheDo() {
  const q = useQuery({
    queryKey: ['pay-profiles'],
    queryFn: () => lay(api.GET('/v1/pay-profiles')),
  });
  return (
    <>
      <div className="nhom-nut">
        <NutHop nut="Thêm chế độ" ten="Thêm chế độ lương" chinh>
          {(dong) => <FormCheDo xong={dong} />}
        </NutHop>
      </div>
      <Tai q={q}>
        {({ data }) => (
          <The>
            <Bang
              moTa="Chế độ lương"
              rows={data}
              rong="Chưa có chế độ lương nào trong phạm vi."
              cot={[
                { ten: 'Mã', o: (r) => r.code },
                { ten: 'Nhân viên', o: (r) => r.nhan_vien.ho_ten },
                { ten: 'Từ tháng', o: (r) => (r.tu_thang ? thangVn(r.tu_thang) : '—') },
                { ten: 'Cách tính', o: (r) => nhan('CHE_DO_LUONG', r.che_do_luong) },
                { ten: 'Cấp bậc', o: (r) => r.cap_bac ?? '—' },
                { ten: 'Lương CB', so: true, o: (r) => tien(r.luong_cb) },
                { ten: 'Lương HQ', so: true, o: (r) => tien(r.luong_hq) },
                { ten: 'Vào làm', o: (r) => ngay(r.ngay_vao_lam) },
                {
                  ten: 'Thao tác',
                  o: (r) =>
                    r.duoc_sua ? (
                      <div className="nhom-nut">
                        <NutHop nut="Sửa" ten="Sửa chế độ lương">
                          {(dong) => <FormCheDo r={r} xong={dong} />}
                        </NutHop>
                        <NutXoa r={r} />
                      </div>
                    ) : (
                      '—'
                    ),
                },
              ]}
            />
          </The>
        )}
      </Tai>
    </>
  );
}
