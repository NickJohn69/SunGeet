'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, X } from 'lucide-react';
import useStore from '../../store/useStore';
import useAuthStore from '../../store/authStore';
import usePlayback from '../../store/usePlaybackStore';
import s from './Popups.module.css';

function Popup({ title, side, onClose, children }) {
  const card = useRef(null);
  useEffect(() => {
    card.current.focus();
    // Capture, so Escape closes the popup and nothing underneath it.
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      onClose();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className={`${s.backdrop} ${s[side]}`} onClick={onClose}>
      <div ref={card} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={s.card} onClick={(e) => e.stopPropagation()}>
        <div className={s.head}>
          <h2>{title}</h2>
          <button type="button" className={s.close} onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ── Notifications ───────────────────────────────────────────
export function Notifications({ onClose, onSignIn }) {
  const router = useRouter();
  const user = useAuthStore((st) => st.user);
  const userPlan = useAuthStore((st) => st.userPlan);
  const song = useStore((st) => st.currentSong);
  const isPlaying = useStore((st) => st.isPlaying);
  const queued = useStore((st) => st.playlist.length);
  const error = usePlayback((st) => st.error);
  const go = (href) => () => {
    onClose();
    router.push(href);
  };

  // Built from what is true right now; there is no notification server.
  const items = [
    error && { title: 'Playback problem', text: error },
    song && { title: isPlaying ? 'Now playing' : 'Paused', text: song.title },
    song && queued > 1 && { title: 'Queue', text: `${queued} songs lined up` },
    { title: 'New this week', text: 'Fresh releases are ready to play.', action: 'See new', run: go('/new') },
    !user && { title: 'Sign in', text: 'Keep your playlists and profile.', action: 'Sign in', run: () => { onClose(); onSignIn(); } },
    user && userPlan !== 'premium' && { title: 'Free plan', text: 'Up to 3 playlists of 10 songs.', action: 'See plans', run: go('/plans') },
  ].filter(Boolean);

  return (
    <Popup title="Notifications" side="right" onClose={onClose}>
      <ul className={s.list}>
        {items.map((item) => (
          <li key={item.title}>
            <div>
              <b>{item.title}</b>
              <span>{item.text}</span>
            </div>
            {item.action && <button type="button" className={s.pill} onClick={item.run}>{item.action}</button>}
          </li>
        ))}
      </ul>
    </Popup>
  );
}

// ── Profile ─────────────────────────────────────────────────
/** A small square JPEG: it travels inside the login token, so it must stay tiny. */
async function shrinkPhoto(file) {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  canvas.getContext('2d').drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 64, 64);
  return canvas.toDataURL('image/jpeg', 0.7);
}

export function Profile({ fallbackAvatar, onClose, onSignIn }) {
  const router = useRouter();
  const { user, userPlan, updateProfile, updateAvatar, changeEmail, changePassword, resetPassword, logout } = useAuthStore();
  const [name, setName] = useState(user?.user_metadata?.display_name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [passwords, setPasswords] = useState({ current: '', next: '', repeat: '' });
  const [status, setStatus] = useState(null); // { text, bad }
  const [busy, setBusy] = useState(false);

  const attempt = async (action, done) => {
    setBusy(true);
    setStatus({ text: 'Working…' });
    try {
      await action();
      setStatus({ text: done });
    } catch (err) {
      setStatus({ text: err.message, bad: true });
    }
    setBusy(false);
  };
  const submit = (action) => (e) => {
    e.preventDefault();
    action();
  };

  if (!user) {
    return (
      <Popup title="Your profile" side="left" onClose={onClose}>
        <p className={s.muted}>Sign in to edit your name, photo and password.</p>
        <button type="button" className={`${s.pill} ${s.solid}`} onClick={() => { onClose(); onSignIn(); }}>Sign in</button>
      </Popup>
    );
  }

  const savePassword = () => {
    const { current, next, repeat } = passwords;
    if (next.length < 6) return setStatus({ text: 'Use at least 6 characters.', bad: true });
    if (next !== repeat) return setStatus({ text: 'The new passwords don’t match.', bad: true });
    attempt(async () => {
      await changePassword(current, next);
      setPasswords({ current: '', next: '', repeat: '' });
    }, 'Password changed.');
  };

  const field = (key, placeholder, autoComplete) => (
    <input
      type="password"
      required
      placeholder={placeholder}
      aria-label={placeholder}
      autoComplete={autoComplete}
      value={passwords[key]}
      onChange={(e) => setPasswords((p) => ({ ...p, [key]: e.target.value }))}
    />
  );

  return (
    <Popup title="Your profile" side="left" onClose={onClose}>
      <div className={s.who}>
        <label className={s.photo} title="Change photo">
          <img src={user.user_metadata?.avatar || fallbackAvatar} alt="" />
          <Camera size={13} />
          <input
            type="file"
            accept="image/*"
            aria-label="Change photo"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files[0];
              e.target.value = '';
              if (file) attempt(async () => updateAvatar(await shrinkPhoto(file)), 'Photo updated.');
            }}
          />
        </label>
        <div>
          <b>{user.user_metadata?.display_name || user.email.split('@')[0]}</b>
          <span className={s.muted}>{userPlan === 'premium' ? 'Premium plan' : 'Free plan'}</span>
        </div>
      </div>

      {status && <p role="status" className={status.bad ? s.bad : s.muted}>{status.text}</p>}

      <form onSubmit={submit(() => attempt(() => updateProfile(name.trim()), 'Name saved.'))}>
        <h3>Name</h3>
        <div className={s.inline}>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Name" />
          <button type="submit" className={s.pill} disabled={busy}>Save</button>
        </div>
      </form>

      <form onSubmit={submit(() => attempt(() => changeEmail(email), 'Check your inbox to confirm the new email.'))}>
        <h3>Email</h3>
        <div className={s.inline}>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" />
          <button type="submit" className={s.pill} disabled={busy || email === user.email}>Change</button>
        </div>
      </form>

      <form onSubmit={submit(savePassword)}>
        <h3>Password</h3>
        {field('current', 'Current password', 'current-password')}
        {field('next', 'New password', 'new-password')}
        {field('repeat', 'Repeat new password', 'new-password')}
        <div className={s.actions}>
          <button type="submit" className={`${s.pill} ${s.solid}`} disabled={busy}>Change password</button>
          <button type="button" className={s.link} disabled={busy} onClick={() => attempt(() => resetPassword(user.email), 'Reset link sent to your email.')}>Forgot it?</button>
        </div>
      </form>

      <div className={s.actions}>
        <button type="button" className={s.pill} onClick={() => { onClose(); router.push('/plans'); }}>Manage plan</button>
        <button type="button" className={s.pill} onClick={() => { onClose(); logout(); }}>Sign out</button>
      </div>
    </Popup>
  );
}
