import { ChiTietDoiChieu } from '../../../../features/cong-no/doi-chieu';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietDoiChieu key={id} id={id} />;
}
