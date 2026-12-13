/**
 * Bảng màu của web và mobile. `colors` là mẫu chính "Điều hành" (`docs/demo-giao-dien/a.html`, chốt
 * S19); mobile chỉ dùng mẫu này. Chữ trạng thái đủ tương phản 4,5:1 cả trên nền nhạt cùng màu.
 */
export const colors = {
  light: {
    ink: '#0F1A2B',
    line: '#E6EAF0',
    bg: '#F4F6FA',
    card: '#FFFFFF',
    hover: '#F3F7FE',
    side: '#0B1A31',
    pri: '#1D5BD6',
    ok: '#08714C',
    warn: '#855300',
    bad: '#B4232F',
    vio: '#5B3FB5',
    navy: '#0A1F3D',
  },
  dark: {
    ink: '#E7ECF4',
    line: '#26324A',
    bg: '#0B1220',
    card: '#121A2B',
    hover: '#1A2740',
    side: '#070D18',
    pri: '#2F6BE0',
    ok: '#3DBE88',
    warn: '#E0A030',
    bad: '#F2777C',
    vio: '#A992F5',
    navy: '#102A50',
  },
} as const;

/** Mẫu "Tinh gọn" (G+H): người dùng web chọn thêm. */
export const colorsGh = {
  light: {
    ink: '#101323',
    line: '#E4E6EF',
    bg: '#FBFBFD',
    card: '#FFFFFF',
    hover: '#F1F3FA',
    side: '#F5F6FA',
    pri: '#3355E0',
    ok: '#08714C',
    warn: '#855300',
    bad: '#B4232F',
    vio: '#6B46C1',
    navy: '#0A1F3D',
  },
  dark: {
    ink: '#E7ECF4',
    line: '#273149',
    bg: '#0C111D',
    card: '#131A2A',
    hover: '#1B2438',
    side: '#0F1524',
    pri: '#4A67E8',
    ok: '#3DBE88',
    warn: '#E0A030',
    bad: '#F2777C',
    vio: '#A992F5',
    navy: '#102A50',
  },
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const fontSize = { sm: 12, md: 14, lg: 16, xl: 20, xxl: 24 } as const;

export type ColorName = keyof typeof colors.light;
