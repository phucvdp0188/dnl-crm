'use client';

/** Khối "Khách hàng tôi quản lý": tổng theo trạng thái, theo tình trạng doanh nghiệp, bảng theo nhân viên. */
import Link from 'next/link';
import { Fragment } from 'react';
import { Bang, The } from '../../components/ui';
import { nhan } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { duongDanKhach } from './bo-loc';

const NHOM = [
  { ma: 'dang_hop_tac', ten: 'Đang hợp tác', cot: 'Đang hợp tác' },
  { ma: 'tam_dung', ten: 'Tạm dừng', cot: 'Tạm dừng' },
  { ma: 'hoan_thanh', ten: 'Hoàn thành dịch vụ', cot: 'Hoàn thành DV' },
  { ma: 'thanh_ly', ten: 'Thanh lý, ngừng', cot: 'Thanh lý' },
] as const;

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
  const goc = k.danh_sach?.query ?? {};
  // Số trong bảng mở đúng khách của dòng; 0 thì không cần liên kết.
  const oSo = (r: DongNv, so: number, nhom?: string) =>
    so ? (
      <Link
        href={duongDanKhach(r.query, nhom ? { nhom_ql: nhom } : {})}
        aria-label={`${so}, mở khách của ${r.ho_ten ?? 'chưa phân công'}`}
      >
        {so}
      </Link>
    ) : (
      so
    );
  return (
    <The ten="Khách hàng tôi quản lý">
      <div className="so-lieu so-chinh">
        {[
          { ten: 'Tổng', so: k.tong, them: {} },
          ...NHOM.map((n) => ({ ten: n.ten, so: k[n.ma], them: { nhom_ql: n.ma } })),
        ].map((t) => (
          <Link key={t.ten} href={duongDanKhach(goc, t.them)} className="the">
            <span className="mo">{t.ten}</span>
            <b>{t.so}</b>
          </Link>
        ))}
      </div>
      {Object.keys(k.theo_tinh_trang).length ? (
        <p>
          <span className="mo">Theo tình trạng doanh nghiệp (đang hợp tác, tạm dừng):</span>{' '}
          {Object.entries(k.theo_tinh_trang).map(([ma, so], i) => (
            <Fragment key={ma}>
              {i ? ' · ' : ''}
              <Link
                className="nhan-lk"
                href={duongDanKhach(goc, { tinh_trang: ma, nhom_ql: 'dang_va_tam_dung' })}
              >
                {nhan('TINH_TRANG_DN', ma)} {so}
              </Link>
            </Fragment>
          ))}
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
            { ten: 'Tổng', so: true, o: (r) => oSo(r, r.tong) },
            ...NHOM.map((n) => ({
              ten: n.cot,
              so: true,
              o: (r: DongNv) => oSo(r, r[n.ma], n.ma),
            })),
          ]}
        />
      ) : null}
      <Link href={duongDanKhach(goc)}>Mở danh sách khách hàng</Link>
    </The>
  );
}
