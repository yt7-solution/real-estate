import type { Metadata } from 'next';
import { Playfair_Display, Montserrat } from 'next/font/google';
import './globals.css';

const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-playfair',
  display: 'swap',
});

const montserrat = Montserrat({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  variable: '--font-montserrat',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Halden Peaks Residences',
  description:
    'Halden Peaks Residences — Luxury alpine living across forty-eight floors of timber, glass, and alpine light.',
  icons: {
    icon: 'data:,',
  },
  openGraph: {
    title: 'Halden Peaks Residences',
    description:
      'Halden Peaks Residences — Luxury alpine living across forty-eight floors of timber, glass, and alpine light.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Halden Peaks Residences',
    description:
      'Halden Peaks Residences — Luxury alpine living across forty-eight floors of timber, glass, and alpine light.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${playfair.variable} ${montserrat.variable}`}
    >
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
