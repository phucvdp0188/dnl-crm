'use client';

/** Một biên bản hồ sơ cho khách: Nháp (sửa đầu biên bản, danh mục) → Đã bàn giao. */
import { chuan_dong_ho_so } from '@dnl/domain';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ChonNhanVien } from '../../components/chon';
import {
  Bang,
  CacTruong,
  Form,
  Gap,
  Nhan,
  O,
  OChon,
  OVan,
  Tai,
  The,
  ThongBaoTot,
  TieuDe,
  Truong,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { useBanNhap } from '../../lib/ban-nhap';
import { hoacNull, luaChon, ngay, nhan } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { MAU_TRANG_THAI, NutPdf, NutXacNhan, TheFileKy } from './chung';
import { GOI_Y_KY, MAU_KY } from './ho-so';

type BienBan = S['CustomerHandover'];
type Dong = S['HandoverRow'];

const tu = (b: BienBan) => ({
  ly_do: b.ly_do as string,
  ngay_ban_giao: b.ngay_ban_giao,
  tu_ky: b.tu_ky ?? '',
  den_ky: b.den_ky ?? '',
  nguoi_giao: b.nguoi_giao ?? '',
  ben_nhan: b.ben_nhan ?? '',
  chuc_vu_nhan: b.chuc_vu_nhan ?? '',
  sdt_nhan: b.sdt_nhan ?? '',
  chi_tiet: b.chi_tiet,
  cam_ket: b.cam_ket ?? '',
  ghi_chu: b.ghi_chu ?? '',
});

function than(doi: Partial<ReturnType<typeof tu>>): S['CustomerHandoverUpdate'] {
  const ra: S['CustomerHandoverUpdate'] = {};
  if (doi.ly_do) ra.ly_do = doi.ly_do as S['CustomerHandoverReason'];
  if (doi.ngay_ban_giao) ra.ngay_ban_giao = doi.ngay_ban_giao;
  if (doi.nguoi_giao !== undefined) ra.nguoi_giao = doi.nguoi_giao || null;
  if (doi.chi_tiet) ra.chi_tiet = doi.chi_tiet;
  const chu = [
    'tu_ky',
    'den_ky',
    'ben_nhan',
    'chuc_vu_nhan',
    'sdt_nhan',
    'cam_ket',
    'ghi_chu',
  ] as const;
  for (const k of chu) if (doi[k] !== undefined) ra[k] = hoacNull(doi[k]);
  return ra;
}

const tham = (b: BienBan, version: number, khoa: string) => ({
  path: { id: b.id },
  header: { 'If-Match': khop(version), 'Idempotency-Key': khoa },
});

const DONG_TRONG: Dong = {
  nhom: '',
  ten_ho_so: '',
  ky_nam: '',
  so_luong: '',
  don_vi: '',
  hinh_thuc: '',
  ghi_chu: '',
};

const O_DONG = [
  ['nhom', 'Nhóm'],
  ['ten_ho_so', 'Tên hồ sơ, tài liệu'],
  ['ky_nam', 'Kỳ / năm'],
  ['so_luong', 'Số lượng'],
  ['don_vi', 'Đơn vị tính'],
] as const;

/** Mỗi dòng một khối ô: dùng được trên điện thoại, không cần cuộn ngang. */
function SuaDanhMuc({ ds, doi }: { ds: Dong[]; doi: (ds: Dong[]) => void }) {
  const sua = (i: number, k: keyof Dong, v: string) =>
    doi(ds.map((d, j) => (i === j ? { ...d, [k]: v } : d)));
  const hinhThuc = luaChon('HINH_THUC_HS').map((h) => ({ ma: h.nhan, nhan: h.nhan }));
  return (
    <>
      {ds.map((d, i) => (
        <Gap
          key={i}
          ten={`Dòng ${i + 1}: ${d.ten_ho_so || '(chưa đặt tên)'}`}
          ghiChu={d.nhom}
          mo={!d.ten_ho_so}
        >
          {O_DONG.map(([k, ten]) => (
            <O
              key={k}
              ten={ten}
              maxLength={400}
              value={d[k]}
              onChange={(e) => sua(i, k, e.target.value)}
            />
          ))}
          <OChon
            ten="Hình thức"
            trong="—"
            luaChon={
              d.hinh_thuc && !hinhThuc.some((h) => h.ma === d.hinh_thuc)
                ? [{ ma: d.hinh_thuc, nhan: d.hinh_thuc }, ...hinhThuc]
                : hinhThuc
            }
            value={d.hinh_thuc}
            onChange={(e) => sua(i, 'hinh_thuc', e.target.value)}
          />
          <O
            ten="Ghi chú dòng"
            maxLength={400}
            value={d.ghi_chu}
            onChange={(e) => sua(i, 'ghi_chu', e.target.value)}
          />
          <div className="o">
            <button type="button" onClick={() => doi(ds.filter((_, j) => j !== i))}>
              Xóa dòng {i + 1}
            </button>
          </div>
        </Gap>
      ))}
    </>
  );
}

function SuaNhap({
  b,
  daBanGiao,
}: {
  b: BienBan;
  daBanGiao: (k: S['CustomerHandoverOutcome']) => void;
}) {
  const router = useRouter();
  const coQuyen = useQuyen();
  const f = useBanNhap(b, tu);
  const [daLuu, setDaLuu] = useState(false);
  const [chon, setChon] = useState({ thanh_ly: false, ket_thuc_dich_vu: false });
  const luu = useGhi(
    (body: S['CustomerHandoverUpdate'], khoa) =>
      lay(api.PATCH('/v1/customer-handovers/{id}', { params: tham(b, f.goc.version, khoa), body })),
    (kq) => {
      f.nhan(kq);
      setDaLuu(true);
    },
  );
  const goiY = useGhi(
    () =>
      lay(
        api.GET('/v1/customer-handovers/suggestions', {
          params: {
            query: {
              khach_hang_id: b.khach_hang_id,
              tu_ky: f.v.tu_ky.trim() || undefined,
              den_ky: f.v.den_ky.trim() || undefined,
            },
          },
        }),
      ),
    (kq: S['HandoverRows']) => {
      setDaLuu(false);
      f.dat('chi_tiet', kq.rows);
    },
  );
  const xacNhan = useGhi(
    (body: S['CustomerHandoverComplete'], khoa) =>
      lay(
        api.POST('/v1/customer-handovers/{id}:complete', {
          params: tham(b, b.version, khoa),
          body,
        }),
      ),
    (kq) => daBanGiao(kq.ket_qua),
  );
  const xoa = useGhi(
    (_: void, khoa) =>
      lay(api.DELETE('/v1/customer-handovers/{id}', { params: tham(b, b.version, khoa) })),
    () => router.push('/handovers?tab=ho-so'),
  );
  const dat =
    (k: Exclude<keyof ReturnType<typeof tu>, 'chi_tiet'>) => (e: { target: { value: string } }) => {
      setDaLuu(false);
      f.dat(k, e.target.value);
    };
  const soDong = chuan_dong_ho_so(f.v.chi_tiet).length;

  return (
    <The ten="Nội dung biên bản">
      <Form
        nut="Lưu biên bản"
        dangGui={luu.isPending}
        voHieu={!f.daDoi}
        loi={luu.error}
        onGui={() => {
          setDaLuu(false);
          luu.mutate(than(f.doi));
        }}
        phu={daLuu ? <ThongBaoTot>Đã lưu biên bản.</ThongBaoTot> : null}
      >
        <OChon
          ten="Lý do"
          luaChon={luaChon('LY_DO_BGKH')}
          value={f.v.ly_do}
          onChange={dat('ly_do')}
        />
        <O
          ten="Ngày bàn giao"
          type="date"
          required
          value={f.v.ngay_ban_giao}
          onChange={dat('ngay_ban_giao')}
        />
        <O ten="Từ kỳ" pattern={MAU_KY} goiY={GOI_Y_KY} value={f.v.tu_ky} onChange={dat('tu_ky')} />
        <O
          ten="Đến kỳ"
          pattern={MAU_KY}
          goiY={GOI_Y_KY}
          value={f.v.den_ky}
          onChange={dat('den_ky')}
        />
        <ChonNhanVien
          ten="Người bàn giao"
          trong="— Chưa chọn —"
          giaTri={f.v.nguoi_giao}
          doi={(v) => f.dat('nguoi_giao', v)}
        />
        <O ten="Người nhận" maxLength={200} value={f.v.ben_nhan} onChange={dat('ben_nhan')} />
        <O ten="Chức vụ" maxLength={100} value={f.v.chuc_vu_nhan} onChange={dat('chuc_vu_nhan')} />
        <O
          ten="SĐT người nhận"
          inputMode="tel"
          maxLength={50}
          value={f.v.sdt_nhan}
          onChange={dat('sdt_nhan')}
        />
        <div className="rong ds-dong">
          <h3>Danh mục hồ sơ bàn giao ({f.v.chi_tiet.length} dòng)</h3>
          <SuaDanhMuc ds={f.v.chi_tiet} doi={(ds) => f.dat('chi_tiet', ds)} />
          <div className="nhom-nut">
            <button
              type="button"
              disabled={f.v.chi_tiet.length >= 300}
              onClick={() => f.dat('chi_tiet', [...f.v.chi_tiet, DONG_TRONG])}
            >
              Thêm dòng
            </button>
            <NutXacNhan
              nut="Lấy lại danh mục từ dữ liệu"
              ten="Lấy lại danh mục"
              xacNhan="Thay danh mục"
              dangGui={goiY.isPending}
              loi={goiY.error}
              gui={(dong) => goiY.mutate(undefined, { onSuccess: dong })}
            >
              <p>
                Thay toàn bộ dòng đang có bằng danh mục theo mẫu và dữ liệu khách trong khoảng kỳ
                đang nhập. Chỉ ghi khi bạn bấm “Lưu biên bản”.
              </p>
            </NutXacNhan>
          </div>
        </div>
        <OVan
          ten="Điều khoản, cam kết"
          rows={8}
          maxLength={4000}
          value={f.v.cam_ket}
          onChange={dat('cam_ket')}
        />
        <OVan ten="Ghi chú" maxLength={2000} value={f.v.ghi_chu} onChange={dat('ghi_chu')} />
        <XungDotPhienBan
          loi={luu.error}
          moi={b.version}
          dangDung={f.goc.version}
          dung={() => {
            luu.reset();
            f.giuPhanDaNhap();
          }}
        />
      </Form>
      {f.daDoi ? (
        <p className="mo">
          Lưu thay đổi trước khi xác nhận bàn giao{soDong ? '' : '; danh mục đang trống'}.
        </p>
      ) : null}
      <div className="nhom-nut">
        {f.daDoi ? null : (
          <NutXacNhan
            nut="Xác nhận đã bàn giao"
            ten="Xác nhận bàn giao"
            xacNhan="Đã bàn giao"
            chinh
            dangGui={xacNhan.isPending}
            loi={xacNhan.error}
            gui={(dong) => xacNhan.mutate(coQuyen('KH_SUA') ? chon : {}, { onSuccess: dong })}
          >
            <p>Sau khi xác nhận, biên bản chỉ còn sửa được file đã ký.</p>
            {coQuyen('KH_SUA') ? (
              <>
                <label className="o-tick">
                  <input
                    type="checkbox"
                    checked={chon.thanh_ly}
                    onChange={(e) => setChon((c) => ({ ...c, thanh_ly: e.target.checked }))}
                  />{' '}
                  Chuyển khách sang “Đã thanh lý”
                </label>
                <label className="o-tick">
                  <input
                    type="checkbox"
                    checked={chon.ket_thuc_dich_vu}
                    onChange={(e) => setChon((c) => ({ ...c, ket_thuc_dich_vu: e.target.checked }))}
                  />{' '}
                  Kết thúc các dịch vụ đang dùng của khách
                </label>
              </>
            ) : null}
          </NutXacNhan>
        )}
        <NutXacNhan
          nut="Xóa"
          ten="Xóa biên bản nháp"
          xacNhan="Xóa biên bản"
          nguyHiem
          dangGui={xoa.isPending}
          loi={xoa.error}
          gui={() => xoa.mutate()}
        >
          <p>Xóa biên bản nháp {b.code}.</p>
        </NutXacNhan>
      </div>
    </The>
  );
}

function ChiDoc({ b }: { b: BienBan }) {
  return (
    <The ten="Nội dung biên bản">
      <CacTruong>
        <Truong ten="Lý do">{nhan('LY_DO_BGKH', b.ly_do)}</Truong>
        <Truong ten="Ngày bàn giao">{ngay(b.ngay_ban_giao)}</Truong>
        <Truong ten="Khoảng kỳ">{[b.tu_ky, b.den_ky].filter(Boolean).join(' – ') || '—'}</Truong>
        <Truong ten="Người bàn giao">{b.ten_nguoi_giao ?? '—'}</Truong>
        <Truong ten="Người nhận">
          {[b.ben_nhan, b.chuc_vu_nhan, b.sdt_nhan].filter(Boolean).join(' · ') || '—'}
        </Truong>
        <Truong ten="Ghi chú">{b.ghi_chu ?? '—'}</Truong>
      </CacTruong>
      <Bang
        moTa="Danh mục hồ sơ bàn giao"
        rows={b.chi_tiet.map((d, i) => ({ ...d, id: String(i), stt: i + 1 }))}
        rong="Biên bản không có hồ sơ."
        cot={[
          { ten: 'STT', o: (r) => r.stt },
          { ten: 'Nhóm', o: (r) => r.nhom },
          { ten: 'Tên hồ sơ', o: (r) => r.ten_ho_so },
          { ten: 'Kỳ / năm', o: (r) => r.ky_nam },
          { ten: 'SL', o: (r) => r.so_luong },
          { ten: 'ĐVT', o: (r) => r.don_vi },
          { ten: 'Hình thức', o: (r) => r.hinh_thuc },
          { ten: 'Ghi chú', o: (r) => r.ghi_chu },
        ]}
      />
      <h3>Điều khoản, cam kết</h3>
      <p className="nhieu-dong">{b.cam_ket ?? '—'}</p>
    </The>
  );
}

function NoiDung({ b }: { b: BienBan }) {
  const coQuyen = useQuyen();
  const [ketQua, setKetQua] = useState<S['CustomerHandoverOutcome'] | null>(null);
  const fileKy = useGhi((body: S['CustomerHandoverUpdate'], khoa) =>
    lay(api.PATCH('/v1/customer-handovers/{id}', { params: tham(b, b.version, khoa), body })),
  );
  return (
    <>
      <TieuDe
        ten={`Bàn giao hồ sơ ${b.code}`}
        phu={[b.ma_khach, b.ten_khach].filter(Boolean).join(' · ')}
        ve={{ href: '/handovers?tab=ho-so', nhan: 'Bàn giao' }}
      >
        <Nhan mau={MAU_TRANG_THAI[b.trang_thai]}>{nhan('TT_BGKH', b.trang_thai)}</Nhan>
        <NutPdf duong={`/v1/customer-handovers/${b.id}/pdf`} ten={b.code} />
      </TieuDe>
      {ketQua ? (
        <ThongBaoTot>
          Đã xác nhận bàn giao.
          {ketQua.thanh_ly ? ' Khách đã chuyển sang “Đã thanh lý”.' : ''}
          {ketQua.ket_thuc_dich_vu ? ` Đã kết thúc ${ketQua.ket_thuc_dich_vu} dịch vụ.` : ''}
        </ThongBaoTot>
      ) : null}
      {b.trang_thai === 'nhap' && coQuyen('BG_KH') ? (
        <SuaNhap b={b} daBanGiao={setKetQua} />
      ) : (
        <ChiDoc b={b} />
      )}
      <TheFileKy
        loai="ban_giao_kh"
        id={b.id}
        hienTai={b.file_ky}
        duocSua={coQuyen('BG_KH')}
        dangGui={fileKy.isPending}
        loi={fileKy.error}
        luu={(file_ky) => fileKy.mutateAsync({ file_ky })}
      />
    </>
  );
}

export function ChiTietBanGiaoKh({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['customer-handovers', id],
    queryFn: () => lay(api.GET('/v1/customer-handovers/{id}', { params: { path: { id } } })),
  });
  return <Tai q={q}>{(b) => <NoiDung b={b} />}</Tai>;
}
