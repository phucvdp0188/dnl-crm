import { colors, fontSize, spacing } from '@dnl/ui-tokens';
import { Stack } from 'expo-router';
import { Text, View } from 'react-native';

export default function TrangChu() {
  return (
    <View style={{ flex: 1, padding: spacing.lg, backgroundColor: colors.light.bg }}>
      <Stack.Screen options={{ title: 'DNL CRM' }} />
      <Text style={{ color: colors.light.ink, fontSize: fontSize.lg }}>
        Khung ứng dụng mobile cho nhân viên. Màn hình được làm ở S6a.
      </Text>
    </View>
  );
}
