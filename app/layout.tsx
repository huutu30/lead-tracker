import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Nhật Ký Chi Tiết Từng Lượt Bấm Zalo, Gọi Điện & Form',
  description: 'Hệ thống theo dõi chuyển đổi Lead WordPress',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
