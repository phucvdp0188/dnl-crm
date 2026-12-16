'use client';

import { ChonNhanVien } from '../../components/chon';
import { O, OChon } from '../../components/ui';
import { luaChon } from '../../lib/dinh-dang';

export interface NhapCamKet {
  ngay_nhan_hs: string;
  phu_trach_hs: string;
  ck_so: string;
  ck_don_vi: string;
  ck_nguon: string;
}

/** Ô hạn cam kết; máy chủ tính hạn từ ngày đủ hồ sơ (hoặc ngày bắt đầu). */
export function OCamKet({
  v,
  dat,
  khoa,
}: {
  v: NhapCamKet;
  dat: (sua: Partial<NhapCamKet>) => void;
  khoa?: boolean;
}) {
  return (
    <>
      <O
        ten="Ngày nhận đủ hồ sơ"
        type="date"
        disabled={khoa}
        value={v.ngay_nhan_hs}
        onChange={(e) => dat({ ngay_nhan_hs: e.target.value })}
      />
      <ChonNhanVien
        ten="Phụ trách hồ sơ"
        trong="— Không —"
        giaTri={v.phu_trach_hs}
        doi={(id) => khoa || dat({ phu_trach_hs: id })}
      />
      <O
        ten="Số cam kết"
        inputMode="numeric"
        disabled={khoa}
        value={v.ck_so}
        onChange={(e) => dat({ ck_so: e.target.value })}
        goiY="Để trống nếu không cam kết thời gian."
      />
      <OChon
        ten="Đơn vị cam kết"
        trong="— Mặc định: ngày làm việc —"
        disabled={khoa}
        luaChon={luaChon('TG_DONVI').filter((l) => l.ma)}
        value={v.ck_don_vi}
        onChange={(e) => dat({ ck_don_vi: e.target.value })}
      />
      <O
        ten="Nguồn cam kết"
        maxLength={200}
        disabled={khoa}
        value={v.ck_nguon}
        onChange={(e) => dat({ ck_nguon: e.target.value })}
      />
    </>
  );
}
