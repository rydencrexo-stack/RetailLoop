import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useRetail } from '../../context/RetailContext';
import { BRAND_IMAGES } from '../../data/seedData';
import { NavSectionId } from '../../types/retail';
import { MaterialIcon } from '../ui/MaterialIcon';
import { SmartImage } from '../ui/SmartImage';

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

const NAV_TITLES: Record<NavSectionId, string> = {
  overview: 'Overview',
  billing: 'POS Billing',
  orders: 'Orders',
  closing: 'Daily Closing',
  products: 'Products',
  inventory: 'Inventory',
  suppliers: 'Suppliers & Stock',
  customers: 'Customers',
  analytics: 'Analytics',
  marketing: 'Campaigns & Coupons',
  loyalty: 'Loyalty & Referrals',
  staff: 'Staff & Attendance',
  branches: 'Branches',
  audit: 'Audit Logs',
  settings: 'Settings',
  help: 'Help & Support',
  account: 'Account Settings',
};

export const Header: React.FC<HeaderProps> = ({ onOpenMobileMenu }) => {
  const {
    theme,
    toggleTheme,
    activeNav,
    setActiveNav,
    lowStockItems,
    isSearchOpen,
    setIsSearchOpen,
    restockInventoryItem,
    settings,
    userProfile,
    firebaseUser,
    membership,
    signOutUser,
    setShowWorkspaceSwitcher,
  } = useRetail();

  const userName = userProfile?.displayName || firebaseUser?.displayName || 'Store User';
  const userInitials = userName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'RL';
  const userAvatar = userProfile?.photoUrl || firebaseUser?.photoURL || BRAND_IMAGES.ownerAvatar;
  const userRole = membership?.role || 'Member';

  const [profileOpen, setProfileOpen] = useState(false);
  const [showAlertsInProfile, setShowAlertsInProfile] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!profileOpen || !profileMenuRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        profileMenuRef.current,
        { opacity: 0, y: -8, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: 'power3.out', clearProps: 'transform,opacity' }
      );
    }, profileMenuRef);
    return () => ctx.revert();
  }, [profileOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTypingField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setProfileOpen(false);
        setIsSearchOpen(!isSearchOpen);
        return;
      }

      if (e.key === '/' && !isTypingField) {
        e.preventDefault();
        setProfileOpen(false);
        setIsSearchOpen(true);
        return;
      }

      if (e.key === 'Escape') {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSearchOpen, setIsSearchOpen]);

  const pageTitle = NAV_TITLES[activeNav];

  return (
    <header className="sticky top-0 z-30 h-16 bg-light-surface/90 backdrop-blur-md border-b border-light-outline-variant px-gutter-md lg:px-gutter-lg flex items-center justify-between gap-gutter-md transition-colors duration-200">
      {/* Left: Mobile trigger & Section Name Only */}
      <div className="flex items-center gap-gutter-md min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation"
          className="lg:hidden inline-flex items-center justify-center w-9 h-9 glass-btn text-light-on-surface cursor-pointer shrink-0"
        >
          <MaterialIcon name="menu" className="text-[20px]" />
        </button>

        <h1 className="font-headline text-headline-lg text-light-on-surface truncate">
          {pageTitle}
        </h1>
      </div>

      {/* Right: Compact Search Bar Trigger (opens Spotlight), Theme Toggle, Profile Dropdown */}
      <div className="flex items-center gap-gutter-sm shrink-0">
        <button
          type="button"
          onClick={() => {
            setProfileOpen(false);
            setIsSearchOpen(true);
          }}
          aria-label="Open quick search (⌘K or /)"
          className="w-36 sm:w-48 md:w-56 px-3 py-1.5 rounded-full bg-light-surface-container-low hover:bg-light-surface border border-light-outline-variant hover:border-accent/60 flex items-center justify-between gap-2 text-body-sm text-light-on-surface-variant hover:text-light-on-surface transition-all duration-200 cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            <MaterialIcon name="search" className="text-[17px] shrink-0" />
            <span className="truncate">Search...</span>
          </span>
          <kbd className="px-1.5 py-0.5 rounded-md bg-light-surface-container border border-light-outline-variant font-mono text-[10px] font-medium text-light-on-surface-variant shrink-0">
            {isSearchOpen ? 'ESC' : '⌘K'}
          </kbd>
        </button>

        {/* Dark / Light Theme Glass Toggle Button */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 glass-btn text-light-on-surface text-label-sm font-label cursor-pointer whitespace-nowrap shrink-0"
        >
          <MaterialIcon
            name={theme === 'dark' ? 'light_mode' : 'dark_mode'}
            className="text-[18px] text-accent"
          />
          <span className="hidden sm:inline">
            {theme === 'dark' ? 'Light' : 'Dark'}
          </span>
        </button>

        {/* Profile Menu Trigger (includes Notifications inside dropdown) */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((prev) => !prev)}
            aria-label="Open profile menu"
            aria-expanded={profileOpen}
            className="relative inline-flex items-center gap-gutter-xs p-1 pr-2 glass-btn cursor-pointer"
          >
            <SmartImage
              src={userAvatar}
              alt={userName}
              fallbackText={userInitials}
              className="w-7 h-7 rounded-full object-cover border border-light-outline-variant"
            />
            <MaterialIcon
              name="expand_more"
              className={`text-[16px] text-light-on-surface-variant hidden sm:inline-block transition-transform duration-200 ${
                profileOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {profileOpen && (
            <div
              ref={profileMenuRef}
              className="absolute right-0 mt-2 w-72 bg-light-surface border border-light-outline-variant rounded-2xl shadow-[0_14px_36px_rgba(15,23,42,0.18)] z-50 overflow-hidden"
            >
              <div className="px-gutter-md py-gutter-sm border-b border-light-outline-variant">
                <p className="font-label text-label-lg text-light-on-surface truncate">{userName}</p>
                <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                  {userRole} · {settings.storeName}
                </p>
              </div>

              <div className="p-2 flex flex-col gap-1">
                {/* Notifications Item inside Profile Dropdown */}
                <button
                  type="button"
                  onClick={() => setShowAlertsInProfile((v) => !v)}
                  className="w-full px-3 py-2 rounded-full text-left font-body text-body-sm text-light-on-surface hover:bg-light-surface-container flex items-center justify-between gap-gutter-sm cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-gutter-sm">
                    <MaterialIcon
                      name="notifications"
                      className="text-[18px] text-accent"
                    />
                    <span>Notifications</span>
                  </span>
                  <span className="font-mono text-mono-sm font-semibold text-on-warning-container tabular-nums">
                    {lowStockItems.length}
                  </span>
                </button>

                {showAlertsInProfile && (
                  <div className="mx-1 mb-1 rounded-xl bg-light-surface-container-low border border-light-outline-variant overflow-hidden">
                    {lowStockItems.length === 0 ? (
                      <p className="p-3 text-center font-body text-body-sm text-light-on-surface-variant">
                        All SKUs healthy.
                      </p>
                    ) : (
                      <ul className="divide-y divide-light-outline-variant max-h-44 overflow-y-auto">
                        {lowStockItems.slice(0, 4).map((item) => (
                          <li
                            key={item.id}
                            className="px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="font-label text-label-sm text-light-on-surface truncate">
                                {item.productName}
                              </p>
                              <p className="font-mono text-mono-sm text-light-on-surface-variant">
                                {item.stock} left
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => restockInventoryItem(item.id, 15)}
                              className="px-2.5 py-0.5 glass-btn text-label-sm font-label text-light-on-surface cursor-pointer shrink-0"
                            >
                              +15
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveNav('inventory');
                        setProfileOpen(false);
                      }}
                      className="w-full py-1.5 text-center border-t border-light-outline-variant font-label text-label-sm text-on-accent-container hover:bg-light-surface-container cursor-pointer"
                    >
                      View inventory
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setActiveNav('account');
                    setProfileOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-full text-left font-body text-body-sm text-light-on-surface hover:bg-light-surface-container flex items-center gap-gutter-sm cursor-pointer transition-colors"
                >
                  <MaterialIcon
                    name="manage_accounts"
                    className="text-[18px] text-light-on-surface-variant"
                  />
                  Account settings
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveNav('settings');
                    setProfileOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-full text-left font-body text-body-sm text-light-on-surface hover:bg-light-surface-container flex items-center gap-gutter-sm cursor-pointer transition-colors"
                >
                  <MaterialIcon
                    name="settings"
                    className="text-[18px] text-light-on-surface-variant"
                  />
                  Store preferences
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveNav('help');
                    setProfileOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-full text-left font-body text-body-sm text-light-on-surface hover:bg-light-surface-container flex items-center gap-gutter-sm cursor-pointer transition-colors"
                >
                  <MaterialIcon
                    name="help"
                    className="text-[18px] text-light-on-surface-variant"
                  />
                  Help & support
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowWorkspaceSwitcher(true);
                    setProfileOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-full text-left font-body text-body-sm text-light-on-surface hover:bg-light-surface-container flex items-center gap-gutter-sm cursor-pointer transition-colors"
                >
                  <MaterialIcon
                    name="swap_horiz"
                    className="text-[18px] text-light-on-surface-variant"
                  />
                  Switch / Register business
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    signOutUser();
                  }}
                  className="w-full px-3 py-2 rounded-full text-left font-body text-body-sm text-on-danger-container hover:bg-danger-container/40 flex items-center gap-gutter-sm cursor-pointer transition-colors"
                >
                  <MaterialIcon
                    name="logout"
                    className="text-[18px]"
                  />
                  Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
