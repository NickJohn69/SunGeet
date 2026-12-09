import AppShell from '../components/AppShell';
import './globals.css';

export const metadata = {
  title: 'SunGeet : Geet Suna Moj Gara',
  description: 'Stream music, follow synced lyrics and build your own playlists.',
  applicationName: 'SunGeet',
  manifest: '/manifest.json',
  appleWebApp: { capable: true, title: 'SunGeet', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
  openGraph: { title: 'SunGeet', description: 'Geet Suna Moj Gara', type: 'website' },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#07060b',
  colorScheme: 'dark',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased bg-background text-foreground">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
