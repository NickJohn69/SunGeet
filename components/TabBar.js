'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { Home, ListMusic, Radio, Search, User } from 'lucide-react';

const TABS = [
  { name: 'Home', href: '/', icon: Home },
  { name: 'Search', href: '/search', icon: Search },
  { name: 'Radio', href: '/radio', icon: Radio },
  { name: 'Artists', href: '/artists', icon: User },
  { name: 'Playlists', href: '/playlists', icon: ListMusic },
];

export default function TabBar() {
  const pathname = usePathname();

  return (
    <nav aria-label="Primary" className="lg:hidden fixed z-40 left-2 right-2 bottom-[calc(var(--safe-b)+0.5rem)]">
      <div className="liquid-glass flex h-[var(--tabbar-h)] rounded-[1.75rem] p-1.5">
        {TABS.map(({ name, href, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-all active:scale-90 ${
                active ? 'text-white' : 'text-white/45'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="tab-pill"
                  className="absolute inset-0 rounded-[1.35rem] bg-white/[0.13] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <Icon size={20} className={`relative ${active ? 'text-[#ff6b81]' : ''}`} />
              <span className="relative">{name}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
