import React from 'react';
import { ArrowLeft, Mic, Play } from 'lucide-react';
import { SAMPLE_VOICE_PHRASES } from '../utils/voiceParser';

interface HelpViewProps {
  onTryVoicePhrase: (phrase: string, lang: 'te' | 'en') => void;
  onBackHome: () => void;
}

export const HelpView: React.FC<HelpViewProps> = ({ onTryVoicePhrase, onBackHome }) => {
  const teluguPhrases = SAMPLE_VOICE_PHRASES.filter((p) => p.lang === 'te');
  const englishPhrases = SAMPLE_VOICE_PHRASES.filter((p) => p.lang === 'en');

  return (
    <div className="flex flex-col gap-6">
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
            Voice Commands Guide &amp; Help
          </h2>
          <p className="font-body text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4]">
            Speak naturally in Telugu or English to record sales, udhar, payments, expenses, or stock updates
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Telugu Commands */}
        <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-5 shadow-sm flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-light-secondary-container text-light-primary flex items-center justify-center">
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
                Telugu Voice Commands (తెలుగు)
              </h3>
              <p className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                Tap any example to test it on the Smart Shop Assistant
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            {teluguPhrases.map((p) => (
              <div
                key={p.id}
                className="rounded-xl bg-light-surface dark:bg-[#112038] border border-light-outline-variant/40 dark:border-[#3E4945] p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-light-primary dark:text-[#7BD7BD]">
                    {p.categoryLabel}
                  </div>
                  <div className="font-title text-[14px] font-semibold text-light-on-surface dark:text-[#D7E3FF]">
                    &ldquo;{p.phrase}&rdquo;
                  </div>
                  <div className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                    {p.translationOrHint}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onTryVoicePhrase(p.phrase, 'te')}
                  className="inline-flex items-center gap-1 rounded-lg bg-light-primary px-3 py-1.5 text-[12px] font-semibold text-light-on-primary hover:bg-light-primary-container shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Try</span>
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* English Commands */}
        <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-5 shadow-sm flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-info-container text-on-info-container flex items-center justify-center">
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
                English Voice Commands
              </h3>
              <p className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                Works seamlessly with Indian English pronunciation
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            {englishPhrases.map((p) => (
              <div
                key={p.id}
                className="rounded-xl bg-light-surface dark:bg-[#112038] border border-light-outline-variant/40 dark:border-[#3E4945] p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-info dark:text-[#93C5FD]">
                    {p.categoryLabel}
                  </div>
                  <div className="font-title text-[14px] font-semibold text-light-on-surface dark:text-[#D7E3FF]">
                    &ldquo;{p.phrase}&rdquo;
                  </div>
                  <div className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                    {p.translationOrHint}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onTryVoicePhrase(p.phrase, 'en')}
                  className="inline-flex items-center gap-1 rounded-lg bg-light-primary px-3 py-1.5 text-[12px] font-semibold text-light-on-primary hover:bg-light-primary-container shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Try</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
