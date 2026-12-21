'use client';

/** Khối "Khách hàng tôi quản lý": tổng theo trạng thái, theo tình trạng doanh nghiệp, bảng theo nhân viên. */
import Link from 'next/link';
import { Bang, The } from '../../components/ui';
import type { S } from '../../lib/kieu';

type Khoi = S['OverviewKhachQuanLy'];
type DongNv = Khoi['theo_nv'][number];

export function KhachQuanLy({
  k,
  doiNv,
  coTheChon,
}: {
  k: Khoi;
  /** Bấm tên nhân viên: lọc cả Tổng quan; bấm lại bỏ lọc. */
  doiNv: (id: string | null) => void;
  coTheChon: boolean;
}) {
  const hang = (r: DongNv) => ({ ...r, id: r.nguoi_dung_id ?? 'chua-phan-cong' });
  return (
    <The ten="Khách hàng tôi quản lý">
      <div className="so-lieu so-chinh">
        {[
          { ten: 'Tổng', so: k.tong },
          { ten: 'Đang hợp tác', so: k.dang_hop_tac },
          { ten: 'Tạm dừng', so: k.tam_dung },
          { ten: 'Hoàn thành dịch vụ', so: k.hoan_thanh },
          { ten: 'Thanh lý, ngừng', so: k.thanh_ly },
        ].map((t) => (
          <div key={t.ten} className="the">
            <span className="mo">{t.ten}</span>
            <b>{t.so}</b>
          </div>
        ))}
      </div>
      {Object.keys(k.theo_tinh_trang).length ? (
        <p className="mo">
          Theo tình trạng doanh nghiệp (đang hợp tác, tạm dừng):{' '}
          {Object.entries(k.theo_tinh_trang)
            .map(([ten, so]) => `${ten} ${so}`)
            .join(' · ')}
        </p>
      ) : null}
      {k.theo_nv.length ? (
        <Bang
          moTa="Khách theo nhân viên phụ trách"
          rows={k.theo_nv.map(hang)}
          cot={[
            {
              ten: 'Nhân viên',
              o: (r) =>
                r.chua_phan_cong || !coTheChon ? (
                  (r.ho_ten ?? 'Chưa phân công')
                ) : (
                  <button
                    type="button"
                    className="nut-chu"
                    aria-pressed={r.chon}
                    onClick={() => doiNv(r.nguoi_dung_id)}
                  >
                    {r.ho_ten ?? '—'}
                    {r.chon ? ' ✓' : ''}
                  </button>
                ),
            },
            { ten: 'Tổng', so: true, o: (r) => r.tong },
            { ten: 'Đang hợp tác', so: true, o: (r) => r.dang_hop_tac },
            { ten: 'Tạm dừng', so: true, o: (r) => r.tam_dung },
            { ten: 'Hoàn thành DV', so: true, o: (r) => r.hoan_thanh },
            { ten: 'Thanh lý', so: true, o: (r) => r.thanh_ly },
          ]}
        />
      ) : null}
      <Link href="/customers">Mở danh sách khách hàng</Link>
    </The>
  );
}
