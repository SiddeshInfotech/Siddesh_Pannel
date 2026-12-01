import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Roboto } from 'next/font/google';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';
import styles from './layout.module.css';
import Sidebar from '@/components/Sidebar';
import WorkspaceActions from '@/components/WorkspaceActions';
import { ToastProvider } from '@/components/Toast';
import AuthWrapper from '@/components/AuthWrapper';
import { getAdminSession } from '@/lib/auth';

// Self-hosted at build time (served from our own origin): no render-blocking request to Google
// on first load, and the CSP no longer needs to allow Google's font domains.
const roboto = Roboto({ weight: ['300', '400', '500', '700', '900'], subsets: ['latin'], display: 'swap', variable: '--font-roboto' });

export const metadata: Metadata = {
  title: 'Siddesh Tech — Admin Console',
  description:
    'One calm, secure command centre for every school, vendor and parent we serve — issue licence keys, track payments, watch every device live and verify each cryptographic handshake, all in a clean interface built to feel effortless in light or dark.',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getAdminSession();
  const sessionExists = !!session;

  return (
    <html lang="en" className={roboto.variable}>
      <body className="antialiased min-h-screen flex bg-background">
        <ToastProvider>
          <AuthWrapper sessionExists={sessionExists}>
            {/* Sidebar Nav */}
            {sessionExists && (
              <Suspense fallback={<div className="app-sidebar h-screen fixed left-0 top-0"></div>}>
                <Sidebar />
              </Suspense>
            )}

            {/* Content Wrapper */}
            <div className={`flex-1 ${sessionExists ? 'app-content' : ''} min-h-screen flex flex-col min-w-0`}>
              {sessionExists && (
                <>
                  <header className={`${styles.workspaceHeader} flex items-center justify-end gap-2 px-4`}>
                    <WorkspaceActions />
                  </header>
                  <div className={styles.workspaceEdge} aria-hidden="true" />
                </>
              )}
              {/* Main Workspace */}
              <main className="flex-1 pt-[calc(var(--sidebar-brand-height)+9px)] pb-8 pl-4 pr-4 overflow-y-auto">
                {sessionExists ? children : <div className="min-h-screen w-full bg-[#09090b]" />}
              </main>
            </div>
          </AuthWrapper>
        </ToastProvider>
        {/* Vercel Web Analytics: page views only (no cookies); a no-op outside Vercel deployments. */}
        <Analytics />
      </body>
    </html>
  );
}
