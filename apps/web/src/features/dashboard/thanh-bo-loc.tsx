'use client';

/** Thanh bốn bộ lọc của Tổng quan: nhân viên, mảng, trạng thái khách, kỳ. Trạng thái nằm trên URL. */
import { O, OChon } from '../../components/ui';
import { useNhanVien } from '../../lib/hooks';
import { KHACH_TT, KY_TQ, MANG, type BoLoc, type KhachTt, type KyTq, type Mang } from './bo-loc';

export function ThanhBoLoc({
  loc,
  doi,
  coTheChonNv,
  hienMang,
}: {
  loc: BoLoc;
  /** Chỉ gửi trường vừa đổi; trang trộn vào bộ lọc đang có trên URL. */
  doi: (thay: Partial<BoLoc>) => void;
  /** Quản lý mới chọn được nhân viên; nhân viên luôn xem "của tôi". */
  coTheChonNv: boolean;
  /** Ẩn khi người dùng chỉ thuộc một mảng. */
  hienMang: boolean;
}) {
  return (
    <form
      className="loc-tong-quan"
      aria-label="Bộ lọc Tổng quan"
      onSubmit={(e) => e.preventDefault()}
    >
      {coTheChonNv ? <ChonNv gia_tri={loc.nv} doi={(nv) => doi({ nv })} /> : null}
      {hienMang ? (
        <OChon
          ten="Mảng"
          trong="Tất cả mảng"
          luaChon={MANG}
          value={loc.mang}
          onChange={(e) => doi({ mang: e.target.value as '' | Mang })}
        />
      ) : null}
      <OChon
        ten="Trạng thái khách"
        luaChon={KHACH_TT}
        value={loc.khach_tt}
        onChange={(e) => doi({ khach_tt: e.target.value as KhachTt })}
      />
      <OChon
        ten="Kỳ"
        luaChon={KY_TQ}
        value={loc.ky}
        onChange={(e) => doi({ ky: e.target.value as KyTq, tu: '', den: '' })}
      />
      {loc.ky === 'tuy' ? (
        <>
          <O
            ten="Từ ngày"
            type="date"
            value={loc.tu}
            onChange={(e) => doi({ tu: e.target.value })}
          />
          <O
            ten="Đến ngày"
            type="date"
            value={loc.den}
            onChange={(e) => doi({ den: e.target.value })}
          />
        </>
      ) : null}
    </form>
  );
}

function ChonNv({ gia_tri, doi }: { gia_tri: string; doi: (nv: string) => void }) {
  const ds = useNhanVien();
  return (
    <OChon
      ten="Nhân viên"
      trong="Tất cả trong phạm vi của tôi"
      luaChon={ds.map((u) => ({ ma: u.id, nhan: u.ho_ten }))}
      value={gia_tri}
      onChange={(e) => doi(e.target.value)}
    />
  );
}
