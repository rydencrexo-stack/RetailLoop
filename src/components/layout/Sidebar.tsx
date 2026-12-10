import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { useRetail } from '../../context/RetailContext';
import { BRAND_IMAGES } from '../../data/seedData';
import { NavSectionId } from '../../types/retail';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { MaterialIcon } from '../ui/MaterialIcon';
import { SmartImage } from '../ui/SmartImage';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItemConfig {
  id: NavSectionId;
  label: string;
  icon: string;
  badgeText?: string;
  badgeNumber?: number;
  badgeVariant?: 'pos' | 'count' | 'dot';
}

type ParentGroupId = 'storefront' | 'catalog' | 'management';

interface ParentDropdownGroup {
  id: ParentGroupId;
  label: string;
  icon: string;
  items: NavItemConfig[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const {
    activeNav,
    setActiveNav,
    orders,
    lowStockItems,
    settings,
    userProfile,
    firebaseUser,
    membership,
    isManagerOrOwner,
    signOutUser,
    setShowWorkspaceSwitcher,
  } = useRetail();

  const brandName = settings.storeName || 'RetailLoop Store';
  const brandInitials = brandName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'RL';
  const userName = userProfile?.displayName || firebaseUser?.displayName || 'Store User';
  const userEmail = userProfile?.email || firebaseUser?.email || '';
  const userInitials = userName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'RL';
  const userRole = membership?.role || 'Member';
  const userAvatar = userProfile?.photoUrl || firebaseUser?.photoURL || BRAND_IMAGES.ownerAvatar;

  const asideRef = useRef<HTMLElement>(null);
  const profileAreaRef = useRef<HTMLDivElement>(null);
  const upwardMenuRef = useRef<HTMLDivElement>(null);
  const groupRefs = useRef<Record<ParentGroupId, HTMLDivElement | null>>({
    storefront: null,
    catalog: null,
    management: null,
  });
  const firstAccordionPaint = useRef(true);
  const prevNavRef = useRef<NavSectionId>(activeNav);

  // All parent dropdown sections start closed by default and toggle cleanly open/closed
  const [openGroups, setOpenGroups] = useState<Record<ParentGroupId, boolean>>({
    storefront: false,
    catalog: false,
    management: false,
  });
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const effectiveCollapsed = collapsed && !mobileOpen;
  const openOrdersCount = orders.filter(
    (o) => o.status !== 'Refunded' && o.status !== 'Cancelled'
  ).length;

  const groups: ParentDropdownGroup[] = useMemo(
    () => [
      {
        id: 'storefront',
        label: 'Storefront',
        icon: 'storefront',
        items: [
          { id: 'overview', label: 'Overview', icon: 'dashboard' },
          {
            id: 'billing',
            label: 'Billing',
            icon: 'point_of_sale',
            badgeText: 'POS',
            badgeVariant: 'pos',
          },
          {
            id: 'orders',
            label: 'Orders',
            icon: 'receipt_long',
            badgeNumber: openOrdersCount,
            badgeVariant: 'count',
          },
          { id: 'closing', label: 'Daily Closing', icon: 'summarize' },
        ],
      },
      {
        id: 'catalog',
        label: 'Catalog & Clients',
        icon: 'inventory_2',
        items: [
          { id: 'products', label: 'Products', icon: 'apparel' },
          {
            id: 'inventory',
            label: 'Inventory',
            icon: 'warehouse',
            badgeVariant: lowStockItems.length > 0 ? 'dot' : undefined,
          },
          { id: 'suppliers', label: 'Suppliers & Stock', icon: 'local_shipping' },
          { id: 'customers', label: 'Customers', icon: 'group' },
        ],
      },
      {
        id: 'management',
        label: 'Studio & Insights',
        icon: 'tune',
        items: [
          { id: 'analytics', label: 'Analytics', icon: 'bar_chart' },
          { id: 'marketing', label: 'Campaigns & Coupons', icon: 'campaign' },
          { id: 'loyalty', label: 'Loyalty & Referrals', icon: 'loyalty' },
          { id: 'staff', label: 'Staff & Attendance', icon: 'badge' },
          { id: 'branches', label: 'Branches', icon: 'location_on' },
          ...(isManagerOrOwner
            ? [{ id: 'audit' as NavSectionId, label: 'Audit Logs', icon: 'policy' }]
            : []),
          { id: 'settings', label: 'Settings', icon: 'settings' },
        ],
      },
    ],
    [openOrdersCount, lowStockItems.length, isManagerOrOwner]
  );

  // Only open a group if activeNav actually changed externally (never prevent closing!)
  useEffect(() => {
    if (prevNavRef.current === activeNav) return;
    prevNavRef.current = activeNav;
    const ownerGroup = groups.find((g) => g.items.some((item) => item.id === activeNav));
    if (ownerGroup) {
      setOpenGroups((prev) => (prev[ownerGroup.id] ? prev : { ...prev, [ownerGroup.id]: true }));
    }
  }, [activeNav, groups]);

  // Initial GSAP slide-in entrance for sidebar & parent sections
  useLayoutEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.from(asideRef.current, {
        x: -24,
        opacity: 0,
        duration: 0.45,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
      gsap.from('.gsap-sidebar-group', {
        x: -14,
        opacity: 0,
        duration: 0.38,
        stagger: 0.07,
        delay: 0.06,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, asideRef);
    return () => ctx.revert();
  }, []);

  // Deterministic GSAP accordion open/close animation for parent dropdowns
  useLayoutEffect(() => {
    if (effectiveCollapsed) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    (Object.keys(groupRefs.current) as ParentGroupId[]).forEach((groupId) => {
      const container = groupRefs.current[groupId];
      if (!container) return;
      const isOpen = openGroups[groupId];

      if (firstAccordionPaint.current || reduced) {
        gsap.set(container, {
          height: isOpen ? 'auto' : 0,
          opacity: isOpen ? 1 : 0,
          display: isOpen ? 'block' : 'none',
        });
        return;
      }

      gsap.killTweensOf(container);
      if (isOpen) {
        gsap.set(container, { display: 'block', overflow: 'hidden' });
        const targetHeight = container.scrollHeight;
        gsap.fromTo(
          container,
          { height: 0, opacity: 0 },
          {
            height: targetHeight,
            opacity: 1,
            duration: 0.28,
            ease: 'power3.out',
            onComplete: () => {
              gsap.set(container, { height: 'auto', overflow: 'visible' });
            },
          }
        );
        const children = container.querySelectorAll('.gsap-dropdown-child');
        gsap.fromTo(
          children,
          { x: -8, opacity: 0 },
          {
            x: 0,
            opacity: 1,
            duration: 0.22,
            stagger: 0.03,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
          }
        );
      } else {
        const currentHeight = container.scrollHeight || container.offsetHeight;
        gsap.set(container, { overflow: 'hidden', height: currentHeight });
        gsap.to(container, {
          height: 0,
          opacity: 0,
          duration: 0.24,
          ease: 'power2.inOut',
          onComplete: () => {
            gsap.set(container, { display: 'none' });
          },
        });
      }
    });

    firstAccordionPaint.current = false;
  }, [openGroups, effectiveCollapsed]);

  // Close mobile sidebar on Escape key
  useEffect(() => {
    if (!mobileOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [mobileOpen, onCloseMobile]);

  // GSAP upward profile popover entrance
  useLayoutEffect(() => {
    if (!profileMenuOpen || !upwardMenuRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        upwardMenuRef.current,
        { y: 12, opacity: 0, scale: 0.96 },
        { y: 0, opacity: 1, scale: 1, duration: 0.24, ease: 'back.out(1.6)', clearProps: 'transform' }
      );
      gsap.from('.gsap-upward-item', {
        y: 6,
        opacity: 0,
        duration: 0.2,
        stagger: 0.05,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    }, upwardMenuRef);
    return () => ctx.revert();
  }, [profileMenuOpen]);

  // Close upward profile card menu on outside click or Escape
  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (profileAreaRef.current && !profileAreaRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [profileMenuOpen]);

  const toggleGroup = (groupId: ParentGroupId) => {
    setOpenGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleNavClick = (id: NavSectionId) => {
    setActiveNav(id);
    setProfileMenuOpen(false);
    onCloseMobile();
  };

  const renderNavItem = (item: NavItemConfig) => {
    const isActive = activeNav === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleNavClick(item.id)}
        aria-current={isActive ? 'page' : undefined}
        title={effectiveCollapsed ? item.label : undefined}
        className={`gsap-dropdown-child w-full flex items-center justify-between gap-gutter-sm px-3 py-2 rounded-full transition-all duration-200 cursor-pointer text-left ${
          isActive
            ? 'glass-btn-primary'
            : 'text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface hover:translate-x-0.5'
        }`}
      >
        <span className="flex items-center gap-gutter-sm min-w-0">
          <MaterialIcon name={item.icon} className="text-[18px] shrink-0" />
          {!effectiveCollapsed && (
            <span
              className={`truncate whitespace-nowrap ${
                isActive ? 'font-label text-label-lg' : 'font-body text-body-md'
              }`}
            >
              {item.label}
            </span>
          )}
        </span>

        {!effectiveCollapsed && item.badgeVariant === 'pos' && (
          <span
            className={`font-mono text-[11px] font-semibold shrink-0 ${
              isActive ? 'text-white/90' : 'text-accent'
            }`}
          >
            {item.badgeText}
          </span>
        )}

        {!effectiveCollapsed && item.badgeVariant === 'count' && item.badgeNumber !== undefined && (
          <span
            className={`font-label text-label-sm tabular-nums shrink-0 ${
              isActive ? 'text-white/90' : 'text-light-on-surface-variant'
            }`}
          >
            <AnimatedNumber value={item.badgeNumber} />
          </span>
        )}

        {!effectiveCollapsed && item.badgeVariant === 'dot' && (
          <span
            className="font-mono text-[11px] font-semibold text-on-warning-container shrink-0"
            title={`${lowStockItems.length} low stock alerts`}
          >
            {lowStockItems.length} low
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      {mobileOpen && (
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs lg:hidden"
        />
      )}

      <aside
        ref={asideRef}
        className={`fixed top-0 left-0 lg:sticky z-50 h-screen bg-light-surface border-r border-light-outline-variant flex flex-col justify-between transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] shrink-0 shadow-xl lg:shadow-none ${
          effectiveCollapsed ? 'w-64 lg:w-[76px]' : 'w-64'
        } ${
          mobileOpen
            ? 'translate-x-0 pointer-events-auto'
            : '-translate-x-full pointer-events-none lg:pointer-events-auto lg:translate-x-0'
        }`}
      >
      <div className="flex flex-col min-h-0 overflow-y-auto">
        {/* Tenant Brand Header */}
        <div className="h-16 px-gutter-md border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={() => handleNavClick('overview')}
            className="flex items-center gap-gutter-sm min-w-0 text-left cursor-pointer hover:opacity-90 transition-opacity"
          >
            <SmartImage
              src={settings.logoDataUrl || BRAND_IMAGES.logo}
              alt={`${brandName} logo`}
              fallbackText={brandInitials}
              className="w-8 h-8 rounded-full object-cover border border-light-outline-variant shrink-0"
            />
            {!effectiveCollapsed && (
              <div className="flex flex-col min-w-0">
                <span className="font-title text-title-md text-light-on-surface truncate">
                  {brandName}
                </span>
                <span className="font-label text-label-sm text-light-on-surface-variant truncate">
                  {settings.city ? `RetailLoop · ${settings.city}` : 'RetailLoop Cloud'}
                </span>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={effectiveCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex items-center justify-center w-8 h-8 glass-btn text-light-on-surface-variant hover:text-light-on-surface cursor-pointer shrink-0"
          >
            <MaterialIcon
              name="dock_to_right"
              className={`text-[18px] transition-transform duration-300 ${
                effectiveCollapsed ? 'rotate-180' : ''
              }`}
            />
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 glass-btn text-light-on-surface cursor-pointer shrink-0"
          >
            <MaterialIcon name="close" className="text-[20px]" />
          </button>
        </div>

        {/* Parent Dropdown Navigation */}
        <nav aria-label="Main navigation" className="p-gutter-sm flex flex-col gap-2.5">
          {groups.map((group) => {
            const isOpen = openGroups[group.id];
            const hasActiveChild = group.items.some((i) => i.id === activeNav);

            if (effectiveCollapsed) {
              return (
                <div
                  key={group.id}
                  className="flex flex-col gap-1 pb-2 mb-1 border-b border-light-outline-variant last:border-b-0"
                >
                  {group.items.map((item) => renderNavItem(item))}
                </div>
              );
            }

            return (
              <div
                key={group.id}
                className="gsap-sidebar-group flex flex-col rounded-2xl bg-light-surface-container-low/60 border border-light-outline-variant/70 p-1.5"
              >
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={isOpen}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-full transition-colors cursor-pointer ${
                    hasActiveChild
                      ? 'text-light-on-surface font-semibold'
                      : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container/70'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <MaterialIcon
                      name={group.icon}
                      className={`text-[18px] shrink-0 ${
                        hasActiveChild ? 'text-accent' : 'text-light-on-surface-variant'
                      }`}
                    />
                    <span className="font-label text-label-lg truncate whitespace-nowrap">
                      {group.label}
                    </span>
                  </span>
                  <MaterialIcon
                    name="expand_more"
                    className={`text-[18px] shrink-0 transition-transform duration-300 ${
                      isOpen ? 'rotate-180' : 'rotate-0'
                    }`}
                  />
                </button>

                <div
                  ref={(el) => {
                    groupRefs.current[group.id] = el;
                  }}
                  style={{ display: 'none', height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="pt-1.5 pl-2 flex flex-col gap-1">
                    {group.items.map((item) => renderNavItem(item))}
                  </div>
                </div>
              </div>
            );
          })}
        </nav>
      </div>

      {/* Bottom Sidebar: Profile Card with Upward Help & Account Settings Menu */}
      <div
        ref={profileAreaRef}
        className="relative p-gutter-sm border-t border-light-outline-variant shrink-0 bg-light-surface"
      >
        {/* Upward Popover Menu */}
        {profileMenuOpen && (
          <div
            ref={upwardMenuRef}
            role="menu"
            aria-label="Profile options"
            className={`absolute bottom-full mb-2 bg-light-surface border border-light-outline-variant rounded-2xl shadow-[0_14px_36px_rgba(15,23,42,0.2)] backdrop-blur-md z-50 overflow-hidden ${
              effectiveCollapsed ? 'left-2 w-56' : 'left-2 right-2'
            }`}
          >
            <div className="px-3.5 py-2.5 border-b border-light-outline-variant bg-light-surface-container-low">
              <p className="font-label text-label-lg text-light-on-surface truncate">
                {userName}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                {userEmail}
              </p>
            </div>
            <div className="p-1.5 flex flex-col gap-1">
              <button
                type="button"
                role="menuitem"
                onClick={() => handleNavClick('account')}
                className={`gsap-upward-item w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-left cursor-pointer transition-all duration-200 ${
                  activeNav === 'account'
                    ? 'glass-btn-primary'
                    : 'text-light-on-surface hover:bg-light-surface-container'
                }`}
              >
                <MaterialIcon name="manage_accounts" className="text-[18px] shrink-0" />
                <span className="font-label text-label-sm whitespace-nowrap">
                  Account settings
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => handleNavClick('help')}
                className={`gsap-upward-item w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-left cursor-pointer transition-all duration-200 ${
                  activeNav === 'help'
                    ? 'glass-btn-primary'
                    : 'text-light-on-surface hover:bg-light-surface-container'
                }`}
              >
                <MaterialIcon name="help" className="text-[18px] shrink-0" />
                <span className="font-label text-label-sm whitespace-nowrap">
                  Help & support
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setShowWorkspaceSwitcher(true);
                  onCloseMobile();
                }}
                className="gsap-upward-item w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-left cursor-pointer transition-all duration-200 text-light-on-surface hover:bg-light-surface-container"
              >
                <MaterialIcon name="swap_horiz" className="text-[18px] shrink-0" />
                <span className="font-label text-label-sm whitespace-nowrap">
                  Switch / Register business
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false);
                  signOutUser();
                }}
                className="gsap-upward-item w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-left cursor-pointer transition-all duration-200 text-on-danger-container hover:bg-danger-container/40"
              >
                <MaterialIcon name="logout" className="text-[18px] shrink-0" />
                <span className="font-label text-label-sm whitespace-nowrap">
                  Sign out
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Profile Card Trigger */}
        <button
          type="button"
          onClick={() => setProfileMenuOpen((prev) => !prev)}
          aria-expanded={profileMenuOpen}
          aria-haspopup="menu"
          title={effectiveCollapsed ? `${userName} — Account & Help` : undefined}
          className={`w-full flex items-center justify-between gap-gutter-sm p-2 rounded-full glass-btn cursor-pointer text-left ${
            profileMenuOpen ? 'ring-1 ring-accent' : ''
          }`}
        >
          <span className="flex items-center gap-gutter-sm min-w-0">
            <SmartImage
              src={userAvatar}
              alt={userName}
              fallbackText={userInitials}
              className="w-8 h-8 rounded-full object-cover border border-light-outline-variant shrink-0"
            />
            {!effectiveCollapsed && (
              <span className="flex flex-col min-w-0">
                <span className="font-label text-label-lg text-light-on-surface truncate">
                  {userName}
                </span>
                <span className="font-label text-label-sm text-light-on-surface-variant truncate">
                  {userRole} · {brandName}
                </span>
              </span>
            )}
          </span>

          {!effectiveCollapsed && (
            <MaterialIcon
              name="keyboard_arrow_up"
              className={`text-[18px] text-light-on-surface-variant shrink-0 transition-transform duration-200 ${
                profileMenuOpen ? 'rotate-180 text-accent' : ''
              }`}
            />
          )}
        </button>
      </div>
    </aside>
    </>
  );
};
