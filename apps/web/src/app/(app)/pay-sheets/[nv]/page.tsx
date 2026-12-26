import { Suspense } from 'react';
import { ChiTietPhieu } from '../../../../features/luong/chi-tiet';

export default async function Trang({ params }: { params: Promise<{ nv: string }> }) {
  const { nv } = await params;
  return (
    <Suspense>
      <ChiTietPhieu key={nv} nv={nv} />
    </Suspense>
  );
}
