import React, { useState } from 'react';
import { AudioLines, Lock, Mail, Mic, Store, User, Building2, AlertCircle } from 'lucide-react';
import { api, ApiError, AuthResponse } from '../lib/api';

interface AuthViewProps {
  onAuthSuccess: (res: AuthResponse) => void;
}

export const AuthView: React.FC<AuthViewProps> = ({ onAuthSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [shopName, setShopName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login({ email: email.trim(), password })
          : await api.register({
              name: name.trim(),
              shopName: shopName.trim(),
              email: email.trim(),
              password,
            });
      onAuthSuccess(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to reach server. Please ensure the backend server is running.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-light-surface dark:bg-[#04132B] flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 rounded-2xl overflow-hidden shadow-lg border border-light-outline-variant/50 dark:border-[#3E4945] bg-light-surface-container-lowest dark:bg-[#0C1B33]">
        {/* Left Forest-Green Stitch Brand Panel */}
        <div className="md:col-span-5 bg-light-primary text-light-on-primary p-8 flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-4">
            <div className="w-12 h-12 rounded-xl bg-light-on-primary text-light-primary flex items-center justify-center shadow-sm">
              <Store className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-headline text-[26px] leading-[32px] font-bold">
                Kirana Voice
              </h1>
              <p className="font-body text-[14px] text-light-on-primary-container mt-1">
                Smart Shop. Smart Business.
              </p>
            </div>
            <p className="font-body text-[13px] leading-[20px] text-light-on-primary/90 mt-2">
              Manage your daily kirana sales, billing, stock, customer udhar, expenses &amp; reports using Telugu or English voice commands.
            </p>
            <div className="rounded-xl bg-light-primary-container/60 p-3.5 text-[12px] leading-[18px] text-light-on-primary">
              &ldquo;ఈరోజు 5 కిలోల బియ్యం అమ్మాను 300 రూపాయలు.&rdquo;
              <div className="text-light-on-primary-container mt-1">
                Telugu + English Voice Assistant built for Indian Kirana Shops
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-light-on-primary-container text-[12px] pt-4 border-t border-light-on-primary/15">
            <AudioLines className="w-4 h-4" />
            <Mic className="w-4 h-4" />
            <span>Voice-First · SQLite Isolated Per Shop</span>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center gap-5">
          {/* Toggle Tabs */}
          <div className="inline-flex rounded-xl bg-light-surface-container p-1 border border-light-outline-variant/50 dark:border-[#3E4945] dark:bg-[#112038] self-start">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`px-5 py-2 rounded-lg font-label text-[13px] font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant dark:text-[#BDC9C4]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`px-5 py-2 rounded-lg font-label text-[13px] font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant dark:text-[#BDC9C4]'
              }`}
            >
              Create Shop Account
            </button>
          </div>

          <div>
            <h2 className="font-headline text-[22px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
              {mode === 'login' ? 'Welcome back to your shop' : 'Register your Kirana Shop'}
            </h2>
            <p className="font-body text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4] mt-0.5">
              {mode === 'login'
                ? 'Sign in to access your shop ledger, inventory & voice assistant'
                : 'Create a private, isolated shop account in seconds'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-[13px] text-red-700 dark:text-red-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            {mode === 'register' && (
              <>
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                    Owner Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Ramaiah Babu"
                      className="w-full rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] pl-9 pr-3 py-2.5 text-[14px] text-light-on-surface dark:text-[#D7E3FF]"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                    Shop Name
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder="e.g. Sri Lakshmi Kirana Store"
                      className="w-full rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] pl-9 pr-3 py-2.5 text-[14px] text-light-on-surface dark:text-[#D7E3FF]"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@kirana.com"
                  className="w-full rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] pl-9 pr-3 py-2.5 text-[14px] text-light-on-surface dark:text-[#D7E3FF]"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] pl-9 pr-3 py-2.5 text-[14px] text-light-on-surface dark:text-[#D7E3FF]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full rounded-xl bg-light-primary text-light-on-primary py-3 font-label text-[14px] font-semibold hover:bg-light-primary-container disabled:opacity-60 transition-colors shadow-sm"
            >
              {loading
                ? mode === 'login'
                  ? 'Signing in...'
                  : 'Creating your shop...'
                : mode === 'login'
                ? 'Sign In to Dashboard'
                : 'Create Shop & Start'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
