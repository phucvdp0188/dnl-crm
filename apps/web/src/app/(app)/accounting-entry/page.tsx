import { Suspense } from 'react';
import { TrangPmkt } from '../../../features/pmkt';

export default function Trang() {
  return (
    <Suspense>
      <TrangPmkt />
    </Suspense>
  );
}
