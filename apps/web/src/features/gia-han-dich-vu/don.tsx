'use client';

import { useQuery } from '@tanstack/react-query';
import { OChon } from '../../components/ui';
import { api, lay } from '../../lib/api';

/** Đơn hàng của đúng khách (API từ chối đơn của khách khác). Chỉ dùng khi có `DH_XEM`. */
export function ChonDon({
  khachId,
  giaTri,
  doi,
}: {
  khachId: string;
  giaTri: string;
  doi: (id: string) => void;
}) {
  const q = useQuery({
    queryKey: ['orders', 'chon', khachId],
    queryFn: () =>
      lay(api.GET('/v1/orders', { params: { query: { khach_hang_id: khachId, limit: 100 } } })),
    enabled: !!khachId,
  });
  const ds = q.data?.rows.map((r) => ({ ma: r.id, nhan: r.code })) ?? [];
  // Đơn đang gắn có thể nằm ngoài 100 đơn đầu: vẫn giữ giá trị.
  if (giaTri && !ds.some((l) => l.ma === giaTri)) ds.unshift({ ma: giaTri, nhan: 'Đơn đang gắn' });
  return (
    <OChon
      ten="Đơn hàng"
      trong="—"
      luaChon={ds}
      value={giaTri}
      onChange={(e) => doi(e.target.value)}
    />
  );
}
