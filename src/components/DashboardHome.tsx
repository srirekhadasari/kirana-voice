import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  AudioLines,
  BarChart3,
  Calendar,
  CheckCircle2,
  CreditCard,
  Keyboard,
  Mic,
  MicOff,
  Package,
  ReceiptText,
  ShoppingCart,
  Sparkles,
  Store,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { api } from '../lib/api';
import { InventoryItem, NavView, ParsedVoiceCommand, PaymentMode, VoiceLang, VoiceQueryResult } from '../types/shop';
import { parseVoiceCommand, SAMPLE_VOICE_PHRASES } from '../utils/voiceParser';

export interface RecentTransactionItem {
  id: string;
  title: string;
  subtitle: string;
  amount: number;
  kind: 'sale' | 'payment' | 'expense';
}

interface DashboardHomeProps {
  shopName?: string;
  lang: VoiceLang;
  onChangeLang: (lang: VoiceLang) => void;
  todaySalesTotal: number;
  todayBillCount?: number;
  totalStockUnits: number;
  lowStockCount: number;
  totalUdharDue: number;
  udharCustomersDueCount: number;
  todayExpensesTotal: number;
  todayExpensesCount: number;
  lowStockItems?: InventoryItem[];
  recentTransactions?: RecentTransactionItem[];
  salesByMode?: Record<PaymentMode, number>;
  onNavigate: (view: NavView) => void;
  onCommitVoiceCommand: (parsed: ParsedVoiceCommand) => Promise<{
    message: string;
    queryResult?: VoiceQueryResult;
    error?: string;
  }>;
  externalPrefillCommand: string | null;
  onClearExternalPrefill: () => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  shopName = 'Kirana Voice',
  lang,
  onChangeLang,
  todaySalesTotal,
  todayBillCount = 0,
  totalStockUnits,
  lowStockCount,
  totalUdharDue,
  udharCustomersDueCount,
  todayExpensesTotal,
  todayExpensesCount,
  lowStockItems = [],
  recentTransactions = [],
  salesByMode = { Cash: 0, UPI: 0, Udhar: 0 },
  onNavigate,
  onCommitVoiceCommand,
  externalPrefillCommand,
  onClearExternalPrefill,
}) => {
  const [isListening, setIsListening] = useState(false);
  const [showCommandStrip, setShowCommandStrip] = useState(false);
  const [commandInput, setCommandInput] = useState('');
  const [parsedCommand, setParsedCommand] = useState<ParsedVoiceCommand | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('Ready to listen...');
  const [statusType, setStatusType] = useState<'ready' | 'listening' | 'saved'>('ready');
  const [isParsing, setIsParsing] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [queryResult, setQueryResult] = useState<VoiceQueryResult | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const parseDebounceRef = useRef<number | null>(null);

  useEffect(() => {
    api
      .health()
      .then((h) => {
        setAiConfigured(h.aiConfigured);
        if (!h.aiConfigured && h.aiMessage) {
          setAiNotice(h.aiMessage);
        }
      })
      .catch(() => {
        // ignore offline health error
      });
  }, []);

  const todayDisplay = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const parseCommandText = useCallback(
    async (text: string, targetLang: VoiceLang) => {
      const clean = text.trim();
      if (!clean) {
        setParsedCommand(null);
        return;
      }
      setVoiceError(null);
      setParsedCommand(parseVoiceCommand(clean, targetLang));
      setIsParsing(true);
      try {
        const res = await api.parseVoice(clean, targetLang);
        setParsedCommand(res.parsed);
        if (res.aiStatus) {
          setAiConfigured(res.aiStatus.aiConfigured);
        }
        if (res.fallbackNotice) {
          setAiNotice(res.fallbackNotice);
        } else {
          setAiNotice(null);
        }
      } catch {
        // Keep local fallback parse when offline
      } finally {
        setIsParsing(false);
      }
    },
    []
  );

  useEffect(() => {
    if (externalPrefillCommand) {
      setCommandInput(externalPrefillCommand);
      setQueryResult(null);
      setShowCommandStrip(true);
      void parseCommandText(externalPrefillCommand, lang);
      onClearExternalPrefill();
    }
  }, [externalPrefillCommand, lang, onClearExternalPrefill, parseCommandText]);

  useEffect(() => {
    return () => {
      if (parseDebounceRef.current) window.clearTimeout(parseDebounceRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, []);

  const openSampleOrVoice = (phrase?: string) => {
    const defaultPhrase =
      phrase ||
      (lang === 'te'
        ? 'ఈరోజు 5 కిలోల బియ్యం అమ్మాను 300 రూపాయలు.'
        : 'Sold 2 kg Sona Masoori Rice for 120 rupees.');
    setCommandInput(defaultPhrase);
    setQueryResult(null);
    setShowCommandStrip(true);
    void parseCommandText(defaultPhrase, lang);
  };

  const handleMicTap = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      setStatusType('ready');
      setStatusMessage('Ready to listen...');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (SpeechRec) {
      try {
        const recognition = new SpeechRec();
        recognition.lang = lang === 'te' ? 'te-IN' : 'en-IN';
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event) => {
          const transcript = event.results[0]?.[0]?.transcript || '';
          if (transcript.trim()) {
            setCommandInput(transcript);
            setQueryResult(null);
            setShowCommandStrip(true);
            setStatusType('ready');
            setStatusMessage('Voice captured — confirm below');
            void parseCommandText(transcript, lang);
          }
          setIsListening(false);
        };

        recognition.onerror = (ev) => {
          setIsListening(false);
          setStatusType('ready');
          setStatusMessage(
            ev.error === 'not-allowed'
              ? 'Microphone permission denied — type command below'
              : 'Mic unavailable — type or pick a command below'
          );
          setShowCommandStrip(true);
          if (!commandInput) openSampleOrVoice();
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        recognitionRef.current = recognition;
        setVoiceError(null);
        setIsListening(true);
        setStatusType('listening');
        setStatusMessage(lang === 'te' ? 'Listening in Telugu...' : 'Listening in English...');
        recognition.start();
        return;
      } catch {
        setIsListening(false);
      }
    }

    // Fallback when Web Speech API is unavailable: open interactive voice simulator/text strip
    setStatusMessage('Browser voice unavailable — type or pick a command');
    openSampleOrVoice();
  };

  const handleInputChange = (val: string) => {
    setCommandInput(val);
    setVoiceError(null);
    setQueryResult(null);
    if (parseDebounceRef.current) window.clearTimeout(parseDebounceRef.current);

    if (val.trim()) {
      setParsedCommand(parseVoiceCommand(val, lang));
      parseDebounceRef.current = window.setTimeout(() => {
        void parseCommandText(val, lang);
      }, 250);
    } else {
      setParsedCommand(null);
    }
  };

  const updateMissingField = (field: 'itemName' | 'qty' | 'amount' | 'customerName', value: string) => {
    setParsedCommand((prev) => {
      if (!prev) return prev;
      const next: ParsedVoiceCommand = { ...prev };
      if (field === 'itemName') next.itemName = value;
      if (field === 'customerName') next.customerName = value;
      if (field === 'qty') next.qty = value ? Number(value) : null;
      if (field === 'amount') next.amount = value ? Number(value) : null;

      // Recompute whether all required fields are now satisfied
      const missing: NonNullable<ParsedVoiceCommand['missingFields']> = [];
      if ((next.actionType === 'sale' || next.actionType === 'stock') && !next.itemName?.trim()) {
        missing.push('itemName');
      }
      if ((next.actionType === 'sale' || next.actionType === 'stock') && (!next.qty || next.qty <= 0)) {
        missing.push('qty');
      }
      if (
        (next.actionType === 'sale' ||
          next.actionType === 'udhar' ||
          next.actionType === 'payment' ||
          next.actionType === 'expense') &&
        (!next.amount || next.amount <= 0)
      ) {
        missing.push('amount');
      }
      if ((next.actionType === 'udhar' || next.actionType === 'payment') && !next.customerName?.trim()) {
        missing.push('customerName');
      }

      next.needsMoreInfo = missing.length > 0;
      if (!next.needsMoreInfo) {
        next.followUpQuestion = undefined;
        if (next.actionType === 'sale') {
          next.summary = `Sale: ${next.itemName} ${next.qty} ${next.unit ?? 'kg'} (₹${(next.amount ?? 0).toLocaleString('en-IN')})`;
        } else if (next.actionType === 'stock') {
          next.summary = `Restock: +${next.qty} ${next.unit ?? 'kg'} ${next.itemName}`;
        } else if (next.actionType === 'udhar') {
          next.summary = `Customer Udhar: ₹${(next.amount ?? 0).toLocaleString('en-IN')} added for ${next.customerName}`;
        } else if (next.actionType === 'payment') {
          next.summary = `Payment Received: ₹${(next.amount ?? 0).toLocaleString('en-IN')} from ${next.customerName}`;
        } else if (next.actionType === 'expense') {
          next.summary = `Expense (${next.expenseCategory ?? 'Others'}): ₹${(next.amount ?? 0).toLocaleString('en-IN')}`;
        }
      }
      return next;
    });
  };

  const handleSaveCommand = async () => {
    if (!parsedCommand || parsedCommand.needsMoreInfo || isCommitting) return;
    setIsCommitting(true);
    setVoiceError(null);
    try {
      const res = await onCommitVoiceCommand(parsedCommand);
      if (res.error) {
        setVoiceError(res.error);
        return;
      }
      if (res.queryResult) {
        setQueryResult(res.queryResult);
        setShowCommandStrip(false);
        setStatusType('saved');
        setStatusMessage(res.message);
      } else {
        setShowCommandStrip(false);
        setStatusType('saved');
        setStatusMessage(res.message);
      }
    } finally {
      setIsCommitting(false);
    }
  };

  const handleCancelCommand = () => {
    setShowCommandStrip(false);
    setVoiceError(null);
    setStatusType('ready');
    setStatusMessage('Ready to listen...');
  };

  const activeSamples = SAMPLE_VOICE_PHRASES.filter((p) => p.lang === lang);

  return (
    <div className="flex flex-col gap-6">
      {/* Hero Smart Shop Voice Assistant Banner */}
      <section
        aria-label="Smart Shop Voice Assistant"
        className="rounded-2xl bg-gradient-to-r from-[#E6F4EA] via-[#F3FAF5] to-[#E5F4EC] dark:from-[#112038] dark:to-[#112038] border border-light-outline-variant/40 dark:border-[#3E4945] p-6 shadow-sm overflow-hidden"
      >
        <div className="grid grid-cols-12 gap-4 md:gap-6 items-start">
          {/* Left Headline */}
          <div className="col-span-7 md:col-span-4 order-1 flex flex-col gap-2 self-center">
            <h2 className="font-headline text-[28px] leading-[36px] tracking-[-0.25px] font-bold text-light-on-surface dark:text-[#D7E3FF] text-balance">
              Your Smart Shop
              <br />
              Assistant
            </h2>
            <p className="font-body text-[16px] leading-[24px] text-light-on-surface-variant dark:text-[#BDC9C4] text-pretty">
              Speak naturally to manage your kirana shop
            </p>
            <div className="mt-2">
              <button
                type="button"
                onClick={() => openSampleOrVoice()}
                className="inline-flex items-center gap-2 text-[13px] font-label font-semibold text-light-primary dark:text-[#7BD7BD] hover:underline whitespace-nowrap"
              >
                <Keyboard className="w-4 h-4" />
                <span>Try sample or type command</span>
              </button>
            </div>
          </div>

          {/* Center Prominent Mic + Waveform + Language Toggle */}
          <div className="col-span-12 md:col-span-4 order-3 md:order-2 flex flex-col items-center gap-2.5 self-center">
            <div className="flex items-center gap-4">
              {/* Left Waveform */}
              <div className="flex items-center gap-1 h-12" aria-hidden="true">
                <span
                  className={`w-1.5 h-4 rounded-full bg-light-primary/50 dark:bg-[#7BD7BD]/50 ${isListening ? 'wave-bar' : 'wave-bar-idle'
                    }`}
                  style={{ animationDelay: '0ms' }}
                />
                <span
                  className={`w-1.5 h-8 rounded-full bg-light-primary/80 dark:bg-[#7BD7BD]/80 ${isListening ? 'wave-bar' : 'wave-bar-idle'
                    }`}
                  style={{ animationDelay: '150ms' }}
                />
                <span
                  className={`w-1.5 h-5 rounded-full bg-light-primary/60 dark:bg-[#7BD7BD]/60 ${isListening ? 'wave-bar' : 'wave-bar-idle'
                    }`}
                  style={{ animationDelay: '300ms' }}
                />
              </div>

              {/* Concentric Voice Orb Button */}
              <div className="relative flex items-center justify-center w-28 h-28 rounded-full bg-light-secondary-container/60 dark:bg-[#0D7C66]/30">
                {isListening && (
                  <span className="absolute inset-0 rounded-full bg-light-primary/30 animate-ping" />
                )}
                <button
                  type="button"
                  onClick={handleMicTap}
                  aria-label={isListening ? 'Stop listening' : 'Tap or Speak'}
                  className={`relative z-10 w-24 h-24 rounded-full shadow-lg ring-4 ring-light-surface-container-lowest dark:ring-[#0C1B33] flex items-center justify-center transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-light-primary ${isListening
                    ? 'bg-[#BA1A1A] text-white'
                    : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                    }`}
                >
                  {isListening ? <MicOff className="w-10 h-10" /> : <Mic className="w-10 h-10" />}
                </button>
              </div>

              {/* Right Waveform */}
              <div className="flex items-center gap-1 h-12" aria-hidden="true">
                <span
                  className={`w-1.5 h-5 rounded-full bg-light-primary/60 dark:bg-[#7BD7BD]/60 ${isListening ? 'wave-bar' : 'wave-bar-idle'
                    }`}
                  style={{ animationDelay: '200ms' }}
                />
                <span
                  className={`w-1.5 h-8 rounded-full bg-light-primary/80 dark:bg-[#7BD7BD]/80 ${isListening ? 'wave-bar' : 'wave-bar-idle'
                    }`}
                  style={{ animationDelay: '50ms' }}
                />
                <span
                  className={`w-1.5 h-4 rounded-full bg-light-primary/50 dark:bg-[#7BD7BD]/50 ${isListening ? 'wave-bar' : 'wave-bar-idle'
                    }`}
                  style={{ animationDelay: '350ms' }}
                />
              </div>
            </div>

            <span className="font-headline text-[16px] leading-[24px] font-semibold text-light-on-surface dark:text-[#D7E3FF]">
              {isListening ? 'Listening... Tap to Stop' : 'Tap or Speak'}
            </span>

            {/* Language Toggle */}
            <div
              role="group"
              aria-label="Voice assistant language"
              className="inline-flex rounded-full bg-light-surface-container-lowest dark:bg-[#0C1B33] p-1 border border-light-outline-variant/60 dark:border-[#3E4945] shadow-sm"
            >
              <button
                type="button"
                onClick={() => onChangeLang('te')}
                className={`px-4 py-1 rounded-full font-label text-[12px] leading-[16px] font-semibold transition-colors whitespace-nowrap shrink-0 ${lang === 'te'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant dark:text-[#BDC9C4] hover:text-light-on-surface'
                  }`}
              >
                Telugu
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                className={`px-4 py-1 rounded-full font-label text-[12px] leading-[16px] font-semibold transition-colors whitespace-nowrap shrink-0 ${lang === 'en'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant dark:text-[#BDC9C4] hover:text-light-on-surface'
                  }`}
              >
                English
              </button>
            </div>

            {/* Ready / Saved Pill */}
            <div
              className={`inline-flex items-center gap-1.5 rounded-full px-5 py-1.5 font-label text-[12px] leading-[16px] font-semibold whitespace-nowrap ${statusType === 'listening'
                ? 'bg-warning-container text-on-warning-container'
                : 'bg-success-container text-on-success-container'
                }`}
            >
              {statusType === 'saved' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AudioLines className="w-4 h-4 shrink-0" />
              )}
              <span>{statusMessage}</span>
            </div>
          </div>

          {/* Right Top Kirana Store Illustration */}
          <div className="col-span-5 md:col-span-4 order-2 md:order-3 self-start relative flex items-start justify-end">
            {!imgFailed ? (
              <img
                src="/src/assets/images/kirana_store_illustration_1796056228382.jpg"
                alt="Illustrated smiling Indian woman kirana shopkeeper in front of Kirana Store"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-36 sm:h-48 md:h-60 object-cover object-top rounded-xl shadow-sm"
              />
            ) : (
              <div className="w-full h-36 sm:h-48 md:h-60 rounded-xl bg-light-primary/15 border border-light-outline-variant/50 flex flex-col items-center justify-center gap-2 text-light-primary">
                <Store className="w-10 h-10" />
                <span className="font-headline font-bold text-xs sm:text-sm text-center px-2">
                  {shopName}
                </span>
              </div>
            )}
            <div className="hidden sm:block absolute bottom-3 right-3 rounded-xl bg-[#FFFDF2]/95 dark:bg-[#0C1B33]/95 border border-light-outline-variant/60 dark:border-[#3E4945] px-3 py-1.5 shadow-sm max-w-[140px] text-center">
              <span className="font-label text-[11px] leading-[14px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
                Manage Your Business by Voice!
              </span>
            </div>
          </div>
        </div>

        {/* Interactive Voice Confirmation & Quick Sample Strip */}
        {showCommandStrip && (
          <div className="mt-5 pt-4 border-t border-light-outline-variant/40 dark:border-[#3E4945] flex flex-col gap-3">
            {/* Quick sample phrases */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-label text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4] mr-1">
                Quick {lang === 'te' ? 'Telugu' : 'English'} examples:
              </span>
              {activeSamples.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => openSampleOrVoice(sample.phrase)}
                  className={`px-3 py-1 rounded-lg text-[12px] font-medium border transition-colors whitespace-nowrap ${commandInput === sample.phrase
                    ? 'bg-light-primary text-light-on-primary border-light-primary'
                    : 'bg-light-surface-container-lowest dark:bg-[#0C1B33] text-light-on-surface dark:text-[#D7E3FF] border-light-outline-variant/60 dark:border-[#3E4945] hover:border-light-primary'
                    }`}
                >
                  {sample.categoryLabel}: {sample.translationOrHint.split(':')[1] || sample.translationOrHint}
                </button>
              ))}
            </div>

            {/* Editable command + parsed confirmation */}
            <div className="flex flex-col gap-3 bg-light-surface-container-lowest dark:bg-[#0C1B33] rounded-xl p-3.5 border border-light-outline-variant/50 dark:border-[#3E4945]">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex-1 flex flex-col gap-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-success-container text-on-success-container px-2.5 py-0.5 font-label text-[11px] font-semibold whitespace-nowrap">
                      {parsedCommand?.detectedLang === 'te' ? 'Telugu Detected' : 'English Detected'}
                    </span>
                    {parsedCommand?.aiUsed ? (
                      <span className="rounded-full bg-info-container text-on-info-container px-2.5 py-0.5 font-label text-[11px] font-semibold whitespace-nowrap">
                        AI Interpreted
                      </span>
                    ) : (
                      <span className="rounded-full bg-light-surface-container text-light-on-surface-variant dark:bg-[#1C2A43] dark:text-[#BDC9C4] px-2.5 py-0.5 font-label text-[11px] font-semibold whitespace-nowrap">
                        {aiConfigured === false ? 'Local Voice Fallback (No AI Key)' : 'Local Parser'}
                      </span>
                    )}
                    {isParsing && (
                      <span className="text-[11px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                        Analyzing...
                      </span>
                    )}
                    <span className="font-title text-[14px] font-semibold text-light-primary dark:text-[#7BD7BD]">
                      {parsedCommand ? `→ ${parsedCommand.summary}` : 'Type or speak a command'}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={commandInput}
                    onChange={(e) => handleInputChange(e.target.value)}
                    placeholder={
                      lang === 'te'
                        ? 'ఉదా: ఈరోజు 5 కిలోల బియ్యం అమ్మాను 300 రూపాయలు'
                        : 'e.g. Sold 2 kg rice for 120 rupees'
                    }
                    aria-label="Voice command transcript"
                    className="w-full rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3 py-2 text-[14px] text-light-on-surface dark:text-[#D7E3FF] focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCancelCommand}
                    className="rounded-lg border border-light-outline-variant dark:border-[#3E4945] bg-light-surface-container-lowest dark:bg-[#112038] px-4 py-2 font-label text-[13px] font-semibold text-light-on-surface dark:text-[#D7E3FF] hover:bg-light-surface-container transition-colors whitespace-nowrap"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCommand}
                    disabled={!parsedCommand || Boolean(parsedCommand.needsMoreInfo) || isCommitting}
                    className="rounded-lg bg-light-primary px-4 py-2 font-label text-[13px] font-semibold text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    {isCommitting
                      ? 'Saving...'
                      : parsedCommand?.isQuery
                        ? 'Confirm & View'
                        : 'Confirm & Save'}
                  </button>
                </div>
              </div>

              {/* Follow-up prompt when required details are missing */}
              {parsedCommand?.needsMoreInfo && (
                <div className="rounded-lg bg-warning-container/60 dark:bg-[#7A4200]/30 border border-warning/40 p-3 flex flex-col gap-2.5">
                  <div className="text-[13px] font-semibold text-on-warning-container dark:text-[#FCD34D]">
                    {parsedCommand.followUpQuestion || 'Some details are missing. Please fill them below before saving:'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {parsedCommand.missingFields?.includes('itemName') && (
                      <input
                        type="text"
                        value={parsedCommand.itemName ?? ''}
                        onChange={(e) => updateMissingField('itemName', e.target.value)}
                        placeholder="Product name (e.g. Rice)"
                        className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface-container-lowest dark:bg-[#112038] px-3 py-1.5 text-[13px]"
                      />
                    )}
                    {parsedCommand.missingFields?.includes('customerName') && (
                      <input
                        type="text"
                        value={parsedCommand.customerName ?? ''}
                        onChange={(e) => updateMissingField('customerName', e.target.value)}
                        placeholder="Customer name (e.g. Ramesh)"
                        className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface-container-lowest dark:bg-[#112038] px-3 py-1.5 text-[13px]"
                      />
                    )}
                    {(parsedCommand.missingFields?.includes('qty') || parsedCommand.actionType === 'sale' || parsedCommand.actionType === 'stock') && (
                      <input
                        type="number"
                        min="0.1"
                        step="any"
                        value={parsedCommand.qty ?? ''}
                        onChange={(e) => updateMissingField('qty', e.target.value)}
                        placeholder={`Quantity (${parsedCommand.unit ?? 'kg'})`}
                        className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface-container-lowest dark:bg-[#112038] px-3 py-1.5 text-[13px]"
                      />
                    )}
                    {(parsedCommand.missingFields?.includes('amount') || !parsedCommand.isQuery && parsedCommand.actionType !== 'stock') && (
                      <input
                        type="number"
                        min="1"
                        step="any"
                        value={parsedCommand.amount ?? ''}
                        onChange={(e) => updateMissingField('amount', e.target.value)}
                        placeholder="Amount / Price (₹)"
                        className="rounded-lg border border-light-outline-variant/70 dark:border-[#3E4945] bg-light-surface-container-lowest dark:bg-[#112038] px-3 py-1.5 text-[13px]"
                      />
                    )}
                  </div>
                </div>
              )}

              {voiceError && (
                <div role="alert" className="flex items-center gap-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3 py-2 text-[13px] text-red-700 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{voiceError}</span>
                </div>
              )}

              {aiNotice && !parsedCommand?.aiUsed && (
                <div className="text-[11px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                  {aiNotice}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Voice Query Answer Banner */}
        {queryResult && (
          <div className="mt-4 pt-4 border-t border-light-outline-variant/40 dark:border-[#3E4945] flex flex-wrap items-center justify-between gap-3 bg-light-surface-container-lowest dark:bg-[#0C1B33] rounded-xl p-4 border">
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-semibold text-light-primary dark:text-[#7BD7BD]">
                {queryResult.title}
              </div>
              <div className="text-[14px] font-semibold text-light-on-surface dark:text-[#D7E3FF] mt-0.5">
                {lang === 'te' ? queryResult.answerTe : queryResult.answerEn}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {queryResult.navigateTo && (
                <button
                  type="button"
                  onClick={() => onNavigate(queryResult.navigateTo!)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-light-primary px-3.5 py-2 text-[12px] font-semibold text-light-on-primary hover:bg-light-primary-container"
                >
                  <span>Open {queryResult.navigateTo}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setQueryResult(null)}
                className="rounded-lg border border-light-outline-variant/60 px-3 py-2 text-[12px] font-semibold"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Today's Overview */}
      <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-6 shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-light-primary dark:text-[#7BD7BD]" />
            <h2 className="font-headline text-[18px] leading-[24px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
              Today&apos;s Overview
            </h2>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-light-outline-variant/60 dark:border-[#3E4945] bg-light-surface dark:bg-[#112038] px-3.5 py-1.5 font-label text-[12px] font-semibold text-light-on-surface dark:text-[#D7E3FF]">
            <Calendar className="w-4 h-4 text-light-primary dark:text-[#7BD7BD]" />
            <span className="tabular-nums">{todayDisplay}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
          <button
            type="button"
            onClick={() => onNavigate('sales')}
            className="text-left rounded-xl bg-success-container/55 dark:bg-[#0D5022]/30 border border-light-outline-variant/40 dark:border-[#3E4945] p-4 flex items-center gap-3 hover:border-light-primary transition-colors"
          >
            <div className="w-11 h-11 rounded-xl bg-success text-on-success flex items-center justify-center shrink-0">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="font-label text-[12px] leading-[16px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Today&apos;s Sales
              </p>
              <div className="flex items-baseline gap-2">
                <span className="font-headline text-[22px] leading-[28px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums">
                  ₹{todaySalesTotal.toLocaleString('en-IN')}
                </span>
                <span className="font-label text-[12px] font-semibold text-success dark:text-[#7BD7BD] tabular-nums whitespace-nowrap">
                  {todayBillCount} bills
                </span>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('stock')}
            className="text-left rounded-xl bg-info-container/55 dark:bg-[#174EA6]/25 border border-light-outline-variant/40 dark:border-[#3E4945] p-4 flex items-center gap-3 hover:border-light-primary transition-colors"
          >
            <div className="w-11 h-11 rounded-xl bg-info text-on-info flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="font-label text-[12px] leading-[16px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Total Stock Items
              </p>
              <div className="flex items-baseline gap-2">
                <span className="font-headline text-[22px] leading-[28px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums">
                  {totalStockUnits.toLocaleString('en-IN')}
                </span>
                <span className="font-label text-[12px] font-semibold text-info dark:text-[#93C5FD] tabular-nums whitespace-nowrap">
                  {lowStockCount} low
                </span>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('udhar')}
            className="text-left rounded-xl bg-warning-container/60 dark:bg-[#7A4200]/25 border border-light-outline-variant/40 dark:border-[#3E4945] p-4 flex items-center gap-3 hover:border-light-primary transition-colors"
          >
            <div className="w-11 h-11 rounded-xl bg-warning text-on-warning flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="font-label text-[12px] leading-[16px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Customer Udhar
              </p>
              <div className="flex items-baseline gap-2">
                <span className="font-headline text-[22px] leading-[28px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums">
                  ₹{totalUdharDue.toLocaleString('en-IN')}
                </span>
                <span className="font-label text-[12px] font-semibold text-on-warning-container dark:text-[#FCD34D] tabular-nums whitespace-nowrap">
                  {udharCustomersDueCount} due
                </span>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('expenses')}
            className="text-left rounded-xl bg-light-surface-container dark:bg-[#1C2A43] border border-light-outline-variant/40 dark:border-[#3E4945] p-4 flex items-center gap-3 hover:border-light-primary transition-colors"
          >
            <div className="w-11 h-11 rounded-xl bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="font-label text-[12px] leading-[16px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                Today&apos;s Expenses
              </p>
              <div className="flex items-baseline gap-2">
                <span className="font-headline text-[22px] leading-[28px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums">
                  ₹{todayExpensesTotal.toLocaleString('en-IN')}
                </span>
                <span className="font-label text-[12px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4] tabular-nums whitespace-nowrap">
                  {todayExpensesCount} logs
                </span>
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* Business Features Grid (2x3) */}
      <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-6 shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-light-primary dark:text-[#7BD7BD]" />
            <h2 className="font-headline text-[18px] leading-[24px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
              Business Features
            </h2>
          </div>
          <span className="font-body text-[12px] leading-[16px] text-light-on-surface-variant dark:text-[#BDC9C4]">
            Click or Speak to use any feature
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
          <button
            type="button"
            onClick={() => onNavigate('stock')}
            className="text-left rounded-xl bg-warning-container/45 dark:bg-[#7A4200]/20 border border-light-outline-variant/40 dark:border-[#3E4945] p-4 flex items-center justify-between gap-3 hover:border-light-primary transition-colors group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                <Package className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-title text-[16px] leading-[24px] font-semibold text-light-on-surface dark:text-[#D7E3FF] whitespace-nowrap">
                  Stock Management
                </h3>
                <p className="font-body text-[12px] leading-[16px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Add products &amp; check stock
                </p>
              </div>
            </div>
            <span className="w-8 h-8 rounded-full bg-light-surface-container-lowest dark:bg-[#112038] border border-light-outline-variant/60 dark:border-[#3E4945] flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
              <ArrowRight className="w-4 h-4 text-light-on-surface dark:text-[#D7E3FF]" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('sales')}
            className="text-left rounded-xl bg-success-container/45 dark:bg-[#0D5022]/20 border border-light-outline-variant/40 dark:border-[#3E4945] p-4 flex items-center justify-between gap-3 hover:border-light-primary transition-colors group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                <ReceiptText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-title text-[16px] leading-[24px] font-semibold text-light-on-surface dark:text-[#D7E3FF] whitespace-nowrap">
                  Sales &amp; Billing
                </h3>
                <p className="font-body text-[12px] leading-[16px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Record sales &amp; bills
                </p>
              </div>
            </div>
            <span className="w-8 h-8 rounded-full bg-light-surface-container-lowest dark:bg-[#112038] border border-light-outline-variant/60 dark:border-[#3E4945] flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
              <ArrowRight className="w-4 h-4 text-light-on-surface dark:text-[#D7E3FF]" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('udhar')}
            className="text-left rounded-xl bg-info-container/45 dark:bg-[#174EA6]/20 border border-light-outline-variant/40 dark:border-[#3E4945] p-4 flex items-center justify-between gap-3 hover:border-light-primary transition-colors group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-title text-[16px] leading-[24px] font-semibold text-light-on-surface dark:text-[#D7E3FF] whitespace-nowrap">
                  Customer Udhar
                </h3>
                <p className="font-body text-[12px] leading-[16px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Track credit &amp; repayments
                </p>
              </div>
            </div>
            <span className="w-8 h-8 rounded-full bg-light-surface-container-lowest dark:bg-[#112038] border border-light-outline-variant/60 dark:border-[#3E4945] flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
              <ArrowRight className="w-4 h-4 text-light-on-surface dark:text-[#D7E3FF]" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('payments')}
            className="text-left rounded-xl bg-light-surface-container/60 dark:bg-[#1C2A43]/60 border border-light-outline-variant/40 dark:border-[#3E4945] p-4 flex items-center justify-between gap-3 hover:border-light-primary transition-colors group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0">
                <CreditCard className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-title text-[16px] leading-[24px] font-semibold text-light-on-surface dark:text-[#D7E3FF] whitespace-nowrap">
                  Payment Management
                </h3>
                <p className="font-body text-[12px] leading-[16px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Record received payments
                </p>
              </div>
            </div>
            <span className="w-8 h-8 rounded-full bg-light-surface-container-lowest dark:bg-[#112038] border border-light-outline-variant/60 dark:border-[#3E4945] flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
              <ArrowRight className="w-4 h-4 text-light-on-surface dark:text-[#D7E3FF]" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('expenses')}
            className="text-left rounded-xl bg-light-secondary-container/45 dark:bg-[#2C4D43]/35 border border-light-outline-variant/40 dark:border-[#3E4945] p-4 flex items-center justify-between gap-3 hover:border-light-primary transition-colors group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-title text-[16px] leading-[24px] font-semibold text-light-on-surface dark:text-[#D7E3FF] whitespace-nowrap">
                  Expense Management
                </h3>
                <p className="font-body text-[12px] leading-[16px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                  Record daily expenses
                </p>
              </div>
            </div>
            <span className="w-8 h-8 rounded-full bg-light-surface-container-lowest dark:bg-[#112038] border border-light-outline-variant/60 dark:border-[#3E4945] flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
              <ArrowRight className="w-4 h-4 text-light-on-surface dark:text-[#D7E3FF]" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-left rounded-xl bg-warning-container/35 dark:bg-[#7A4200]/15 border border-light-outline-variant/40 dark:border-[#3E4945] p-4 flex items-center justify-between gap-3 hover:border-light-primary transition-colors group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-title text-[16px] leading-[24px] font-semibold text-light-on-surface dark:text-[#D7E3FF] whitespace-nowrap">
                  Business Reports
                </h3>
                <p className="font-body text-[12px] leading-[16px] text-light-on-surface-variant dark:text-[#BDC9C4]">
                  View sales &amp; business reports
                </p>
              </div>
            </div>
            <span className="w-8 h-8 rounded-full bg-light-surface-container-lowest dark:bg-[#112038] border border-light-outline-variant/60 dark:border-[#3E4945] flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
              <ArrowRight className="w-4 h-4 text-light-on-surface dark:text-[#D7E3FF]" />
            </span>
          </button>
        </div>
      </section>

      {/* Business Overview: Recent Transactions, Low Stock Alerts & Sales Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
              Recent Transactions
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="text-[12px] font-semibold text-light-primary dark:text-[#7BD7BD] hover:underline"
            >
              View All Bills
            </button>
          </div>
          {recentTransactions.length === 0 ? (
            <p className="text-[13px] text-light-on-surface-variant dark:text-[#BDC9C4] py-4">
              No recent transactions recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-light-outline-variant/30 dark:divide-[#3E4945]/60">
              {recentTransactions.slice(0, 5).map((tx) => (
                <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-light-on-surface dark:text-[#D7E3FF] truncate">
                      {tx.title}
                    </p>
                    <p className="text-[12px] text-light-on-surface-variant dark:text-[#BDC9C4] truncate">
                      {tx.subtitle}
                    </p>
                  </div>
                  <span
                    className={`font-mono text-[13px] font-bold tabular-nums shrink-0 ${tx.kind === 'expense'
                      ? 'text-on-warning-container dark:text-[#FCD34D]'
                      : 'text-success dark:text-[#7BD7BD]'
                      }`}
                  >
                    {tx.kind === 'expense' ? '-' : '+'}₹{tx.amount.toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 rounded-2xl bg-light-surface-container-lowest dark:bg-[#0C1B33] border border-light-outline-variant/50 dark:border-[#3E4945] p-6 shadow-sm flex flex-col gap-5">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-[#D7E3FF]">
                Low Stock Alerts ({lowStockItems.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('stock')}
                className="text-[12px] font-semibold text-light-primary dark:text-[#7BD7BD] hover:underline"
              >
                Restock
              </button>
            </div>
            {lowStockItems.length === 0 ? (
              <p className="text-[13px] text-success dark:text-[#7BD7BD]">
                All products are well stocked!
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {lowStockItems.slice(0, 6).map((item) => (
                  <span
                    key={item.id}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-warning-container/70 text-on-warning-container px-2.5 py-1 text-[12px] font-semibold"
                  >
                    <span>{item.name}</span>
                    <span className="font-mono tabular-nums">
                      ({item.stockQty} {item.unit})
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-light-outline-variant/40 dark:border-[#3E4945]">
            <h3 className="font-headline text-[14px] font-bold text-light-on-surface dark:text-[#D7E3FF] mb-2.5">
              Sales Summary &amp; Business Overview
            </h3>
            <div className="grid grid-cols-3 gap-2.5">
              {(['Cash', 'UPI', 'Udhar'] as PaymentMode[]).map((mode) => (
                <div
                  key={mode}
                  className="rounded-xl bg-light-surface dark:bg-[#112038] border border-light-outline-variant/40 dark:border-[#3E4945] p-2.5"
                >
                  <p className="text-[11px] font-semibold text-light-on-surface-variant dark:text-[#BDC9C4]">
                    {mode}
                  </p>
                  <p className="font-mono text-[14px] font-bold text-light-on-surface dark:text-[#D7E3FF] tabular-nums">
                    ₹{(salesByMode[mode] ?? 0).toLocaleString('en-IN')}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
