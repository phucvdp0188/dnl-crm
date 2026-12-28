/** Đường xu hướng nhỏ (SVG) cho ô số. Trang trí: con số đã có bằng chữ ở ô, nên ẩn với trình đọc màn hình. */
export function DuongXuHuong({ gt }: { gt: number[] }) {
  if (gt.length < 2) return null;
  const cao = Math.max(...gt);
  const thap = Math.min(...gt);
  const bien = cao - thap || 1;
  const x = (i: number) => (i / (gt.length - 1)) * 100;
  // Mọi kỳ bằng nhau thì vẽ đường giữa, không vẽ như đang rơi về 0.
  const y = (v: number) => (cao === thap ? 14 : 25 - ((v - thap) / bien) * 22);
  const diem = gt.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <svg className="xu-huong" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={`0,28 ${diem} 100,28`} className="xu-huong-nen" />
      <polyline
        points={diem}
        className="xu-huong-net"
        fill="none"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
