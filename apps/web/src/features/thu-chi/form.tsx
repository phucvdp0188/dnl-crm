'use client';

/** Các trường của phiếu thu, chi; dùng cho lập mới và sửa. */
import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { ChonDoiTac, ChonKhach, ChonNguoiGioiThieu } from '../../components/chon';
import { Form, O, OChon, OVan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay, luaChon } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { layHetTrang } from '../../lib/xuat';
import { kiemPhieu, PHIEU_MOI, thanhTao, type NhapPhieuTc } from './quy-tac';

export const useKhoanMuc = () =>
  useQuery({
    queryKey: ['cash-entries', 'options'],
    queryFn: () => lay(api.GET('/v1/cash-entries/options')),
  }).data?.khoan_muc ?? [];

/**
 * Phiếu cần **mã** nhân viên; `GET /v1/users` chưa trả mã nên danh sách lấy từ tài khoản (chỉ `ND_QL`).
 * Người không có quyền này chỉ giữ được đối tượng đã ghi trên phiếu.
 */
function ChonMaNhanVien({ giaTri, doi }: { giaTri: string; doi: (ma: string) => void }) {
  const coQuyen = useQuyen();
  const q = useQuery({
    queryKey: ['user-accounts', 'chon-ma'],
    enabled: coQuyen('ND_QL'),
    queryFn: () =>
      layHetTrang((cursor) =>
        lay(api.GET('/v1/user-accounts', { params: { query: { cursor, limit: 100 } } })),
      ),
  });
  const ds = (q.data ?? [])
    .filter((u) => u.vai_tro !== 'KH' && u.vai_tro !== 'NCC')
    .map((u) => ({ ma: u.code, nhan: `${u.code} · ${u.ho_ten}` }));
  if (giaTri && !ds.some((l) => l.ma === giaTri)) ds.unshift({ ma: giaTri, nhan: giaTri });
  return (
    <OChon
      ten="Nhân viên"
      trong="— Chưa chọn —"
      luaChon={ds}
      goiY={q.error ? q.error.message : undefined}
      value={giaTri}
      onChange={(e) => doi(e.target.value)}
    />
  );
}

export function TruongPhieu({
  v,
  dat,
  khoa,
  tenDoiTuong,
}: {
  v: NhapPhieuTc;
  dat: (x: Partial<NhapPhieuTc>) => void;
  /** Trường chứng từ gốc giữ, không sửa ở sổ. */
  khoa?: { doiTuong: boolean; tien: boolean };
  /** Tên đối tượng đang ghi trên phiếu, để ô chọn hiện đúng khi chưa tải danh sách. */
  tenDoiTuong?: string | null;
}) {
  const coQuyen = useQuyen();
  const km = useKhoanMuc();
  const idKm = useId();
  const loaiDt = luaChon('DOI_TUONG_TC').filter(
    (l) => l.ma !== 'nhan_vien' || v.doi_tuong === 'nhan_vien' || coQuyen('ND_QL'),
  );
  const chonMa = (ma_doi_tuong: string) => dat({ ma_doi_tuong });
  return (
    <>
      {khoa?.doiTuong ? null : (
        <OChon
          ten="Loại phiếu"
          luaChon={luaChon('LOAI_TC')}
          value={v.loai}
          onChange={(e) => dat({ loai: e.target.value as NhapPhieuTc['loai'] })}
        />
      )}
      {khoa?.tien ? null : (
        <>
          <O
            ten="Số tiền (₫)"
            inputMode="numeric"
            tien
            required
            value={v.so_tien}
            onChange={(e) => dat({ so_tien: e.target.value })}
          />
          <O
            ten="Ngày"
            type="date"
            max={homNay()}
            value={v.ngay}
            onChange={(e) => dat({ ngay: e.target.value })}
            goiY={v.ngay ? undefined : 'Để trống là hôm nay.'}
          />
        </>
      )}
      <OChon
        ten="Hình thức"
        luaChon={luaChon('HINH_THUC_TT')}
        value={v.hinh_thuc}
        onChange={(e) => dat({ hinh_thuc: e.target.value as NhapPhieuTc['hinh_thuc'] })}
      />
      {khoa?.doiTuong ? null : (
        <>
          <OChon
            ten="Loại đối tượng"
            luaChon={loaiDt}
            value={v.doi_tuong}
            onChange={(e) =>
              dat({
                doi_tuong: e.target.value as NhapPhieuTc['doi_tuong'],
                ma_doi_tuong: '',
                ten_doi_tuong: '',
              })
            }
          />
          {v.doi_tuong === 'khach_hang' ? (
            <ChonKhach theo="code" giaTri={v.ma_doi_tuong} nhanHienTai={tenDoiTuong} doi={chonMa} />
          ) : v.doi_tuong === 'doi_tac' ? (
            <ChonDoiTac giaTri={v.ma_doi_tuong} doi={chonMa} trong="— Chưa chọn —" />
          ) : v.doi_tuong === 'nguoi_gioi_thieu' ? (
            <ChonNguoiGioiThieu giaTri={v.ma_doi_tuong} doi={chonMa} trong="— Chưa chọn —" />
          ) : v.doi_tuong === 'nhan_vien' ? (
            <ChonMaNhanVien giaTri={v.ma_doi_tuong} doi={chonMa} />
          ) : (
            <O
              ten="Tên đối tượng"
              maxLength={150}
              value={v.ten_doi_tuong}
              onChange={(e) => dat({ ten_doi_tuong: e.target.value })}
            />
          )}
        </>
      )}
      <O
        ten="Khoản mục"
        maxLength={80}
        list={idKm}
        value={v.khoan_muc}
        onChange={(e) => dat({ khoan_muc: e.target.value })}
        goiY="Chọn trong gợi ý hoặc gõ khoản mục mới."
      />
      <datalist id={idKm}>
        {km.map((k) => (
          <option key={k} value={k} />
        ))}
      </datalist>
      <OVan
        ten="Nội dung"
        maxLength={1000}
        value={v.ghi_chu}
        onChange={(e) => dat({ ghi_chu: e.target.value })}
      />
    </>
  );
}

export function FormLapPhieu({ xong }: { xong: (p: S['CashEntry']) => void }) {
  const [v, setV] = useState(PHIEU_MOI);
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const m = useGhi(
    (body: S['CashEntryCreate'], khoa) =>
      lay(api.POST('/v1/cash-entries', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    xong,
  );
  return (
    <Form
      nut="Lập phiếu"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={() => {
        const l = kiemPhieu(v, homNay());
        setLoiWeb(l ? new Error(l) : null);
        if (!l) m.mutate(thanhTao(v));
      }}
    >
      <TruongPhieu v={v} dat={(x) => setV((c) => ({ ...c, ...x }))} />
    </Form>
  );
}
