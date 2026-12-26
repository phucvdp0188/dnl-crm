'use client';

/** Cài đặt lương 3P và đơn giá công đoạn (`/v1/pay-settings`, ghi cần `CAIDAT`, sửa kèm `If-Match`). */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Bang, Form, LoiHop, NutHop, O, OChon, OVan, Tai, The, TieuDe } from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { luaChon, nhan, phanTichTien, tien } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { KhongCoQuyen } from '../bang-viec/chung';
import { NutXacNhan } from '../luong/chung';
import { soThapPhan, tienCoDau } from '../luong/quy-tac';
import { TabCaiDat } from './chung';

type Luat = S['PayRule'];
type Gia = S['StageRate'];

const baGia = [
  { ma: 'true', nhan: 'Có' },
  { ma: 'false', nhan: 'Không' },
];
const chuBa = (v: boolean | null) => (v === null ? '' : String(v));
const raBa = (v: string) => (v === '' ? null : v === 'true');
const soNguyen = (s: string) =>
  !s.trim() ? null : /^\d{1,4}$/.test(s.trim()) ? Number(s) : undefined;
const tienNhap = (s: string) => {
  const r = phanTichTien(s);
  return r.loi ? undefined : r.gia_tri;
};

const tuLuat = (r?: Luat) => ({
  loai: r?.loai ?? 'tham_so',
  ma: r?.ma ?? '',
  ten: r?.ten ?? '',
  so_tien: r?.so_tien === null || r === undefined ? '' : String(r.so_tien),
  dieu_kien: r?.dieu_kien ?? '',
  tinh_theo_cong: chuBa(r?.tinh_theo_cong ?? null),
  dong_bhxh: chuBa(r?.dong_bhxh ?? null),
  chiu_thue: chuBa(r?.chiu_thue ?? null),
  tu_thang: r?.tu_thang ?? '',
  thu_tu: r?.thu_tu === null || r === undefined ? '' : String(r.thu_tu),
  kich_hoat: r?.kich_hoat ?? true,
  ghi_chu: r?.ghi_chu ?? '',
});

/** `undefined` khi có ô số sai. Số tham số được âm hoặc lẻ (tỷ lệ 10,5%). */
function raLuat(v: ReturnType<typeof tuLuat>): S['PayRuleCreate'] | undefined {
  const t = v.so_tien.trim();
  const so = !t
    ? null
    : /^-?\d+([.,]\d{1,2})?$/.test(t)
      ? Number(t.replace(',', '.'))
      : (tienCoDau(t) ?? undefined);
  const thu_tu = soNguyen(v.thu_tu);
  if (so === undefined || thu_tu === undefined) return undefined;
  return {
    loai: v.loai as Luat['loai'],
    ma: v.ma.trim(),
    ten: v.ten.trim(),
    so_tien: so,
    dieu_kien: v.dieu_kien.trim(),
    tinh_theo_cong: raBa(v.tinh_theo_cong),
    dong_bhxh: raBa(v.dong_bhxh),
    chiu_thue: raBa(v.chiu_thue),
    tu_thang: v.tu_thang || null,
    thu_tu,
    kich_hoat: v.kich_hoat,
    ghi_chu: v.ghi_chu.trim() || null,
  };
}

