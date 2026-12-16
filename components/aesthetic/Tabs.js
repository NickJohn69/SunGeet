'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import useStore from '../../store/useStore';
import useAuthStore from '../../store/authStore';
import { importLocalSong } from '../../lib/importLocalSong';
import s from './Tabs.module.css';

const TABS = [
  ['Wall', '/'],
  ['Search', '/search'],
  ['New', '/new'],
  ['Artists', '/artists'],
  ['Radio', '/radio'],
  ['Playlists', '/playlists'],
  ['Plans', '/plans'],
];

/** Section navigation of the aesthetic theme. */
export default function Tabs({ className = '' }) {
  const pathname = usePathname();
  const isAdmin = useAuthStore((st) => st.user && st.isSuperAdmin());
  const fileInput = useRef(null);
  const tabs = isAdmin ? [...TABS, ['Admin', '/admin']] : TABS;

  return (
    <nav aria-label="Sections" className={`${s.tabs} ${className}`}>
      {tabs.map(([name, href]) => (
        <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>
          {name}
        </Link>
      ))}
      <button type="button" onClick={() => fileInput.current?.click()}>Import</button>
      <input
        ref={fileInput}
        type="file"
        accept="audio/*"
        hidden
        onChange={(e) => {
          importLocalSong(e.target.files[0], useStore.getState());
          e.target.value = '';
        }}
      />
    </nav>
  );
}
