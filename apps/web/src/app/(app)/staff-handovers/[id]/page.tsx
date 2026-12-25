import { ChiTietBanGiaoNv } from '../../../../features/ban-giao/nhan-vien-ct';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietBanGiaoNv key={id} id={id} />;
}
