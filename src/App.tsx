import React, { useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { RetailProvider, useRetail } from './context/RetailContext';
import { AuthOnboardingGate } from './components/auth/AuthOnboardingGate';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { GeminiAssistant } from './components/modals/GeminiAssistant';
import { GlobalOverlays } from './components/modals/GlobalOverlays';
import { OverviewDashboard } from './components/screens/OverviewDashboard';
import { PosBillingScreen } from './components/screens/PosBillingScreen';
import {
  CustomersScreen,
  InventoryScreen,
  OrdersScreen,
  ProductsScreen,
} from './components/screens/StoreScreens';
import {
  AnalyticsScreen,
  LoyaltyReferralsScreen,
  MarketingScreen,
} from './components/screens/GrowthScreens';
import {
  AuditLogsScreen,
  DailyClosingScreen,
  SuppliersScreen,
} from './components/screens/OperationsScreens';
import {
  AccountScreen,
  BranchesScreen,
  HelpScreen,
  SettingsScreen,
  StaffScreen,
} from './components/screens/OrganizationScreens';

const WorkspaceContent: React.FC = () => {
  const { activeNav, setActiveNav, settings } = useRetail();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const screenRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!screenRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        screenRef.current,
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.34, ease: 'power3.out', clearProps: 'transform,opacity' }
      );
    }, screenRef);
    return () => ctx.revert();
  }, [activeNav]);

  const renderActiveScreen = () => {
    switch (activeNav) {
      case 'overview':
        return <OverviewDashboard />;
      case 'billing':
        return <PosBillingScreen />;
      case 'orders':
        return <OrdersScreen />;
      case 'closing':
        return <DailyClosingScreen />;
      case 'products':
        return <ProductsScreen />;
      case 'inventory':
        return <InventoryScreen />;
      case 'suppliers':
        return <SuppliersScreen />;
      case 'customers':
        return <CustomersScreen />;
      case 'analytics':
        return <AnalyticsScreen />;
      case 'marketing':
        return <MarketingScreen />;
      case 'loyalty':
        return <LoyaltyReferralsScreen />;
      case 'staff':
        return <StaffScreen />;
      case 'branches':
        return <BranchesScreen />;
      case 'audit':
        return <AuditLogsScreen />;
      case 'settings':
        return <SettingsScreen />;
      case 'help':
        return <HelpScreen />;
      case 'account':
        return <AccountScreen />;
      default:
        return <OverviewDashboard />;
    }
  };

  return (
    <div className="min-h-screen flex bg-light-background text-light-on-background">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <Header onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main className="flex-1 p-gutter-md lg:p-gutter-lg pb-12 max-w-[1440px] w-full mx-auto">
          <div ref={screenRef}>{renderActiveScreen()}</div>
        </main>

        <footer className="no-print mt-auto border-t border-light-outline-variant bg-light-surface/70 backdrop-blur-sm">
          <div className="max-w-[1440px] w-full mx-auto px-gutter-md lg:px-gutter-lg py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-body-sm text-light-on-surface-variant">
              <span className="font-label text-label-lg text-light-on-surface">
                {settings.storeName}
              </span>
              <span aria-hidden="true">·</span>
              <span>© 2026 RetailLoop POS</span>
            </div>

            <nav aria-label="Footer navigation" className="flex items-center gap-4 text-label-sm font-label text-light-on-surface-variant">
              <button
                type="button"
                onClick={() => setActiveNav('overview')}
                className="hover:text-light-on-surface transition-colors cursor-pointer"
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => setActiveNav('billing')}
                className="hover:text-light-on-surface transition-colors cursor-pointer"
              >
                POS Billing
              </button>
              <button
                type="button"
                onClick={() => setActiveNav('orders')}
                className="hover:text-light-on-surface transition-colors cursor-pointer"
              >
                Orders
              </button>
              <button
                type="button"
                onClick={() => setActiveNav('closing')}
                className="hover:text-light-on-surface transition-colors cursor-pointer"
              >
                Closing
              </button>
              <button
                type="button"
                onClick={() => setActiveNav('help')}
                className="hover:text-light-on-surface transition-colors cursor-pointer"
              >
                Support
              </button>
            </nav>

            <p className="font-body text-body-sm text-light-on-surface-variant">
              Developed by{' '}
              <span className="font-label text-label-lg text-light-on-surface">
                Atharva A. Deshmukh
              </span>
            </p>
          </div>
        </footer>
      </div>

      <GlobalOverlays />
      <GeminiAssistant />
    </div>
  );
};

const AppShell: React.FC = () => {
  const { authReady, firebaseUser, membership, showWorkspaceSwitcher } = useRetail();

  if (!authReady || !firebaseUser || !membership || showWorkspaceSwitcher) {
    return <AuthOnboardingGate />;
  }

  return <WorkspaceContent />;
};

export default function App() {
  return (
    <RetailProvider>
      <AppShell />
    </RetailProvider>
  );
}
