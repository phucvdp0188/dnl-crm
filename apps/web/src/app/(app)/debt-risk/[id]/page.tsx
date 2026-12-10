import { ChiTietRuiRo } from '../../../../features/cong-no/rui-ro';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietRuiRo key={id} id={id} />;
}
