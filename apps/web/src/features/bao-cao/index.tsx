'use client';

/** Danh sách báo cáo thuế và lập phiếu. */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useId, useState } from 'react';
import { ChonKhach, ChonNhanVien } from '../../components/chon';
import {
  Bang,
  Form,
  LoiHop,
  NutHop,
  O,
  OChon,
  OVan,
  TaiThem,
  The,
  TieuDe,
  ThanhLoc,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { hoacNull, luaChon, ngay } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useQuyen, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { NhanBc, OFile } from './chung';
import { loiKy, loiLink, tachDong, type TrangThaiBc } from './quy-tac';

export function DanhSachBaoCao() {
  const coQuyen = useQuyen();
  const sp = useSearchParams();
  // Thẻ Tổng quan truyền thêm `khach_tt`; chỉ đọc từ URL, không có ô lọc riêng.
  const khachTtUrl = sp.get('khach_tt');
  const khachTt: S['KhachTt'] | undefined =
    khachTtUrl === 'dang_hop_tac' || khachTtUrl === 'tam_dung' || khachTtUrl === 'tat_ca'
      ? khachTtUrl
      : undefined;
  const [q, setQ] = useState('');
  const [tt, setTt] = useState(sp.get('trang_thai') ?? '');
  const [ky, setKy] = useState('');
  const [loai, setLoai] = useState('');
  const [khach, setKhach] = useState('');
  const [nguoiLap, setNguoiLap] = useState(sp.get('nguoi_lap') ?? '');
  const loc = {
    q: useTre(q.trim()) || undefined,
    trang_thai: (tt || undefined) as TrangThaiBc | undefined,
    ky: useTre(ky.trim()) || undefined,
    loai_bc: useTre(loai.trim()) || undefined,
    khach_hang_id: khach || undefined,
    nguoi_lap: nguoiLap || undefined,
    khach_tt: khachTt,
  };
  const ds = useDanhSach(['reports', loc], (cursor) =>
    lay(api.GET('/v1/reports', { params: { query: { ...loc, cursor } } })),
  );
  const cacLoai = [...new Set(ds.rows.map((r) => r.loai_bc).filter((x): x is string => !!x))];

  return (
    <>
      <TieuDe ten="Báo cáo & phê duyệt" phu="Phiếu báo cáo thuế: lập, duyệt, nộp cơ quan.">
        {coQuyen('BC_LAP') ? (
          <NutHop nut="Lập báo cáo" chinh>
            {() => <FormLap cacLoai={cacLoai} />}
          </NutHop>
        ) : null}
      </TieuDe>
      <ThanhLoc
        dang={[tt, ky, loai, khach, nguoiLap].filter(Boolean).length}
        tim={<O ten="Mã phiếu" type="search" value={q} onChange={(e) => setQ(e.target.value)} />}
      >
        <OChon
          ten="Trạng thái"
          trong="Tất cả"
          luaChon={luaChon('TT_BC')}
          value={tt}
          onChange={(e) => setTt(e.target.value)}
        />
        <O ten="Kỳ" placeholder="2027-01" value={ky} onChange={(e) => setKy(e.target.value)} />
        <O ten="Loại báo cáo" value={loai} onChange={(e) => setLoai(e.target.value)} />
        <ChonKhach giaTri={khach} doi={setKhach} />
        <ChonNhanVien ten="Người lập" trong="Tất cả" giaTri={nguoiLap} doi={setNguoiLap} />
      </ThanhLoc>
      <The ten="Danh sách phiếu">
        <LoiHop loi={ds.error} />
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách phiếu báo cáo"
            rows={ds.rows}
            rong="Chưa có phiếu báo cáo."
            cot={[
              { ten: 'Mã', o: (r) => <Link href={`/reports/${r.id}`}>{r.code}</Link> },
              {
                ten: 'Khách',
                o: (r) =>
                  r.khach_hang_id ? (
                    <Link href={`/customers/${r.khach_hang_id}`}>{r.ten_khach ?? r.ma_khach}</Link>
                  ) : (
                    '—'
                  ),
              },
              { ten: 'Loại', o: (r) => r.loai_bc ?? '—' },
              { ten: 'Kỳ', o: (r) => r.ky ?? '—' },
              { ten: 'Hạn nộp', o: (r) => ngay(r.han_nop) },
              { ten: 'Người lập', o: (r) => r.ten_nguoi_lap ?? '—' },
              { ten: 'Trạng thái', o: (r) => <NhanBc tt={r.trang_thai} /> },
            ]}
          />
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}

function FormLap({ cacLoai }: { cacLoai: string[] }) {
  const router = useRouter();
  const idLoai = useId();
  const [khach, setKhach] = useState('');
  const [loai, setLoai] = useState('');
  const [ky, setKy] = useState('');
  const [ps, setPs] = useState('co_phat_sinh');
  const [han, setHan] = useState('');
  const [file, setFile] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const m = useGhi(
    (body: S['ReportCreate'], khoa) =>
      lay(api.POST('/v1/reports', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    (b) => router.push(`/reports/${b.id}`),
  );
  const saiKy = ky ? loiKy(ky) : null;
  return (
    <Form
      nut="Lưu phiếu"
      dangGui={m.isPending}
      loi={m.error}
      voHieu={!khach || !loai.trim() || !ky || !!saiKy || !!loiLink(file)}
      onGui={() =>
        m.mutate({
          khach_hang_id: khach,
          loai_bc: loai.trim(),
          ky: ky.trim(),
          tinh_trang_ps: ps as S['ReportCreate']['tinh_trang_ps'],
          han_nop: han || null,
          file_dinh_kem: tachDong(file),
          ghi_chu: hoacNull(ghiChu),
        })
      }
    >
      <ChonKhach giaTri={khach} doi={setKhach} required />
      <O
        ten="Loại báo cáo"
        required
        maxLength={200}
        list={idLoai}
        value={loai}
        onChange={(e) => setLoai(e.target.value)}
        goiY="Ghi đúng tên đang dùng: tên lạ thì phiếu chỉ qua trưởng nhóm duyệt."
      />
      <datalist id={idLoai}>
        {cacLoai.map((l) => (
          <option key={l} value={l} />
        ))}
      </datalist>
      <O
        ten="Kỳ"
        required
        placeholder="2027-01, 2027-Q1 hoặc 2027"
        value={ky}
        onChange={(e) => setKy(e.target.value)}
        goiY={saiKy ?? undefined}
      />
      <OChon
        ten="Tình trạng phát sinh"
        luaChon={luaChon('TINH_TRANG_PS')}
        value={ps}
        onChange={(e) => setPs(e.target.value)}
      />
      <O ten="Hạn nộp" type="date" value={han} onChange={(e) => setHan(e.target.value)} />
      <OFile ten="File đính kèm" giaTri={file} doi={setFile} />
      <OVan
        ten="Ghi chú"
        maxLength={4000}
        value={ghiChu}
        onChange={(e) => setGhiChu(e.target.value)}
      />
    </Form>
  );
}
