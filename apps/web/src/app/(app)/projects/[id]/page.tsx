import { ChiTietDuAn } from '../../../../features/projects';

export default async function Trang({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChiTietDuAn key={id} id={id} />;
}
