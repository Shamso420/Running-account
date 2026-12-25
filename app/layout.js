import './globals.css';
import { Analytics } from '@vercel/analytics/next';
import Providers from '../components/Providers';

export const metadata = {
  title: 'The Running Account',
  description: 'Track customer debts, sales and invoices for your shop, in LBP and USD.',
  icons: { icon: '/logo.png' },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
        <Analytics />
      </body>
    </html>
  );
}
