'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bang, LoiHop, The, TrangThai } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { ngay, nhan, tien } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';

/** Chỉ báo giá Đã gửi hoặc Yêu cầu sửa mới tạo được bản mới (đúng điều kiện của API). */
export const coTheTaoBanMoi = (tt: string | null | undefined) =>
  tt === 'da_gui' || tt === 'yeu_cau_sua';

/** Nút tạo phiên bản mới: bản cũ thành "Thay thế" (chỉ đọc), chuyển sang bản mới. */
export function NutTaoBanMoi({ b }: { b: Pick<S['Quote'], 'id' | 'version'> }) {
  const router = useRouter();
  const m = useGhi(
    (_: void, khoa) =>
      lay(
        api.POST('/v1/quotes/{id}:revise', {
          params: {
            path: { id: b.id },
            header: { 'Idempotency-Key': khoa, 'If-Match': `"${b.version}"` },
          },
        }),
      ),
    (moi) => router.push(`/quotes/${moi.id}`),
  );
  return (
    <>
      <button type="button" disabled={m.isPending} onClick={() => m.mutate()}>
        {m.isPending ? 'Đang tạo…' : 'Tạo bản mới'}
      </button>
      <LoiHop loi={m.error} />
    </>
  );
}

/** Lịch sử các phiên bản của một báo giá; chỉ hiện khi có từ hai bản. */
export function LichSuPhienBan({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['quotes', id, 'versions'],
    queryFn: () => lay(api.GET('/v1/quotes/{id}/versions', { params: { path: { id } } })),
  });
  if (!q.data || q.data.rows.length < 2) return null;
  return (
    <The ten="Phiên bản báo giá">
      <Bang
        moTa="Các phiên bản báo giá"
        rows={q.data.rows}
        cot={[
          {
            ten: 'Phiên bản',
            o: (r) =>
              r.id === id ? (
                <strong>
                  Bản {r.phien_ban} · {r.code} (đang xem)
                </strong>
              ) : (
                <Link href={`/quotes/${r.id}`}>
                  Bản {r.phien_ban} · {r.code}
                </Link>
              ),
          },
          { ten: 'Ngày lập', o: (r) => ngay(r.ngay_lap) },
          {
            ten: 'Trạng thái',
            o: (r) => (
              <>
                <TrangThai ma={r.trang_thai} nhan={nhan('TT_BG', r.trang_thai)} />
                {r.hien_hanh ? ' · hiện hành' : ''}
              </>
            ),
          },
          { ten: 'Tổng tiền', so: true, o: (r) => tien(r.tong_tien) },
        ]}
      />
    </The>
  );
}
