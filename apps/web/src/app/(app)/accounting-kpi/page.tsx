import { Suspense } from 'react';
import { TrangKpiKeToan } from '../../../features/kpi-ke-toan';

export default function Trang() {
  return (
    <Suspense>
      <TrangKpiKeToan />
    </Suspense>
  );
}
