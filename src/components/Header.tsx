import React from 'react';
import { LogOut, Menu, Store } from 'lucide-react';
import { NavView } from '../types/shop';

interface HeaderProps {
  shopName: string;
  ownerInitials: string;
  isOnline: boolean;
  activeView: NavView;
  onNavigate: (view: NavView) => void;
  onOpenMobileMenu: () => void;
  onLogout?: () => void;
}

const VIEW_SUBTITLES: Record<NavView, string> = {
  home: 'Run your shop by just talking',
  stock: 'Manage products, prices & stock alerts',
  sales: 'Create quick bills & view daily sales',
  udhar: 'Track customer credit & pending dues',
  payments: 'Record Cash & UPI repayments',
  expenses: 'Log daily shop & wholesale expenses',
  reports: 'Sales summaries, profit & CSV export',
  settings: 'Shop profile, voice language & preferences',
  help: 'Telugu & English voice command guide',
};

export const Header: React.FC<HeaderProps> = ({
  shopName,
  ownerInitials,
  isOnline,
  activeView,
  onNavigate,
  onOpenMobileMenu,
  onLogout,
}) => {
  return (
    <header className="h-16 px-2 sm:px-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden w-10 h-10 rounded-lg bg-light-surface-container-lowest dark:bg-[#112038] border border-light-outline-variant/60 dark:border-[#3E4945] text-light-on-surface dark:text-[#D7E3FF] flex items-center justify-center shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="w-10 h-10 rounded-lg bg-light-secondary-container text-light-primary flex items-center justify-center shrink-0 hover:opacity-90 transition-opacity"
          aria-label="Go to Home Dashboard"
        >
          <Store className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h1 className="font-headline text-[20px] sm:text-[22px] leading-[28px] font-bold text-light-on-surface dark:text-[#D7E3FF] truncate">
            {shopName}
          </h1>
          <p className="font-body text-[12px] leading-[16px] text-light-on-surface-variant dark:text-[#BDC9C4] truncate">
            {VIEW_SUBTITLES[activeView]}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 sm:gap-4 shrink-0">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 font-label text-[12px] leading-[16px] font-semibold whitespace-nowrap shrink-0 ${
            isOnline
              ? 'bg-success-container text-on-success-container'
              : 'bg-warning-container text-on-warning-container'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${isOnline ? 'bg-success' : 'bg-warning'}`}
            aria-hidden="true"
          />
          <span>{isOnline ? 'Online' : 'Offline'}</span>
        </span>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          title="Shop Settings & Profile"
          aria-label="Open Shop Settings"
          className="w-10 h-10 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-headline text-[14px] font-bold hover:bg-light-primary-container transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary"
        >
          {ownerInitials}
        </button>

        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            title="Sign Out"
            aria-label="Sign Out"
            className="w-10 h-10 rounded-lg border border-light-outline-variant/60 dark:border-[#3E4945] bg-light-surface-container-lowest dark:bg-[#112038] text-light-on-surface-variant dark:text-[#BDC9C4] hover:text-red-600 hover:border-red-300 flex items-center justify-center transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </header>
  );
};
