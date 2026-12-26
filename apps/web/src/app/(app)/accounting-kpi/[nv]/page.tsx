import { Suspense } from 'react';
import { ChiTietKpiKeToan } from '../../../../features/kpi-ke-toan';

export default async function Trang({ params }: { params: Promise<{ nv: string }> }) {
  const { nv } = await params;
  return (
    <Suspense>
      <ChiTietKpiKeToan key={nv} nv={nv} />
    </Suspense>
  );
}