function FormLuat({ r, xong }: { r?: Luat; xong: () => void }) {
  const [goc] = useState(() => ({ v: tuLuat(r), version: r?.version ?? 0 }));
  const [v, setV] = useState(goc.v);
  const them = useGhi(
    (body: S['PayRuleCreate'], khoa) =>
      lay(
        api.POST('/v1/pay-settings/3p', { params: { header: { 'Idempotency-Key': khoa } }, body }),
      ),
    xong,
  );
  const sua = useGhi(
    (body: S['PayRuleUpdate']) =>
      lay(
        api.PATCH('/v1/pay-settings/3p/{id}', {
          params: { path: { id: r!.id! }, header: { 'If-Match': khop(goc.version) } },
          body,
        }),
      ),
    xong,
  );
  const moi = raLuat(v);
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  return (
    <Form
      nut="Lưu dòng"
      loi={them.error ?? sua.error}
      dangGui={them.isPending || sua.isPending}
      voHieu={!moi}
      onGui={() => {
        if (!moi) return;
        if (r) sua.mutate(thayDoi(moi, raLuat(goc.v)!));
        else them.mutate(moi);
      }}
    >
      <OChon ten="Loại" luaChon={luaChon('LOAI_L3P')} value={v.loai} onChange={dat('loai')} />
      <O ten="Mã" maxLength={60} value={v.ma} onChange={dat('ma')} />
      <O ten="Tên" maxLength={200} value={v.ten} onChange={dat('ten')} />
      <O
        ten="Số tiền hoặc giá trị số"
        inputMode="decimal"
        value={v.so_tien}
        onChange={dat('so_tien')}
      />
      <O
        ten="Điều kiện hoặc giá trị chữ"
        maxLength={1000}
        value={v.dieu_kien}
        onChange={dat('dieu_kien')}
      />
      <O ten="Áp dụng từ tháng" type="month" value={v.tu_thang} onChange={dat('tu_thang')} />
      <OChon
        ten="Tính theo ngày công"
        trong="—"
        luaChon={baGia}
        value={v.tinh_theo_cong}
        onChange={dat('tinh_theo_cong')}
      />
      <OChon
        ten="Đóng BHXH"
        trong="—"
        luaChon={baGia}
        value={v.dong_bhxh}
        onChange={dat('dong_bhxh')}
      />
      <OChon
        ten="Chịu thuế"
        trong="—"
        luaChon={baGia}
        value={v.chiu_thue}
        onChange={dat('chiu_thue')}
      />
      <O ten="Thứ tự" inputMode="numeric" value={v.thu_tu} onChange={dat('thu_tu')} />
      <label className="o-tick rong">
        <input
          type="checkbox"
          checked={v.kich_hoat}
          onChange={(e) => setV((x) => ({ ...x, kich_hoat: e.target.checked }))}
        />{' '}
        Đang dùng
      </label>
      <OVan ten="Ghi chú" maxLength={500} value={v.ghi_chu} onChange={dat('ghi_chu')} />
      {!moi ? <p className="bao loi rong">Có ô số không hợp lệ.</p> : null}
    </Form>
  );
}

function XoaLuat({ r }: { r: Luat }) {
  const m = useGhi((version: number) =>
    lay(
      api.POST('/v1/pay-settings/3p/{id}:delete', {
        params: { path: { id: r.id! }, header: { 'If-Match': khop(version) } },
      }),
    ),
  );
  return (
    <NutXacNhan
      nut="Xóa"
      ten="Xóa dòng cấu hình"
      nguyHiem
      loi={m.error}
      dangGui={m.isPending}
      moLai={() => m.reset()}
      gui={(xong) => m.mutate(r.version!, { onSuccess: xong })}
    >
      <p className="rong">Xóa dòng “{r.ten || r.ma}”.</p>
    </NutXacNhan>
  );
}

const O_TIEN = [
  ['cd1', 'Công đoạn 1 (₫)'],
  ['cd2', 'Công đoạn 2 (₫)'],
  ['cd3', 'Công đoạn 3 (₫)'],
  ['cd4', 'Công đoạn 4 (₫)'],
] as const;

const tuGia = (r?: Gia) => {
  const s = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));
  return {
    nhom_hs: r?.nhom_hs ?? '',
    ky_hieu: r?.ky_hieu ?? '',
    loai_da: r?.loai_da ?? '',
    cach_tinh: r?.cach_tinh ?? 'co_dinh',
    cd1: s(r?.cd1),
    cd2: s(r?.cd2),
    cd3: s(r?.cd3),
    cd4: s(r?.cd4),
    phan_tram_gia_ban: s(r?.phan_tram_gia_ban),
    tran_phan_tram: s(r?.tran_phan_tram),
    tu_ngay: r?.tu_ngay ?? '',
    thu_tu: s(r?.thu_tu),
    kich_hoat: r?.kich_hoat ?? true,
    ghi_chu: r?.ghi_chu ?? '',
  };
};

function raGia(v: ReturnType<typeof tuGia>): S['StageRateCreate'] | undefined {
  const [cd1, cd2, cd3, cd4] = O_TIEN.map(([k]) => tienNhap(v[k]));
  const phan_tram_gia_ban = soThapPhan(v.phan_tram_gia_ban, 100);
  const tran_phan_tram = soThapPhan(v.tran_phan_tram, 100);
  const thu_tu = soNguyen(v.thu_tu);
  if ([cd1, cd2, cd3, cd4, phan_tram_gia_ban, tran_phan_tram, thu_tu].includes(undefined)) {
    return undefined;
  }
  return {
    nhom_hs: v.nhom_hs.trim(),
    ky_hieu: v.ky_hieu.trim(),
    loai_da: v.loai_da.trim(),
    cach_tinh: v.cach_tinh as Gia['cach_tinh'],
    cd1,
    cd2,
    cd3,
    cd4,
    phan_tram_gia_ban,
    tran_phan_tram,
    tu_ngay: v.tu_ngay || null,
    thu_tu,
    kich_hoat: v.kich_hoat,
    ghi_chu: v.ghi_chu.trim() || null,
  };
}

