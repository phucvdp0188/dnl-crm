'use client';

import { LUONG, viTri, type LoaiLuong } from '../lib/buoc';
import { nhan } from '../lib/dinh-dang';
import { Buoc } from './ui';

const DANH_MUC = {
  don: 'TT_DON',
  bao_gia: 'TT_BG',
  hop_dong: 'TT_HD',
  du_an: 'TT_DA',
  cong_viec: 'TT_CV',
  co_hoi: 'GD_CH',
} as const;

export function BuocTrangThai({ loai, ma }: { loai: LoaiLuong; ma: string | null | undefined }) {
  const { hien, ngoai } = viTri(loai, ma);
  return (
    <Buoc
      cac={LUONG[loai].chinh.map((m) => nhan(DANH_MUC[loai], m))}
      hien={hien}
      ngoai={ngoai ? nhan(DANH_MUC[loai], ngoai) : null}
    />
  );
}
