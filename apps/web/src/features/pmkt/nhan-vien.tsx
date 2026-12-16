'use client';

/** Tab Nhân viên: khối lượng và tỷ lệ đúng hạn một tháng theo người làm. */
import { useQuery } from '@tanstack/react-query';
import { Bang, Tai, The } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { ChonThang, useThamSo } from '../bang-viec/chung';
import { tenKy } from '../bang-viec/quy-tac';
import { XuatVaIn } from './chung';
import { bangNhanVien } from './xuat';

export function TabNhanVien() {
  const { ky, dat } = useThamSo();
  const q = useQuery({
    queryKey: ['accounting-entry', 'staff', ky],
    queryFn: () =>
      lay(api.GET('/v1/accounting-entry/staff', { params: { query: { ky: ky || undefined } } })),
  });
  return (
    <>
      <div className="loc">
        <ChonThang ky={ky || (q.data?.ky ?? '')} doi={(v) => dat({ ky: v })} />
      </div>
      <Tai q={q}>
        {(d) => (
          <>
            <XuatVaIn man="nhap-lieu-nhan-vien" trang={() => bangNhanVien(d.ky, d.rows)} />
            <p className="chi-in">Nhập liệu tháng {tenKy(d.ky)} theo nhân viên</p>
            <The>
              <Bang
                moTa={`Nhập liệu tháng ${tenKy(d.ky)} theo nhân viên`}
                rong="Chưa có việc nhập liệu nào trong tháng."
                rows={d.rows.map((r) => ({ ...r, id: r.nhan_vien }))}
                cot={[
                  { ten: 'Nhân viên', o: (r) => r.ten_nhan_vien ?? '—' },
                  { ten: 'Khách', o: (r) => r.so_khach, so: true },
                  { ten: 'Hóa đơn', o: (r) => r.so_hoa_don, so: true },
                  { ten: 'Việc', o: (r) => r.so_viec, so: true },
                  { ten: 'Xong', o: (r) => r.xong, so: true },
                  { ten: 'Đúng hạn', o: (r) => r.dung, so: true },
                  { ten: 'Trễ', o: (r) => r.tre, so: true },
                  { ten: 'Trả lại', o: (r) => r.tra_lai, so: true },
                  { ten: 'Tồn', o: (r) => r.ton, so: true },
                  { ten: 'Chờ khóa', o: (r) => r.cho_khoa, so: true },
                  { ten: 'Đã khóa', o: (r) => r.da_khoa, so: true },
                  {
                    ten: 'Tỷ lệ đúng hạn',
                    o: (r) => (r.ty_le === null ? '—' : `${r.ty_le}%`),
                    so: true,
                  },
                ]}
              />
            </The>
          </>
        )}
      </Tai>
    </>
  );
}
