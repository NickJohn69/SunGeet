import { useState } from 'react';
import { supabase } from '../lib/supabase';
import useAuthStore from '../store/authStore';
import { ArrowLeft, KeyRound, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

export default function Auth() {
  const { setSession, resetPassword } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState({ text: '', type: '' }); // type: 'error' or 'success'
  
  // mode: 'signin' | 'signup' | 'reset'
  const [mode, setMode] = useState('signin');

  const handleAuth = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage({ text: '', type: '' });

    try {
      if (mode === 'reset') {
        if (!email.trim()) {
          setMessage({ text: 'Please enter your email address.', type: 'error' });
          setLoading(false);
          return;
        }
        await resetPassword(email.trim());
        setMessage({ 
          text: `Password reset link sent to ${email}! Please check your email inbox.`, 
          type: 'success' 
        });
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        setMessage({ 
          text: 'Check your email for the confirmation link! You can sign in once verified.', 
          type: 'success' 
        });
        if (data?.session) setSession(data.session);
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        setSession(data.session);
      }
    } catch (error) {
      setMessage({ 
        text: error.error_description || error.message || 'Authentication error', 
        type: 'error' 
      });
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (newMode) => {
    setMode(newMode);
    setMessage({ text: '', type: '' });
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        {mode === 'reset' && (
          <button onClick={() => switchMode('signin')} className="back-button">
            <ArrowLeft size={16} /> Back to Sign In
          </button>
        )}

        <h1>
          {mode === 'signup' ? 'Create Account' : mode === 'reset' ? 'Reset Password' : 'Welcome Back'}
        </h1>
        <p className="subtitle">
          {mode === 'signup' 
            ? 'Join SunGeet today' 
            : mode === 'reset' 
            ? 'Enter your email to receive a reset link' 
            : 'Sign in to continue'}
        </p>
        
        {message.text && (
          <div className={`auth-message ${message.type}`}>
            {message.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{message.text}</span>
          </div>
        )}
        
        <form onSubmit={handleAuth}>
          <div className="input-group">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              placeholder="your@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          
          {mode !== 'reset' && (
            <div className="input-group">
              <div className="label-row">
                <label htmlFor="password">Password</label>
                {mode === 'signin' && (
                  <button 
                    type="button" 
                    onClick={() => switchMode('reset')}
                    className="forgot-link"
                  >
                    Forgot Password?
                  </button>
                )}
              </div>
              <input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          )}

          <button type="submit" disabled={loading} className="auth-button">
            {loading ? (
              <span className="flex-loader"><Loader2 size={18} className="spin" /> Processing...</span>
            ) : mode === 'signup' ? (
              'Sign Up'
            ) : mode === 'reset' ? (
              'Send Reset Link'
            ) : (
              'Sign In'
            )}
          </button>
        </form>

        <div className="auth-footer">
          {mode === 'reset' ? (
            <button onClick={() => switchMode('signin')} className="toggle-button">
              Back to Sign In
            </button>
          ) : mode === 'signup' ? (
            <button onClick={() => switchMode('signin')} className="toggle-button">
              Already have an account? Sign In
            </button>
          ) : (
            <button onClick={() => switchMode('signup')} className="toggle-button">
              Don't have an account? Sign Up
            </button>
          )}
        </div>
      </div>

      <style jsx>{`
        .auth-container {
          display: flex;
          justify-content: center;
          align-items: center;
          min-height: 80vh;
          padding: 20px;
        }
        .auth-card {
          background: rgba(28, 28, 30, 0.8);
          backdrop-filter: blur(16px);
          border: 1px solid rgba(255, 255, 255, 0.1);
          padding: 40px;
          border-radius: 24px;
          width: 100%;
          max-width: 400px;
          box-shadow: 0 20px 40px rgba(0, 0, 0, 0.6);
          text-align: center;
          position: relative;
        }
        .back-button {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: none;
          border: none;
          color: rgba(255, 255, 255, 0.4);
          font-size: 0.8rem;
          font-weight: 600;
          cursor: pointer;
          margin-bottom: 12px;
          transition: color 0.2s;
        }
        .back-button:hover {
          color: #fff;
        }
        h1 {
          font-size: 1.8rem;
          font-weight: 800;
          margin-bottom: 6px;
          color: #fff;
        }
        .subtitle {
          color: rgba(255, 255, 255, 0.4);
          font-size: 0.85rem;
          margin-bottom: 24px;
        }
        .auth-message {
          padding: 12px 16px;
          border-radius: 12px;
          font-size: 0.85rem;
          font-weight: 600;
          margin-bottom: 20px;
          text-align: left;
          line-height: 1.4;
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .auth-message.error {
          background: rgba(250, 45, 72, 0.1);
          border: 1px solid rgba(250, 45, 72, 0.2);
          color: #fa2d48;
        }
        .auth-message.success {
          background: rgba(34, 197, 94, 0.1);
          border: 1px solid rgba(34, 197, 94, 0.2);
          color: #22c55e;
        }
        form {
          display: flex;
          flex-direction: column;
          gap: 18px;
        }
        .input-group {
          text-align: left;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .label-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .forgot-link {
          background: none;
          border: none;
          color: #fa2d48;
          font-size: 0.75rem;
          font-weight: 700;
          cursor: pointer;
          padding: 0;
        }
        .forgot-link:hover {
          text-decoration: underline;
        }
        label {
          font-size: 0.8rem;
          font-weight: 700;
          color: rgba(255, 255, 255, 0.6);
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        input {
          background: rgba(0, 0, 0, 0.3);
          border: 1px solid rgba(255, 255, 255, 0.1);
          padding: 12px 16px;
          border-radius: 12px;
          color: #fff;
          font-size: 0.95rem;
          outline: none;
          transition: border-color 0.2s;
        }
        input:focus {
          border-color: #fa2d48;
        }
        .auth-button {
          background: #fa2d48;
          color: white;
          padding: 14px;
          border-radius: 12px;
          border: none;
          font-size: 0.85rem;
          font-weight: 800;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          cursor: pointer;
          transition: transform 0.2s, opacity 0.2s;
          margin-top: 6px;
        }
        .auth-button:hover:not(:disabled) {
          transform: translateY(-1px);
          opacity: 0.9;
        }
        .auth-button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .flex-loader {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
        }
        .auth-footer {
          margin-top: 24px;
        }
        .toggle-button {
          background: none;
          border: none;
          color: #fa2d48;
          cursor: pointer;
          font-size: 0.85rem;
          font-weight: 700;
        }
        .toggle-button:hover {
          text-decoration: underline;
        }
      `}</style>
    </div>
  );
}
