import { ChiTietGiaHan } from '../../../../features/cong-no/gia-han';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietGiaHan key={id} id={id} />;
}
