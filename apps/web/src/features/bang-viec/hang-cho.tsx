'use client';

/** Việc đang chờ người đang đăng nhập xác nhận, hạn duyệt sớm trước (thứ tự do API). */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Bang, Tai, The, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay, ngay } from '../../lib/dinh-dang';
import { useQuyen } from '../../lib/hooks';
import { KhongCoQuyen, TabBangViec, useThamSo } from './chung';
import { HopDuyet } from './duyet';

function DanhSach() {
  const [viec, setViec] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['work-board', 'review-queue'],
    queryFn: () => lay(api.GET('/v1/work-board/review-queue')),
  });
  return (
    <>
      <The>
        <Tai q={q}>
          {(d) => (
            <Bang
              moTa="Việc chờ duyệt"
              rong="Không có việc nào đang chờ bạn duyệt."
              rows={d.rows}
              cot={[
                { ten: 'Việc', o: (v) => `${v.code} · ${v.tieu_de ?? ''}` },
                { ten: 'Khách', o: (v) => v.ten_khach_hang ?? '—' },
                { ten: 'Người thực hiện', o: (v) => v.ten_nguoi_thuc_hien ?? '—' },
                {
                  ten: 'Checklist',
                  o: (v) => `${v.checklist_xong}/${v.checklist_tong}`,
                  so: true,
                },
                {
                  ten: 'Hạn duyệt',
                  o: (v) => (
                    <>
                      {ngay(v.han_duyet)}
                      {v.han_duyet && v.han_duyet < homNay() ? ' (đã quá hạn)' : ''}
                    </>
                  ),
                },
                {
                  ten: '',
                  o: (v) => (
                    <button type="button" onClick={() => setViec(v.id)}>
                      Kiểm tra {v.code}
                    </button>
                  ),
                },
              ]}
            />
          )}
        </Tai>
      </The>
      <HopDuyet viecId={viec} dong={() => setViec(null)} />
    </>
  );
}

export function TrangChoDuyet() {
  const coQuyen = useQuyen();
  const { ky } = useThamSo();
  return (
    <>
      <TieuDe ten="Việc chờ duyệt" />
      <TabBangViec ky={ky} />
      {coQuyen('BV_DUYET') ? <DanhSach /> : <KhongCoQuyen viec="duyệt việc" />}
    </>
  );
}
