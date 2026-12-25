import { TrangBanGiao } from '../../../features/ban-giao/trang';

export default async function Trang({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  return <TrangBanGiao tab={tab} />;
}
