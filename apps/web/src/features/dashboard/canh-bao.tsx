'use client';

/** Cảnh báo hồ sơ khách, hợp đồng sắp hết hạn, việc gấp và việc theo người của Tổng quan. */
import Link from 'next/link';
import { Bang, Nhan, The } from '../../components/ui';
import { ngay } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';

type Ov = S['Overview'];

const TEN_CANH_BAO: Record<string, string> = {
  hddt: 'Hóa đơn điện tử sắp hết số',
  chu_ky_so_sap_het: 'Chữ ký số sắp hết hạn',
  chu_ky_so_het_han: 'Chữ ký số đã hết hạn',
  chung_tu_thieu: 'Chứng từ chưa nhận, còn thiếu',
};

const MUC_HDDT: Record<string, string> = {
  duoi_50: 'dưới 50 số',
  duoi_20: 'dưới 20 số',
  duoi_10: 'dưới 10 số',
  het_so: 'hết số',
};

/** Nội dung phụ của một dòng cảnh báo: mỗi loại có trường riêng, chỉ lấy chữ ngắn. */
function phu(d: Record<string, unknown>): string {
  const mon: string[] = [];
  if (typeof d.muc === 'string') mon.push(MUC_HDDT[d.muc] ?? d.muc);
  if (typeof d.con_lai === 'number') mon.push(`còn ${d.con_lai} số`);
  if (typeof d.den_ngay === 'string') mon.push(`đến ${ngay(d.den_ngay)}`);
  return mon.join(' · ');
}

export function CanhBaoHoSo({ canh_bao }: { canh_bao: Ov['canh_bao_ho_so'] }) {
  const co = Object.entries(canh_bao).filter(([, v]) => v.so > 0);
  if (!co.length) return null;
  return (
    <The ten="Cảnh báo hồ sơ khách">
      <div className="hang-hai">
        {co.map(([khoa, v]) => (
          <section key={khoa} aria-label={TEN_CANH_BAO[khoa] ?? khoa}>
            <h3>
              {TEN_CANH_BAO[khoa] ?? khoa} <Nhan mau="canh">{v.so}</Nhan>
            </h3>
            <ul className="ds">
              {v.dong.map((d, i) => (
                <li key={`${d.khach_hang_id}-${i}`}>
                  <Link href={`/customers/${d.khach_hang_id}`}>
                    {d.ten_khach_hang ?? d.ma_khach_hang}
                  </Link>{' '}
                  <small className="mo">{phu(d)}</small>
                </li>
              ))}
            </ul>
            {v.so > v.dong.length ? (
              <small className="mo">Và {v.so - v.dong.length} khách khác.</small>
            ) : null}
          </section>
        ))}
      </div>
    </The>
  );
}

export function HopDongSapHet({ rows }: { rows: Ov['hop_dong_sap_het_han'] }) {
  if (!rows.length) return null;
  return (
    <The
      ten="Hợp đồng sắp hết hạn"
      hanhDong={<Link href="/contracts?trang_thai=sap_het_han">Xem tất cả</Link>}
    >
      <Bang
        moTa="Hợp đồng sắp hết hạn"
        rows={rows}
        cot={[
          {
            ten: 'Hợp đồng',
            o: (r) => <Link href={`/contracts/${r.id}`}>{r.so_hd ?? r.code}</Link>,
          },
          { ten: 'Khách', o: (r) => r.ten_khach_hang ?? '—' },
          { ten: 'Hết hạn', o: (r) => ngay(r.den_ngay) },
        ]}
      />
    </The>
  );
}

export function ViecGap({
  rows,
  theoNv,
  nvChon,
  doiNv,
}: {
  rows: Ov['viec_gap'];
  theoNv: Ov['theo_nhan_vien'];
  nvChon: string;
  doiNv: (id: string | null) => void;
}) {
  if (!rows.length && !theoNv.length) return null;
  return (
    <>
      <The ten="Việc cần xử lý gấp" hanhDong={<Link href="/tasks">Mở công việc</Link>}>
        <Bang
          moTa="Việc quá hạn hoặc đến hạn trong 7 ngày"
          rong="Không có việc quá hạn hay đến hạn trong 7 ngày."
          rows={rows}
          cot={[
            { ten: 'Việc', o: (r) => <Link href={`/tasks/${r.id}`}>{r.tieu_de ?? r.code}</Link> },
            { ten: 'Khách', o: (r) => r.ten_khach_hang ?? '—' },
            { ten: 'Người làm', o: (r) => r.ten_nguoi_thuc_hien ?? '—' },
            {
              ten: 'Hạn',
              o: (r) => (
                <>
                  {ngay(r.han_xu_ly)} {r.qua_han ? <Nhan mau="xau">Quá hạn</Nhan> : null}
                </>
              ),
            },
          ]}
        />
      </The>
      {theoNv.length ? (
        <The ten="Việc đang mở theo nhân viên">
          <Bang
            moTa="Việc đang mở theo người thực hiện"
            rows={theoNv.map((r) => ({ ...r, id: r.nguoi_dung_id ?? 'chua-giao' }))}
            cot={[
              {
                ten: 'Nhân viên',
                o: (r) =>
                  r.nguoi_dung_id ? (
                    <button
                      type="button"
                      className="nut-chu"
                      aria-pressed={nvChon === r.nguoi_dung_id}
                      onClick={() => doiNv(r.nguoi_dung_id)}
                    >
                      {r.ho_ten ?? '—'}
                      {nvChon === r.nguoi_dung_id ? ' ✓' : ''}
                    </button>
                  ) : (
                    'Chưa giao'
                  ),
              },
              { ten: 'Đang mở', so: true, o: (r) => r.mo },
              {
                ten: 'Quá hạn',
                so: true,
                o: (r) => (r.qua_han ? <Nhan mau="xau">{r.qua_han}</Nhan> : 0),
              },
            ]}
          />
        </The>
      ) : null}
    </>
  );
}
