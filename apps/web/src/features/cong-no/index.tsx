'use client';

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { NutXuat } from '../../components/nut-xuat';
import {
  Bang,
  CacTruong,
  Form,
  LoiHop,
  Nhan,
  NutHop,
  O,
  OChon,
  OVan,
  Tai,
  TaiThem,
  The,
  TieuDe,
  Truong,
  XungDotPhienBan,
  type MauNhan,
  LocNhanh,
  ThanhLoc,
  SoChinh,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { ngay, nhan, tien } from '../../lib/dinh-dang';
import { useGhi, useQuyen, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { layHetTrang, tenTepXuat } from '../../lib/xuat';
import { TabCongNo } from './chung';
import { FormDeNghiTT } from './de-nghi-thanh-toan';
import { FormLapPhi } from './form-lap-phi';
import { FormLapNhieuThang } from './lap-nhieu-thang';
import { FormNhapNoCu } from './nhap-no-cu';
import { FormThu } from './form-thu';
import {
  LOAI_GIAM_TRU,
  TRANG_THAI_CN,
  TUOI_NO,
  conNo,
  tienGiamTru,
  traThua,
  tuOptions,
} from './quy-tac';
import { bangXuatCongNo, khopTong, LOI_LECH_TONG } from './xuat';

type Dong = S['Receivable'];

const MAU: Record<Dong['trang_thai'], MauNhan> = {
  cho_so_lieu: 'canh',
  chua_thu: 'xau',
  thu_mot_phan: 'canh',
  da_thu: 'tot',
};

export function NhanCongNo({ r }: { r: Pick<Dong, 'trang_thai' | 'con_lai'> }) {
  return (
    <>
      <Nhan mau={MAU[r.trang_thai]}>{TRANG_THAI_CN[r.trang_thai]}</Nhan>
      {traThua(r) ? (
        <>
          {' '}
          <Nhan mau="canh">Khách trả thừa</Nhan>
        </>
      ) : null}
    </>
  );
}

export const NhanTuoiNo = ({ r }: { r: Pick<Dong, 'tuoi_no' | 'con_lai'> }) =>
  r.tuoi_no && r.con_lai > 0 ? (
    <Nhan mau={r.tuoi_no === 'trong_han' ? 'thuong' : 'xau'}>{TUOI_NO[r.tuoi_no]}</Nhan>
  ) : (
    <>—</>
  );

export function DanhSachCongNo() {
  const coQuyen = useQuyen();
  const sp = useSearchParams();
  const [q, setQ] = useState('');
  const qTre = useTre(q);
  const [loc, setLoc] = useState({
    tu_thang: '',
    den_thang: '',
    trang_thai: sp.get('trang_thai') ?? '',
    tuoi_no: '',
    con_no: sp.get('con_no') === 'true' ? 'true' : '',
  });
  const khach = sp.get('khach_hang_id') ?? undefined;
  // Thẻ Tổng quan truyền thêm `khach_tt` và `qua_han`; chỉ đọc từ URL, không có ô lọc riêng.
  const khachTtUrl = sp.get('khach_tt');
  const khachTt =
    khachTtUrl === 'dang_hop_tac' || khachTtUrl === 'tam_dung' || khachTtUrl === 'tat_ca'
      ? khachTtUrl
      : undefined;
  const quaHan = sp.get('qua_han') === 'true' ? 'true' : undefined;
  const dat = (k: keyof typeof loc) => (e: { target: { value: string } }) =>
    setLoc((x) => ({ ...x, [k]: e.target.value }));
  // Màn hình và nút xuất Excel dùng chung lệnh gọi này nên cùng bộ lọc, cùng quyền.
  const tai = (cursor?: string): Promise<S['ReceivablePage']> =>
    lay(
      api.GET('/v1/receivables', {
        params: {
          query: {
            q: qTre || undefined,
            tu_thang: loc.tu_thang || undefined,
            den_thang: loc.den_thang || undefined,
            trang_thai: (loc.trang_thai || undefined) as Dong['trang_thai'] | undefined,
            tuoi_no: (loc.tuoi_no || undefined) as NonNullable<Dong['tuoi_no']> | undefined,
            con_no: (loc.con_no || undefined) as 'true' | 'false' | undefined,
            khach_hang_id: khach,
            khach_tt: khachTt,
            qua_han: quaHan,
            cursor,
          },
        },
      }),
    );
  const ds = useInfiniteQuery({
    queryKey: ['receivables', qTre, loc, khach, khachTt, quaHan],
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (t: S['ReceivablePage']) => t.next_cursor ?? undefined,
    queryFn: ({ pageParam }) => tai(pageParam),
  });
  const xuat = async () => {
    let tong: S['ReceivablePage']['tong'] | undefined;
    const dong = await layHetTrang(async (c) => {
      const t = await tai(c);
      tong ??= t.tong;
      return t;
    });
    // Lệch so với số trên màn hình (dữ liệu đổi giữa chừng) thì không cho tải file sai.
    if (!khopTong(dong, tong)) throw new Error(LOI_LECH_TONG);
    return { tep: tenTepXuat('cong-no'), trang: [bangXuatCongNo(dong)] };
  };
  const rows = ds.data?.pages.flatMap((t) => t.rows) ?? [];
  const tong = ds.data?.pages[0]?.tong;
  return (
    <>
      <TieuDe ten="Công nợ" phu="Phí dịch vụ định kỳ và các khoản phải thu.">
        <NutXuat dung={xuat} />
        {coQuyen('CN_LAP', 'CN_XEM') ? (
          <NutHop nut="Lập phí tháng" ten="Lập phí tháng" chinh>
            {(dong) => <FormLapPhi xong={dong} />}
          </NutHop>
        ) : null}
        {coQuyen('CN_LAP', 'CN_XEM') ? (
          <>
            <NutHop nut="Lập nhiều tháng" ten="Lập phí nhiều tháng">
              {(dong) => <FormLapNhieuThang xong={dong} />}
            </NutHop>
            <NutHop nut="Nhập nợ cũ">{(dong) => <FormNhapNoCu xong={dong} />}</NutHop>
          </>
        ) : null}
        <Link className="nut" href="/fee-tiers">
          Bậc thang
        </Link>
      </TieuDe>
      <TabCongNo />
      <LocNhanh
        ten="Trạng thái"
        luaChon={tuOptions(TRANG_THAI_CN)}
        value={loc.trang_thai}
        doi={(v) => setLoc((x) => ({ ...x, trang_thai: v }))}
      />
      <ThanhLoc
        dang={[loc.tu_thang, loc.den_thang, loc.tuoi_no, loc.con_no].filter(Boolean).length}
        tim={<O ten="Tìm khách, mã" value={q} onChange={(e) => setQ(e.target.value)} />}
      >
        <O ten="Từ tháng" type="month" value={loc.tu_thang} onChange={dat('tu_thang')} />
        <O ten="Đến tháng" type="month" value={loc.den_thang} onChange={dat('den_thang')} />
        <OChon
          ten="Tuổi nợ"
          trong="Tất cả"
          luaChon={tuOptions(TUOI_NO)}
          value={loc.tuoi_no}
          onChange={dat('tuoi_no')}
        />
        <OChon
          ten="Còn nợ"
          trong="Tất cả"
          luaChon={[
            { ma: 'true', nhan: 'Còn nợ' },
            { ma: 'false', nhan: 'Hết nợ' },
          ]}
          value={loc.con_no}
          onChange={dat('con_no')}
        />
      </ThanhLoc>
      {khach ? (
        <p className="mo">
          Đang lọc theo một khách. <Link href="/receivables">Bỏ lọc</Link>
        </p>
      ) : null}
      <The ten="Danh sách công nợ">
        <LoiHop loi={ds.error} />
        {tong ? (
          <p aria-label="Tổng của bộ lọc">
            <strong>{tong.so_dong}</strong> dòng · Tổng tiền <strong>{tien(tong.tong_tien)}</strong>{' '}
            · Đã thu <strong>{tien(tong.da_thu)}</strong> · Giảm trừ{' '}
            <strong>{tien(tong.giam_tru)}</strong> · Còn lại <strong>{tien(tong.con_lai)}</strong>
          </p>
        ) : null}
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Danh sách công nợ"
            rows={rows}
            cot={[
              { ten: 'Mã', o: (r) => <Link href={`/receivables/${r.id}`}>{r.code}</Link> },
              {
                ten: 'Khách',
                o: (r) =>
                  r.khach_hang_id ? (
                    <Link href={`/customers/${r.khach_hang_id}`}>
                      {r.ten_khach_hang ?? r.ma_khach_hang}
                    </Link>
                  ) : (
                    '—'
                  ),
              },
              { ten: 'Dịch vụ', o: (r) => r.ma_dv ?? '—' },
              { ten: 'Kỳ', o: (r) => r.ky },
              { ten: 'Tổng tiền', so: true, o: (r) => tien(r.tong_tien) },
              { ten: 'Đã thu', so: true, o: (r) => tien(r.da_thu) },
              { ten: 'Giảm trừ', so: true, o: (r) => tien(r.giam_tru) },
              { ten: 'Còn lại', so: true, o: (r) => tien(r.con_lai) },
              { ten: 'Hạn TT', o: (r) => ngay(r.han_hieu_luc) },
              { ten: 'Tuổi nợ', o: (r) => <NhanTuoiNo r={r} /> },
              { ten: 'Trạng thái', o: (r) => <NhanCongNo r={r} /> },
            ]}
          />
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}

export function ChiTietCongNo({ id }: { id: string }) {
  const coQuyen = useQuyen();
  const q = useQuery({
    queryKey: ['receivables', id],
    queryFn: () => lay(api.GET('/v1/receivables/{id}', { params: { path: { id } } })),
  });
  return (
    <Tai q={q}>
      {(d) => (
        <>
          <TieuDe
            ten={`Công nợ ${d.code}`}
            phu={d.ten_khach_hang ?? undefined}
            ve={{ href: '/receivables', nhan: 'Danh sách công nợ' }}
          >
            {coQuyen('CN_THU') && conNo(d) ? (
              <NutHop nut="Thu tiền" ten="Thu tiền công nợ" chinh>
                {(dong) => <FormThu khachId={d.khach_hang_id} dong={[d]} xong={dong} />}
              </NutHop>
            ) : null}
            {coQuyen('CN_XEM') && conNo(d) ? (
              <NutHop nut="Đề nghị thanh toán">
                {() => <FormDeNghiTT khachId={d.khach_hang_id} dong={[d]} />}
              </NutHop>
            ) : null}
            {coQuyen('CN_GIAMTRU') && !d.luu_tru ? (
              <NutHop nut="Giảm trừ" ten="Giảm trừ công nợ">
                {(dong) => <FormGiamTru d={d} xong={dong} />}
              </NutHop>
            ) : null}
          </TieuDe>
          <SoChinh
            ds={[
              { ten: 'Tổng tiền', gia_tri: tien(d.tong_tien) },
              { ten: 'Đã thu', gia_tri: tien(d.da_thu) },
              { ten: 'Còn lại', gia_tri: tien(d.con_lai), mau: d.con_lai > 0 ? 'xau' : undefined },
              { ten: 'Số ngày quá hạn', gia_tri: d.con_lai > 0 ? d.so_ngay_qua_han : '—' },
            ]}
          />
          <The ten="Thông tin">
            <p>
              <NhanCongNo r={d} /> {d.luu_tru ? <Nhan>Đã lưu trữ</Nhan> : null}
            </p>
            <CacTruong>
              <Truong ten="Khách">
                <Link href={`/customers/${d.khach_hang_id}`}>
                  {d.ten_khach_hang ?? d.ma_khach_hang}
                </Link>
              </Truong>
              <Truong ten="Dịch vụ">{d.ma_dv}</Truong>
              <Truong ten="Kỳ">{d.ky}</Truong>
              <Truong ten="Số hóa đơn">{d.so_luong_hd}</Truong>
              <Truong ten="Đơn giá">{tien(d.don_gia)}</Truong>
              <Truong ten="Phụ thu">{tien(d.phu_thu)}</Truong>
              <Truong ten="Giảm giá">{tien(d.giam_gia)}</Truong>
              <Truong ten="Thành tiền">{tien(d.so_tien)}</Truong>
              <Truong ten="VAT">{tien(d.tien_vat)}</Truong>
              <Truong ten="Giảm trừ">
                {d.giam_tru
                  ? `${tien(d.giam_tru)}${d.loai_giam_tru ? ` · ${LOAI_GIAM_TRU[d.loai_giam_tru]}` : ''}${d.ly_do_giam_tru ? ` · ${d.ly_do_giam_tru}` : ''}`
                  : '—'}
              </Truong>
              <Truong ten="Hạn thanh toán">{ngay(d.han_hieu_luc)}</Truong>
              <Truong ten="Diễn giải">{d.dien_giai}</Truong>
            </CacTruong>
          </The>
          <The ten="Phiếu thu đã phân bổ">
            <Bang
              moTa="Phiếu thu đã phân bổ"
              rows={d.phan_bo.map((p) => ({ ...p, id: p.thanh_toan_id }))}
              rong="Chưa có phiếu thu."
              cot={[
                { ten: 'Mã phiếu', o: (p) => p.code },
                { ten: 'Ngày thu', o: (p) => ngay(p.ngay_tt) },
                { ten: 'Hình thức', o: (p) => nhan('HINH_THUC_TT', p.hinh_thuc) },
                { ten: 'Người thu', o: (p) => p.ten_nguoi_thu ?? '—' },
                { ten: 'Số tiền', so: true, o: (p) => tien(p.so_tien) },
              ]}
            />
          </The>
        </>
      )}
    </Tai>
  );
}

function FormGiamTru({ d, xong }: { d: S['ReceivableDetail']; xong: () => void }) {
  const [v, setV] = useState({
    loai: (d.loai_giam_tru ?? 'xoa_no') as string,
    so_tien: String(d.giam_tru),
    ly_do: d.ly_do_giam_tru ?? '',
  });
  const [version, setVersion] = useState(d.version);
  const moi = useQuery({
    queryKey: ['receivables', d.id],
    queryFn: () => lay(api.GET('/v1/receivables/{id}', { params: { path: { id: d.id } } })),
  });
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const soTien = tienGiamTru(v.so_tien);
  const m = useGhi(
    (body: S['ReceivableAdjust'], khoa) =>
      lay(
        api.POST('/v1/receivables/{id}:adjust', {
          params: {
            path: { id: d.id },
            header: { 'Idempotency-Key': khoa, 'If-Match': khop(version) },
          },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lưu giảm trừ"
      dangGui={m.isPending}
      voHieu={soTien === null}
      loi={m.error}
      onGui={() =>
        soTien !== null &&
        m.mutate({
          loai: v.loai as S['ReceivableAdjust']['loai'],
          so_tien: soTien,
          ly_do: v.ly_do.trim() ? v.ly_do.trim() : null,
        })
      }
      phu={
        <XungDotPhienBan
          loi={m.error}
          moi={moi.data?.version ?? version}
          dangDung={version}
          dung={() => moi.data && setVersion(moi.data.version)}
        />
      }
    >
      <OChon
        ten="Loại giảm trừ"
        luaChon={tuOptions(LOAI_GIAM_TRU)}
        value={v.loai}
        onChange={dat('loai')}
      />
      <O
        ten="Tổng giảm trừ (₫)"
        inputMode="numeric"
        required
        goiY={`Ghi đè tổng giảm trừ của dòng; nhập 0 để bỏ. Tổng tiền ${tien(d.tong_tien)}, đã thu ${tien(d.da_thu)}.`}
        value={v.so_tien}
        onChange={dat('so_tien')}
      />
      <OVan
        ten="Lý do"
        goiY="Bắt buộc khi giảm trừ lớn hơn 0."
        value={v.ly_do}
        onChange={dat('ly_do')}
      />
    </Form>
  );
}
