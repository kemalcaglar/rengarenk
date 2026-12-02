import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Rengarenksite · Yönetim konsolu',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr">
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        />
      </head>
      {/* Tarayıcı eklentileri (ör. ColorZilla) <body>'ye nitelik ekliyor; yalnızca bu etiketin uyarısı susturulur */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
