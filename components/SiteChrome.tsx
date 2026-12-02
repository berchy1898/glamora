'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';

export function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');
  const lastTrackedRef = useRef<string>('');

  useEffect(() => {
    if (!pathname || isAdminRoute || pathname.startsWith('/articulo/')) return;
    if (lastTrackedRef.current === pathname) return;
    lastTrackedRef.current = pathname;

    fetch('/api/studio-config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'track_view', slug: `__page:${pathname}` }),
    }).catch(() => {});
  }, [pathname, isAdminRoute]);

  return (
    <>
      {!isAdminRoute && <Header />}
      {children}
      {!isAdminRoute && <Footer />}
    </>
  );
}
