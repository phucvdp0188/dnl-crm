/** Icon nét 24×24 của giao diện; luôn là trang trí (`aria-hidden`), chữ đi kèm mới là tên. */
const NET = {
  nha: 'M3 11l9-8 9 8M5 9v11h5v-6h4v6h5V9',
  pheu: 'M3 4h18l-7 9v6l-4 2v-8z',
  nguoi: 'M16 20v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 10a4 4 0 100-8 4 4 0 000 8zM17 11h5M19.5 8.5v5',
  toi: 'M12 11a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
  toa: 'M4 21V4h10v17M14 9h6v12M2 21h20M7 8h4M7 12h4M7 16h4',
  phieu: 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h8',
  but: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3M4 20h6',
  gio: 'M3 4h2l2.5 12h11l2-8H6M9 21h.01M18 21h.01',
  cap: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18',
  vong: 'M20 11a8 8 0 00-14.5-4M4 4v4h4M4 13a8 8 0 0014.5 4M20 20v-4h-4',
  tick: 'M9 11l3 3 8-8M20 12v8H4V4h11',
  lich: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
  luoi: 'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18',
  bao_cao: 'M4 20V4M4 20h17M8 16v-5M13 16V7M18 16v-8',
  tien: 'M2 6h20v12H2zM12 15a3 3 0 100-6 3 3 0 000 6zM6 9v.01M18 15v.01',
  khien: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM9 12l2 2 4-4',
  nhan_tin: 'M4 4h16v12H9l-5 4zM8 9h8M8 12h5',
  chuong: 'M6 16V11a6 6 0 1112 0v5l2 2H4zM10 21h4',
  tim: 'M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-5-5',
  banh_rang:
    'M12 15a3 3 0 100-6 3 3 0 000 6zM12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3',
} as const;

export type TenBieuTuong = keyof typeof NET;

export function BieuTuong({ ten, co = 18 }: { ten: TenBieuTuong; co?: number }) {
  return (
    <svg
      width={co}
      height={co}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={NET[ten]} />
    </svg>
  );
}
