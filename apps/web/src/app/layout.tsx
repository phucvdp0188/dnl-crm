import { colors, colorsGh, fontSize, spacing } from '@dnl/ui-tokens';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Providers } from '../components/providers';
import { KHOI_DONG_GIAO_DIEN } from '../lib/giao-dien-khoi-dong';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/800.css';
import './globals.css';
import './giao-dien-a.css';

export const metadata: Metadata = {
  title: 'DNL CRM',
  description: 'CRM nội bộ DNL',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

const bien = (tien_to: string, o: Record<string, string | number>, don_vi = '') =>
  Object.entries(o)
    .map(([k, v]) => `--${tien_to}${k}:${v}${don_vi}`)
    .join(';');

const BIEN_CSS = [
  `:root{${bien('', colors.light)};${bien('s-', spacing, 'px')};${bien('co-', fontSize, 'px')};color-scheme:light}`,
  `:root[data-giao-dien='gh']{${bien('', colorsGh.light)}}`,
  `@media (prefers-color-scheme:dark){:root{${bien('', colors.dark)};color-scheme:dark}:root[data-giao-dien='gh']{${bien('', colorsGh.dark)}}}`,
].join('');

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <style>{BIEN_CSS}</style>
        <script dangerouslySetInnerHTML={{ __html: KHOI_DONG_GIAO_DIEN }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
