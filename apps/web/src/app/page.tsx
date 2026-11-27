import { spacing } from '@dnl/ui-tokens';
import { TEN_UNG_DUNG } from '../lib/ung-dung';

export default function TrangChu() {
  return (
    <main style={{ padding: spacing.xl }}>
      <h1>{TEN_UNG_DUNG}</h1>
      <p>Khung ứng dụng web. Các màn hình nghiệp vụ được làm ở S5.</p>
    </main>
  );
}
