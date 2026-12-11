/**
 * Bảng màu của giao diện G kết hợp H (`docs/demo-giao-dien/`, chốt S10). Web và mobile dùng chung.
 * Chữ trạng thái (`ok`, `warn`, `bad`, `pri`) đủ tương phản 4,5:1 cả trên nền nhạt cùng màu.
 */
export const colors = {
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
