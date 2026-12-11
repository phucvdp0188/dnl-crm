import { Suspense } from 'react';
import { TrangChoDuyet } from '../../../../features/bang-viec/hang-cho';

export default function Trang() {
  return (
    <Suspense>
      <TrangChoDuyet />
    </Suspense>
  );
}
