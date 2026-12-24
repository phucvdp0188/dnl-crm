'use client';

/** Hiện tên thay cho mã, từ danh sách ô chọn (mọi nhân viên đọc được). */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { api, lay } from '../../lib/api';
import { useQuyen } from '../../lib/hooks';

export function TenNguoiGioiThieu({ ma }: { ma: string }) {
  const coQuyen = useQuyen();
  const q = useQuery({
    queryKey: ['referrers', 'options'],
    queryFn: () => lay(api.GET('/v1/referrers/options')),
  });
  const n = q.data?.rows.find((x) => x.code === ma);
  if (!n) return <>{ma}</>;
  const chu = `${n.ho_ten} (${n.code})`;
  return coQuyen('HH_QL') ? <Link href={`/referrers/${n.id}`}>{chu}</Link> : <>{chu}</>;
}

export function TenDoiTac({ id }: { id: string }) {
  const coQuyen = useQuyen();
  const q = useQuery({
    queryKey: ['partners', 'options'],
    queryFn: () => lay(api.GET('/v1/partners/options')),
  });
  const d = q.data?.rows.find((x) => x.id === id);
  if (!d) return <>—</>;
  const chu = `${d.ten_dt} (${d.code})`;
  return coQuyen('DT_QL') ? <Link href={`/partners/${d.id}`}>{chu}</Link> : <>{chu}</>;
}
