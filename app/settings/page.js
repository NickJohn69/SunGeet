'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import useStore from '../../store/useStore';

// Account settings have their own screen in the aesthetic theme; the classic
// theme keeps them in the profile menu, so send it home.
export default function SettingsPage() {
  const isAesthetic = useStore((s) => s.isAesthetic);
  const router = useRouter();
  useEffect(() => {
    if (!isAesthetic && !sessionStorage.getItem('sungeet-aesthetic')) router.replace('/');
  }, [isAesthetic, router]);
  return null;
}
