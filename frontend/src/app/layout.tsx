import type { Metadata } from 'next';
import { Lato } from 'next/font/google';
import { AuthProvider } from '@/lib/auth';
import './globals.css';

const lato = Lato({ variable: '--font-lato', subsets: ['latin'], weight: ['400', '700', '900'] });

export const metadata: Metadata = {
  title: 'IPL Live – team updates in real time',
  description: 'Follow your IPL teams and get notified the moment anything changes.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${lato.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
