import React, { useEffect, useState } from 'react';
import { ArrowLeft, LogOut, Save, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { ShopSettings, VoiceLang } from '../types/shop';

interface SettingsViewProps {
  settings: ShopSettings;
  onSaveSettings: (next: ShopSettings) => void;
  onLogout: () => void;
  onBackHome: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onSaveSettings,
  onLogout,
  onBackHome,
}) => {
  const [form, setForm] = useState<ShopSettings>(settings);
  const [savedFlag, setSavedFlag] = useState(false);
  const [aiInfo, setAiInfo] = useState<{
    aiConfigured: boolean;
    aiProvider: string | null;
    aiModel: string | null;
    aiMessage: string;
  } | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    api
      .health()
      .then((h) =>
        setAiInfo({
          aiConfigured: h.aiConfigured,
          aiProvider: h.aiProvider,
          aiModel: h.aiModel,
          aiMessage: h.aiMessage,
        })
      )
      .catch(() => {
        // ignore offline error
      });
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const initials =
      form.ownerName
        .trim()
        .split(/\s+/)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .slice(0, 2)
        .join('') || 'RB';

    onSaveSettings({ ...form, ownerInitials: initials });
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 2500);
  };

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 rounded-lg border border-light-outline-variant/60 dark:border-[#3E4945] bg-light-surface-container-lowest dark:bg-[#112038] px-3 py-2 text-[13px] font-semibold text-light-on-surface dark:text-[#D7E3FF] hover:border-light-primary transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Dashboard</span>
        </button>
        <div>
          <h2 className="font-headline text-[22px] leading-[28px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
            Shop Settings
          </h2>
          <p className="font-body text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4]">
            Configure your Kirana shop profile, voice assistant language, and display preferences
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-6 shadow-sm flex flex-col gap-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Shop Display Name
            </label>
            <input
              type="text"
              required
              value={form.shopName}
              onChange={(e) => setForm({ ...form, shopName: e.target.value })}
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[14px]"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Owner Name
            </label>
            <input
              type="text"
              required
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[14px]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Default Voice Assistant Language
            </label>
            <select
              value={form.defaultLang}
              onChange={(e) => setForm({ ...form, defaultLang: e.target.value as VoiceLang })}
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[14px]"
            >
              <option value="te">Telugu (తెలుగు)</option>
              <option value="en">English (India)</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
              Default Low Stock Alert Level
            </label>
            <input
              type="number"
              min="1"
              value={form.lowStockThreshold}
              onChange={(e) => setForm({ ...form, lowStockThreshold: Number(e.target.value) || 10 })}
              className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[14px] font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 pt-2 border-t border-light-outline-variant/40 dark:border-[#3E4945]">
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-[14px] font-semibold text-light-on-surface dark:text-[#D7E3FF]">
                Voice Readback Confirmation
              </div>
              <div className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                Speak out saved bill or udhar confirmation aloud using device speech
              </div>
            </div>
            <input
              type="checkbox"
              checked={form.speakConfirmations}
              onChange={(e) => setForm({ ...form, speakConfirmations: e.target.checked })}
              className="w-5 h-5 accent-light-primary rounded"
            />
          </label>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-[14px] font-semibold text-light-on-surface dark:text-[#D7E3FF]">
                Dark Mode Theme
              </div>
              <div className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                Switch dashboard surface between Daylight Mint and Deep Navy Night mode
              </div>
            </div>
            <input
              type="checkbox"
              checked={form.darkMode}
              onChange={(e) => {
                const nextDark = e.target.checked;
                const updated = { ...form, darkMode: nextDark };
                setForm(updated);
                onSaveSettings(updated);
              }}
              className="w-5 h-5 accent-light-primary rounded"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-light-outline-variant/40 dark:border-[#3E4945]">
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 rounded-lg border border-red-200 dark:border-red-800 px-4 py-2 text-[13px] font-semibold text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>

          <div className="flex items-center gap-3">
            {savedFlag && (
              <span className="text-[13px] font-semibold text-success dark:text-[#7BD7BD]">
                Settings saved!
              </span>
            )}
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-light-primary px-5 py-2.5 font-label text-[14px] font-semibold text-light-on-primary hover:bg-light-primary-container transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>Save Settings</span>
            </button>
          </div>
        </div>
      </form>

      {/* AI Voice Integration Status Card */}
      <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-6 shadow-sm flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-light-primary dark:text-[#7BD7BD]" />
            <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
              Voice AI Configuration Status
            </h3>
          </div>
          <span
            className={`rounded-full px-3 py-0.5 font-label text-[11px] font-semibold ${
              aiInfo?.aiConfigured
                ? 'bg-success-container text-on-success-container'
                : 'bg-warning-container text-on-warning-container'
            }`}
          >
            {aiInfo?.aiConfigured
              ? `Active (${aiInfo.aiProvider} · ${aiInfo.aiModel})`
              : 'Not Configured (Local Fallback)'}
          </span>
        </div>
        <p className="text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4]">
          {aiInfo?.aiMessage ||
            'AI voice understanding is optional. When no backend API key is set, Kirana Voice uses its built-in Telugu & English local parser.'}
        </p>
        <div className="rounded-xl bg-light-surface dark:bg-[#112038] border border-light-outline-variant/40 dark:border-[#3E4945] p-3.5 text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4] font-mono">
          <div># Configure in .env on the server (never stored in browser):</div>
          <div>AI_PROVIDER=gemini # or openai</div>
          <div>AI_MODEL=gemini-2.0-flash</div>
          <div>AI_API_KEY=your_api_key_here</div>
        </div>
      </section>
    </div>
  );
};
