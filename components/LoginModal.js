'use client';

import { useState } from 'react';
import { X, Mail, Lock, User as UserIcon, Loader2, AlertCircle, CheckCircle2, ArrowLeft, KeyRound } from 'lucide-react';
import useAuthStore from '../store/authStore';

// Check if Clerk key is available in client env
const hasClerkKey = typeof window !== 'undefined' 
  ? Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) 
  : Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export default function LoginModal({ isOpen, onClose }) {
  // Mode: 'signin' | 'signup' | 'reset'
  const [mode, setMode] = useState('signin');
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const { login, signup, resetPassword } = useAuthStore();

  const handleAuth = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      if (mode === 'signup') {
        await signup(email, password, name);
        setSuccess("Verification email sent! Please check your inbox to confirm your account.");
        setMode('signin');
      } else if (mode === 'reset') {
        if (!email.trim()) {
          setError("Please enter your email address.");
          setIsLoading(false);
          return;
        }
        await resetPassword(email.trim());
        setSuccess(`Password reset link sent to ${email}! Please check your inbox.`);
      } else {
        await login(email, password);
        onClose();
      }
    } catch (err) {
      console.error("[Auth Error]", err);
      setError(err.message || "Authentication failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const switchMode = (newMode) => {
    setMode(newMode);
    setError(null);
    setSuccess(null);
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-fade-in" 
      onClick={onClose}
    >
      <div 
        className="w-full max-w-sm bg-[#1c1c1e] border border-white/10 rounded-[2rem] overflow-hidden shadow-2xl transition-all" 
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/5">
          <div className="flex items-center gap-2">
            {mode === 'reset' && (
              <button 
                onClick={() => switchMode('signin')}
                className="p-1 rounded-lg text-white/40 hover:text-white hover:bg-white/5 transition-colors"
                title="Back to Sign In"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <span className="text-lg font-black tracking-tight text-white">
              {mode === 'signup' ? 'Join SunGeet' : mode === 'reset' ? 'Reset Password' : 'Sign In'}
            </span>
          </div>

          <button 
            onClick={onClose} 
            className="p-2 rounded-full text-white/40 hover:text-white hover:bg-white/5 transition-all"
          >
            <X size={20} />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-8">
          {mode === 'reset' && (
            <p className="text-xs text-white/50 mb-4 leading-relaxed font-medium">
              Enter the email address associated with your SunGeet account and we'll send you a password reset link.
            </p>
          )}

          <form onSubmit={handleAuth} className="space-y-4">
            {error && (
              <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-xs font-bold flex items-start gap-2 animate-fade-in">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-400 text-xs font-bold flex items-start gap-2 animate-fade-in">
                <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                <span>{success}</span>
              </div>
            )}

            {mode === 'signup' && (
              <div className="relative group">
                <UserIcon size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-[#fa2d48] transition-colors" />
                <input 
                  type="text" 
                  required 
                  placeholder="Display Name" 
                  value={name} 
                  onChange={e => setName(e.target.value)} 
                  className="w-full pl-12 pr-4 py-3.5 rounded-xl bg-white/5 text-sm text-white border border-white/5 outline-none focus:border-[#fa2d48] transition-all placeholder:text-white/20" 
                />
              </div>
            )}

            <div className="relative group">
              <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-[#fa2d48] transition-colors" />
              <input 
                type="email" 
                required 
                placeholder="Email Address" 
                value={email} 
                onChange={e => setEmail(e.target.value)} 
                className="w-full pl-12 pr-4 py-3.5 rounded-xl bg-white/5 text-sm text-white border border-white/5 outline-none focus:border-[#fa2d48] transition-all placeholder:text-white/20" 
              />
            </div>

            {mode !== 'reset' && (
              <div className="space-y-1">
                <div className="relative group">
                  <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-[#fa2d48] transition-colors" />
                  <input 
                    type="password" 
                    required 
                    placeholder="Password" 
                    value={password} 
                    onChange={e => setPassword(e.target.value)} 
                    className="w-full pl-12 pr-4 py-3.5 rounded-xl bg-white/5 text-sm text-white border border-white/5 outline-none focus:border-[#fa2d48] transition-all placeholder:text-white/20" 
                  />
                </div>

                {mode === 'signin' && (
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-[11px] font-bold text-[#fa2d48] hover:underline flex items-center gap-1 transition-colors"
                    >
                      <KeyRound size={12} /> Forgot Password?
                    </button>
                  </div>
                )}
              </div>
            )}

            <button 
              type="submit" 
              disabled={isLoading} 
              className="w-full py-4 rounded-xl bg-[#fa2d48] text-white text-sm font-black tracking-widest uppercase hover:bg-[#fa2d48]/90 transition-all shadow-lg active:scale-95 disabled:opacity-50 disabled:active:scale-100 flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <Loader2 size={18} className="animate-spin" />
              ) : mode === 'signup' ? (
                'Create Account'
              ) : mode === 'reset' ? (
                'Send Reset Link'
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          {/* Switch Modes */}
          <div className="mt-8 text-center text-xs font-bold text-white/40">
            {mode === 'reset' ? (
              <button 
                onClick={() => switchMode('signin')} 
                className="text-[#fa2d48] hover:underline uppercase selection:bg-none outline-none"
              >
                Back to Sign In
              </button>
            ) : mode === 'signup' ? (
              <>
                MEMBER ALREADY?{' '}
                <button 
                  onClick={() => switchMode('signin')} 
                  className="text-[#fa2d48] hover:underline uppercase selection:bg-none outline-none"
                >
                  Sign In
                </button>
              </>
            ) : (
              <>
                NEW TO SUNGEET?{' '}
                <button 
                  onClick={() => switchMode('signup')} 
                  className="text-[#fa2d48] hover:underline uppercase selection:bg-none outline-none"
                >
                  Sign Up Now
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
