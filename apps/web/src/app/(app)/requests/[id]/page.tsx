import { ChiTietDeXuat } from '../../../../features/de-xuat/chi-tiet';

export default async function Trang({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ moi?: string }>;
}) {
  const [{ id }, { moi }] = await Promise.all([params, searchParams]);
  return <ChiTietDeXuat key={id} id={id} moiGui={moi === '1'} />;
}
