export const TEN_UNG_DUNG = 'DNL CRM';

/** Android emulator thấy máy chủ dev qua 10.0.2.2; thiết bị thật đặt `EXPO_PUBLIC_API_URL`. */
export const API_MAC_DINH = 'http://10.0.2.2:3001';

export function diaChiApi(env: Record<string, string | undefined>): string {
  const v = env.EXPO_PUBLIC_API_URL?.trim();
  return (v ? v : API_MAC_DINH).replace(/\/+$/, '');
}
