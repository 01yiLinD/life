import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '十万种人生体验馆',
  description:
    '从 18 岁走到 60 岁的互动人生推演——代入真实的自己，和知乎上走过这条路的过来人对话。',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen antialiased selection:bg-blue-100 selection:text-blue-900">
        {children}
      </body>
    </html>
  );
}
