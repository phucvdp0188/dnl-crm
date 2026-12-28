'use client';

import { useRouter } from 'next/navigation';
import { TieuDe } from '../../components/ui';
import { useQuyen } from '../../lib/hooks';
import { KhongCoQuyen } from '../bang-viec/chung';
import { CanhBaoKenh, TabZns, useCaiDatZns } from './chung';
import { FormChienDich } from './form';

function NoiDung() {
  const router = useRouter();
  const caiDat = useCaiDatZns();
  return (
    <>
      <TieuDe ten="Soạn chiến dịch ZNS" ve={{ href: '/zns', nhan: 'Chiến dịch ZNS' }} />
      <TabZns />
      {caiDat.data ? <CanhBaoKenh c={caiDat.data} /> : null}
      <FormChienDich xong={(cd) => router.push(`/zns/${cd.id}`)} />
    </>
  );
}

export function TaoChienDich() {
  const coQuyen = useQuyen();
  if (!coQuyen('ZNS_CD')) return <KhongCoQuyen viec="soạn chiến dịch ZNS" />;
  return <NoiDung />;
}
