/** Màu lấy từ giao diện cũ (`Styles.html`, khối `:root`) để người dùng không thấy lạ. */
export const colors = {
  light: {
    ink: '#0F1A2B',
    line: '#E6EAF0',
    bg: '#F4F6FA',
    card: '#FFFFFF',
    hover: '#F3F7FE',
    side: '#0B1A31',
    pri: '#1D5BD6',
    ok: '#0E7A55',
    warn: '#9A5B00',
    bad: '#B42318',
    vio: '#5B3FB5',
  },
  dark: {
    ink: '#E7ECF4',
    line: '#26324A',
    bg: '#0B1220',
    card: '#121A2B',
    hover: '#1A2740',
    side: '#070D18',
    pri: '#3B78F0',
    ok: '#22A06B',
    warn: '#E0A030',
    bad: '#E5484D',
    vio: '#9D86F0',
  },
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const fontSize = { sm: 12, md: 14, lg: 16, xl: 20, xxl: 24 } as const;

export type ColorName = keyof typeof colors.light;
