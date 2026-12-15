'use client';

import { useState, useEffect, useRef } from 'react';
import { Home, Search, Music, Radio, ListMusic, PlusSquare, User, LogOut, Sparkles, ShieldCheck, Crown, ChevronLeft, ChevronRight } from 'lucide-react';
import PremiumModal from './PremiumModal';
import useAuthStore from '../store/authStore';
import useStore from '../store/useStore';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';

/** Queue and play an audio file from this device. */
export function importLocalSong(file, { addToPlaylist, setCurrentSong }) {
  if (!file?.type.startsWith('audio/')) return;
  const song = {
    id: `local-${Date.now()}`,
    title: file.name.replace(/\.[^/.]+$/, ''),
    author: 'Local File',
    thumbnail: '/icons/icon-512.png',
    localUrl: URL.createObjectURL(file),
  };
  addToPlaylist(song);
  setCurrentSong(song);
}

export default function Sidebar() {
  const { user, logout, isSuperAdmin, userPlan } = useAuthStore();
  const { addToPlaylist, setCurrentSong, isSidebarOpen, setSidebarOpen } = useStore();
  const pathname = usePathname();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [isPremiumOpen, setIsPremiumOpen] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => { 
    setMounted(true);
    // On mobile, close sidebar by default
    if (window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  }, []);

  const handleFileImport = (e) => importLocalSong(e.target.files[0], { addToPlaylist, setCurrentSong });

  const navItems = [
    { name: 'Home', icon: Home, href: '/' },
    { name: 'Search', icon: Search, href: '/search' },
    { name: 'Artists', icon: User, href: '/artists' },
    { name: 'New', icon: Music, href: '/new' },
    { name: 'Radio', icon: Radio, href: '/radio' },
    { name: 'Playlists', icon: ListMusic, href: '/playlists' },
    { name: 'Plans', icon: Crown, href: '/plans' },
  ];

  return (
    <>
      {/* Mobile Overlay */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 z-[100] bg-black/60 lg:hidden animate-fade-in"
          onClick={() => setSidebarOpen(false)}
        />
      )}

    <aside 
      className={`
        liquid-glass liquid-glass-strong !fixed inset-y-2 left-2 z-[101] flex flex-col shrink-0 rounded-[2rem] py-6 pt-[calc(var(--safe-t)+1.5rem)]
        transition-[width,transform,padding,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]
        lg:!relative lg:inset-auto lg:z-10 lg:my-3 lg:ml-3 lg:pt-6 lg:translate-x-0
        ${isSidebarOpen ? 'w-64 px-4 translate-x-0 opacity-100' : 'w-64 lg:w-20 px-3 -translate-x-[110%] lg:translate-x-0 lg:opacity-100 opacity-0 pointer-events-none lg:pointer-events-auto'}
      `}
    >
      {/* Dynamic Collapse Button (Desktop Only) */}
      {mounted && isSidebarOpen !== undefined && (
        <button 
          onClick={() => setSidebarOpen(!isSidebarOpen)}
          aria-label={isSidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          className="hidden lg:flex absolute -right-3 top-24 w-6 h-6 bg-[#27272a] border border-white/10 rounded-full items-center justify-center text-white transition z-[110]"
        >
          {isSidebarOpen ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
        </button>
      )}

      {/* Logo Section */}
      <div onClick={() => router.push('/')} className={`flex items-center gap-3 px-3 mb-12 group cursor-pointer pt-2 overflow-hidden ${!isSidebarOpen && 'lg:justify-center lg:px-0'}`}>
        <img src="/icons/icon-192.png" alt="SunGeet" className="w-10 h-10 flex-shrink-0 rounded-[10px]" />
        {isSidebarOpen && <span className="text-[22px] font-black tracking-tighter text-white animate-fade-in">SunGeet</span>}
      </div>

      {/* Nav Area */}
      <nav className="flex-1 space-y-1.5 overflow-y-auto no-scrollbar overflow-x-hidden">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              onClick={() => window.innerWidth < 1024 && setSidebarOpen(false)}
              title={!isSidebarOpen ? item.name : ""}
              className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold border transition ${isActive ? 'text-white bg-white/[0.11] border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]' : 'border-transparent text-white/50 hover:text-white hover:bg-white/[0.06]'} ${!isSidebarOpen && 'lg:justify-center lg:px-0'}`}
            >
              <item.icon size={22} className={`flex-shrink-0 ${isActive ? 'text-[#ff6b81]' : 'text-white/40'}`} />
              {isSidebarOpen && <span className="truncate animate-fade-in">{item.name}</span>}
            </Link>
          );
        })}

        {/* Upgrade / Admin section */}
        <div className={`mt-8 space-y-4 ${!isSidebarOpen && 'lg:hidden'}`}>
          {mounted && user && !isSuperAdmin() && userPlan === 'free' && (
            <button 
              onClick={() => setIsPremiumOpen(true)}
              className="w-full text-left p-4 rounded-2xl bg-white/5 border border-white/5 hover:border-[#fa2d48]/30 transition"
            >
              <p className="text-[10px] font-black uppercase tracking-widest text-[#fa2d48] mb-1">Go Premium</p>
              <p className="text-[11px] font-bold text-white/40">Unlock all features.</p>
            </button>
          )}

          {mounted && isSuperAdmin() && (
            <Link 
              href="/admin"
              className="block p-4 rounded-2xl bg-[#fa2d48]/5 border border-[#fa2d48]/20 hover:border-[#fa2d48] transition"
            >
              <p className="text-[10px] font-black uppercase tracking-widest text-[#fa2d48] mb-1">Admin Panel</p>
              <p className="text-[11px] font-bold text-white/40">Manage SunGeet</p>
            </Link>
          )}
        </div>
      </nav>

      {/* Footer Area */}
      <div className={`mt-auto pt-6 border-t border-white/5 space-y-2 overflow-hidden ${!isSidebarOpen && 'lg:items-center'}`}>
        <input type="file" ref={fileInputRef} onChange={handleFileImport} accept="audio/*" className="hidden" />
        
        <button 
          onClick={() => fileInputRef.current?.click()}
          title="Import Locally"
          className={`w-full flex items-center gap-3 px-4 py-3 text-white/30 hover:text-white hover:bg-white/5 rounded-xl transition text-sm font-bold group ${!isSidebarOpen && 'lg:justify-center lg:px-0'}`}
        >
          <PlusSquare size={22} className="flex-shrink-0 group-hover:text-[#fa2d48] transition-colors" />
          {isSidebarOpen && <span className="truncate">Import Locally</span>}
        </button>

        {mounted && user && (
          <button 
            onClick={logout} 
            title="Sign Out"
            className={`w-full flex items-center gap-3 px-4 py-3 text-white/30 hover:text-[#fa2d48] hover:bg-white/5 rounded-xl transition text-sm font-bold group ${!isSidebarOpen && 'lg:justify-center lg:px-0'}`}
          >
            <LogOut size={22} className="flex-shrink-0 group-hover:text-[#fa2d48] transition-colors" />
            {isSidebarOpen && <span className="truncate">Sign Out</span>}
          </button>
        )}
      </div>
    </aside>
      <PremiumModal isOpen={isPremiumOpen} onClose={() => setIsPremiumOpen(false)} />
    </>
  );
}
