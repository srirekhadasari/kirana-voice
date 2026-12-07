import React from 'react';
import {
  AudioLines,
  BarChart3,
  HelpCircle,
  Home,
  Mic,
  Settings,
  Store,
  X,
} from 'lucide-react';
import { NavView } from '../types/shop';

interface SidebarProps {
  activeView: NavView;
  onNavigate: (view: NavView) => void;
  shopName: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: NavView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'help', label: 'Help', icon: HelpCircle },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onNavigate,
  shopName,
  mobileOpen,
  onCloseMobile,
}) => {
  const isHomeFamily =
    activeView === 'home' ||
    activeView === 'stock' ||
    activeView === 'sales' ||
    activeView === 'udhar' ||
    activeView === 'payments' ||
    activeView === 'expenses';

  const handleSelect = (view: NavView) => {
    onNavigate(view);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between">
      <div className="flex flex-col gap-6">
        {/* Brand Mark */}
        <div className="flex flex-col items-center text-center gap-1.5 pt-2 pb-4 border-b border-light-on-primary/15 relative">
          {mobileOpen && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="lg:hidden absolute right-0 top-0 p-1.5 rounded-lg text-light-on-primary/80 hover:bg-light-primary-container hover:text-light-on-primary transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => handleSelect('home')}
            className="w-12 h-12 rounded-xl bg-light-on-primary text-light-primary flex items-center justify-center shadow-sm hover:scale-105 transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Store className="w-6 h-6" />
          </button>
          <span className="font-headline text-[18px] leading-[24px] font-bold text-light-on-primary mt-1">
            {shopName}
          </span>
        </div>

        {/* Navigation Links */}
        <nav className="flex flex-col gap-1.5" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.id === 'home' ? isHomeFamily : activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg font-label text-[14px] leading-[20px] font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  active
                    ? 'bg-light-primary-container text-light-on-primary shadow-sm'
                    : 'text-light-on-primary-container hover:bg-light-primary-container/60 hover:text-light-on-primary'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Tagline */}
      <div className="flex flex-col items-center text-center gap-1.5 pb-2 pt-4 border-t border-light-on-primary/15">
        <div className="flex items-center gap-1.5 text-light-on-primary-container" aria-hidden="true">
          <AudioLines className="w-4 h-4" />
          <Mic className="w-4 h-4" />
          <AudioLines className="w-4 h-4" />
        </div>
        <p className="font-body text-[12px] leading-[16px] text-light-on-primary-container">
          Smart Shop.
          <br />
          Smart Business.
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-56 shrink-0 min-h-[calc(100vh-1rem)] rounded-2xl bg-light-primary text-light-on-primary p-4 shadow-sm">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full bg-light-primary text-light-on-primary p-4 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};
