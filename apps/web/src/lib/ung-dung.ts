export const TEN_UNG_DUNG = 'DNL CRM';

export function dia_chi_api(env: Record<string, string | undefined>): string {
  return (env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001').replace(/\/+$/, '');
}
