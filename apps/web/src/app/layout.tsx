import { colors, fontSize, spacing } from '@dnl/ui-tokens';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Providers } from '../components/providers';
import './globals.css';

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
  `@media (prefers-color-scheme:dark){:root{${bien('', colors.dark)};color-scheme:dark}}`,
].join('');

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <head>
        <style>{BIEN_CSS}</style>
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
