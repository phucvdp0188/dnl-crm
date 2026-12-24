import { ChiTietDoiTac } from '../../../../features/doi-tac/doi-tac';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietDoiTac key={id} id={id} />;
}