function FormGia({ r, xong }: { r?: Gia; xong: () => void }) {
  const [goc] = useState(() => ({ v: tuGia(r), version: r?.version ?? 0 }));
  const [v, setV] = useState(goc.v);
  const them = useGhi(
    (body: S['StageRateCreate'], khoa) =>
      lay(
        api.POST('/v1/pay-settings/stage-rates', {
          params: { header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    xong,
  );
  const sua = useGhi(
    (body: S['StageRateUpdate']) =>
      lay(
        api.PATCH('/v1/pay-settings/stage-rates/{id}', {
          params: { path: { id: r!.id! }, header: { 'If-Match': khop(goc.version) } },
          body,
        }),
      ),
    xong,
  );
  const moi = raGia(v);
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  return (
    <Form
      nut="Lưu đơn giá"
      loi={them.error ?? sua.error}
      dangGui={them.isPending || sua.isPending}
      voHieu={!moi}
      onGui={() => {
        if (!moi) return;
        if (r) sua.mutate(thayDoi(moi, raGia(goc.v)!));
        else them.mutate(moi);
      }}
    >
      <O ten="Nhóm hồ sơ" required maxLength={100} value={v.nhom_hs} onChange={dat('nhom_hs')} />
      <OChon
        ten="Cách tính"
        luaChon={luaChon('CACH_TL')}
        value={v.cach_tinh}
        onChange={dat('cach_tinh')}
      />
      <O ten="Ký hiệu nhận diện" maxLength={500} value={v.ky_hieu} onChange={dat('ky_hieu')} />
      <O ten="Loại dự án" maxLength={500} value={v.loai_da} onChange={dat('loai_da')} />
      {O_TIEN.map(([k, ten]) => (
        <O key={k} ten={ten} inputMode="numeric" value={v[k]} onChange={dat(k)} />
      ))}
      <O
        ten="% giá bán"
        inputMode="decimal"
        value={v.phan_tram_gia_ban}
        onChange={dat('phan_tram_gia_ban')}
      />
      <O
        ten="Trần (%)"
        inputMode="decimal"
        value={v.tran_phan_tram}
        onChange={dat('tran_phan_tram')}
      />
      <O ten="Áp dụng từ ngày" type="date" value={v.tu_ngay} onChange={dat('tu_ngay')} />
      <O ten="Thứ tự" inputMode="numeric" value={v.thu_tu} onChange={dat('thu_tu')} />
      <label className="o-tick rong">
        <input
          type="checkbox"
          checked={v.kich_hoat}
          onChange={(e) => setV((x) => ({ ...x, kich_hoat: e.target.checked }))}
        />{' '}
        Đang dùng
      </label>
      <OVan ten="Ghi chú" maxLength={500} value={v.ghi_chu} onChange={dat('ghi_chu')} />
      {!moi ? <p className="bao loi rong">Có ô số không hợp lệ.</p> : null}
    </Form>
  );
}

function XoaGia({ r }: { r: Gia }) {
  const m = useGhi((version: number) =>
    lay(
      api.POST('/v1/pay-settings/stage-rates/{id}:delete', {
        params: { path: { id: r.id! }, header: { 'If-Match': khop(version) } },
      }),
    ),
  );
  return (
    <NutXacNhan
      nut="Xóa"
      ten="Xóa đơn giá"
      nguyHiem
      loi={m.error}
      dangGui={m.isPending}
      moLai={() => m.reset()}
      gui={(xong) => m.mutate(r.version!, { onSuccess: xong })}
    >
      <p className="rong">Xóa đơn giá nhóm “{r.nhom_hs}”.</p>
    </NutXacNhan>
  );
}

function NapMacDinh({
  duong,
}: {
  duong: '/v1/pay-settings/3p:init' | '/v1/pay-settings/stage-rates:init';
}) {
  const m = useGhi((_: void, khoa) =>
    lay(api.POST(duong, { params: { header: { 'Idempotency-Key': khoa } } })),
  );
  return (
    <>
      <p className="mo">Đang dùng bộ mặc định. Nạp vào bảng thì mới sửa được từng dòng.</p>
      <button type="button" disabled={m.isPending} onClick={() => m.mutate()}>
        Nạp bộ mặc định
      </button>
      <LoiHop loi={m.error} />
    </>
  );
}

function BangLuat() {
  const q = useQuery({
    queryKey: ['pay-settings', '3p'],
    queryFn: () => lay(api.GET('/v1/pay-settings/3p')),
  });
  return (
    <The
      ten="Lương 3P"
      hanhDong={
        <NutHop nut="Thêm dòng" ten="Thêm dòng cấu hình">
          {(dong) => <FormLuat xong={dong} />}
        </NutHop>
      }
    >
      <Tai q={q}>
        {(d) => (
          <>
            {d.mac_dinh ? <NapMacDinh duong="/v1/pay-settings/3p:init" /> : null}
            <Bang
              moTa="Cấu hình lương 3P"
              rows={d.data.map((r, i) => ({ ...r, id: r.id ?? `md-${i}`, ma_dong: r.id }))}
              toiDa={20}
              cot={[
                { ten: 'Loại', o: (r) => nhan('LOAI_L3P', r.loai) },
                { ten: 'Mã', o: (r) => r.ma || '—' },
                { ten: 'Tên', o: (r) => r.ten },
                {
                  ten: 'Số',
                  so: true,
                  o: (r) =>
                    r.so_tien === null ? '—' : new Intl.NumberFormat('vi-VN').format(r.so_tien),
                },
                { ten: 'Điều kiện', o: (r) => r.dieu_kien || '—' },
                { ten: 'Từ tháng', o: (r) => r.tu_thang ?? '—' },
                { ten: 'Dùng', o: (r) => (r.kich_hoat ? 'Có' : 'Không') },
                {
                  ten: 'Thao tác',
                  o: (r) => {
                    if (!r.ma_dong) return '—';
                    const goc = { ...r, id: r.ma_dong };
                    return (
                      <div className="nhom-nut">
                        <NutHop nut="Sửa" ten="Sửa dòng cấu hình">
                          {(dong) => <FormLuat r={goc} xong={dong} />}
                        </NutHop>
                        <XoaLuat r={goc} />
                      </div>
                    );
                  },
                },
              ]}
            />
          </>
        )}
      </Tai>
    </The>
  );
}

function BangGia() {
  const q = useQuery({
    queryKey: ['pay-settings', 'stage-rates'],
    queryFn: () => lay(api.GET('/v1/pay-settings/stage-rates')),
  });
  return (
    <The
      ten="Đơn giá công đoạn"
      hanhDong={
        <NutHop nut="Thêm đơn giá" ten="Thêm đơn giá công đoạn">
          {(dong) => <FormGia xong={dong} />}
        </NutHop>
      }
    >
      <Tai q={q}>
        {(d) => (
          <>
            {d.mac_dinh ? <NapMacDinh duong="/v1/pay-settings/stage-rates:init" /> : null}
            <Bang
              moTa="Đơn giá công đoạn"
              rows={d.data.map((r, i) => ({ ...r, id: r.id ?? `md-${i}`, ma_dong: r.id }))}
              cot={[
                { ten: 'Nhóm hồ sơ', o: (r) => r.nhom_hs },
                { ten: 'Cách tính', o: (r) => nhan('CACH_TL', r.cach_tinh) },
                ...O_TIEN.map(([k], i) => ({
                  ten: `CĐ${i + 1}`,
                  so: true,
                  o: (r: Gia) => tien(r[k]),
                })),
                { ten: '% giá bán', so: true, o: (r) => r.phan_tram_gia_ban ?? '—' },
                { ten: 'Dùng', o: (r) => (r.kich_hoat ? 'Có' : 'Không') },
                {
                  ten: 'Thao tác',
                  o: (r) => {
                    if (!r.ma_dong) return '—';
                    const goc = { ...r, id: r.ma_dong };
                    return (
                      <div className="nhom-nut">
                        <NutHop nut="Sửa" ten="Sửa đơn giá">
                          {(dong) => <FormGia r={goc} xong={dong} />}
                        </NutHop>
                        <XoaGia r={goc} />
                      </div>
                    );
                  },
                },
              ]}
            />
          </>
        )}
      </Tai>
    </The>
  );
}

export function TrangCaiDatLuong() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Cài đặt" />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? (
        <>
          <BangLuat />
          <BangGia />
        </>
      ) : (
        <KhongCoQuyen viec="sửa cài đặt lương" />
      )}
    </>
  );
}
