import { colors, fontSize, spacing } from '@dnl/ui-tokens';
import { useColorScheme } from 'react-native';

/** Màu theo chế độ sáng/tối của máy; khoảng cách và cỡ chữ lấy từ `@dnl/ui-tokens`. */
export function useTheme() {
  const scheme = useColorScheme();
  return { c: scheme === 'dark' ? colors.dark : colors.light, s: spacing, f: fontSize };
}

export type Theme = ReturnType<typeof useTheme>;
