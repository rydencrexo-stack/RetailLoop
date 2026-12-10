import React, { useState } from 'react';
import { useRetail } from '../../context/RetailContext';
import { BRAND_IMAGES } from '../../data/seedData';
import { processAndValidateLogo } from '../../utils/imageUpload';
import { MaterialIcon } from '../ui/MaterialIcon';
import { SmartImage } from '../ui/SmartImage';

export const AuthOnboardingGate: React.FC = () => {
  const {
    authReady,
    firebaseUser,
    activeBusinessId,
    membership,
    tenantLoading,
    showWorkspaceSwitcher,
    setShowWorkspaceSwitcher,
    signInWithGoogle,
    signOutUser,
    registerBusiness,
    joinBusinessByInviteCode,
    theme,
    toggleTheme,
    showToast,
  } = useRetail();

  const [mode, setMode] = useState<'register' | 'join'>('register');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Business registration form
  const [storeName, setStoreName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [gstin, setGstin] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [branchName, setBranchName] = useState('Flagship Store');
  const [branchShortName, setBranchShortName] = useState('Main');
  const [branchAddress, setBranchAddress] = useState('');
  const [dailyTarget, setDailyTarget] = useState('100000');
  const [logoDataUrl, setLogoDataUrl] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Join team invite form
  const [inviteCode, setInviteCode] = useState('');

  const handleLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setErrorMsg('');
    try {
      const validated = await processAndValidateLogo(file);
      setLogoDataUrl(validated);
      showToast('Business logo validated and ready.', 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Logo upload failed.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeName.trim() || !branchName.trim() || !city.trim()) {
      setErrorMsg('Please enter your business name, city, and first branch name.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      await registerBusiness({
        storeName,
        legalName,
        gstin,
        phone,
        city,
        logoDataUrl: logoDataUrl || undefined,
        branchName,
        branchShortName,
        branchCity: city,
        branchAddress: branchAddress.trim() || `${city} Main Street`,
        branchPhone: phone,
        dailyTarget: Number(dailyTarget) || 100000,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not register business.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) {
      setErrorMsg('Enter the team invite code provided by your store owner.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      await joinBusinessByInviteCode(inviteCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not join workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!authReady || (firebaseUser && activeBusinessId && tenantLoading)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-light-background text-light-on-background gap-3 p-6">
        <MaterialIcon name="progress_activity" className="text-[32px] animate-spin text-accent" />
        <p className="font-body text-body-md text-light-on-surface-variant">
          Loading RetailLoop workspace...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-light-background text-light-on-background flex flex-col justify-between p-gutter-md lg:p-gutter-lg">
      {/* Top Bar */}
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <SmartImage
            src={logoDataUrl || BRAND_IMAGES.logo}
            alt="RetailLoop"
            fallbackText="RL"
            className="w-10 h-10 rounded-full object-cover border border-light-outline-variant"
          />
          <div>
            <p className="font-headline text-headline-sm text-light-on-surface leading-tight">
              RetailLoop POS
            </p>
            <p className="font-label text-label-sm text-light-on-surface-variant">
              Multi-Branch Cloud Retail Platform
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {showWorkspaceSwitcher && membership && (
            <button
              type="button"
              onClick={() => setShowWorkspaceSwitcher(false)}
              className="px-3.5 py-1.5 glass-btn text-label-sm font-label text-light-on-surface cursor-pointer"
            >
              Back to store
            </button>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 glass-btn text-label-sm font-label text-light-on-surface cursor-pointer"
          >
            <MaterialIcon
              name={theme === 'dark' ? 'light_mode' : 'dark_mode'}
              className="text-[17px] text-accent"
            />
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
          {firebaseUser && (
            <button
              type="button"
              onClick={signOutUser}
              className="px-3 py-1.5 glass-btn text-label-sm font-label text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
            >
              Sign out
            </button>
          )}
        </div>
      </header>

      {/* Center Content */}
      <main className="max-w-3xl w-full mx-auto my-auto py-8">
        {!firebaseUser ? (
          <section className="curved-card p-6 sm:p-10 flex flex-col items-center text-center gap-5">
            <div className="w-14 h-14 rounded-2xl bg-accent-container text-on-accent-container flex items-center justify-center">
              <MaterialIcon name="storefront" className="text-[30px]" />
            </div>
            <div className="max-w-lg">
              <h1 className="font-headline text-display-sm text-light-on-surface">
                Run every store branch from one workspace
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant mt-2 leading-relaxed">
                Sign in with your verified Google account to register a business, invite store staff, manage GST invoices, track loyalty and referrals, and export daily closing PDF reports.
              </p>
            </div>

            <button
              type="button"
              onClick={signInWithGoogle}
              className="px-6 py-3 glass-btn-primary inline-flex items-center gap-3 text-label-lg font-label cursor-pointer"
            >
              <MaterialIcon name="login" className="text-[20px]" />
              Continue with Google
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full pt-4 border-t border-light-outline-variant text-left">
              <div className="p-3.5 rounded-2xl bg-light-surface-container-low border border-light-outline-variant">
                <p className="font-label text-label-lg text-light-on-surface">Isolated Tenant Data</p>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                  Business-scoped records, role-based access, and audit logs.
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-light-surface-container-low border border-light-outline-variant">
                <p className="font-label text-label-lg text-light-on-surface">POS & Z-Reports</p>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                  GST invoices, returns, daily closing drawer checks, and PDF exports.
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-light-surface-container-low border border-light-outline-variant">
                <p className="font-label text-label-lg text-light-on-surface">Growth & Retention</p>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                  Campaigns, coupon limits, loyalty catalogue, referrals, and AI insights.
                </p>
              </div>
            </div>
          </section>
        ) : (
          <section className="curved-card p-6 sm:p-8 flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-light-outline-variant pb-4">
              <div>
                <h1 className="font-headline text-headline-lg text-light-on-surface">
                  Business Onboarding
                </h1>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                  Signed in as <span className="font-label text-light-on-surface">{firebaseUser.email}</span>
                </p>
              </div>

              <div className="flex items-center gap-1.5 bg-light-surface-container-low p-1 rounded-full border border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setErrorMsg('');
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-label-sm font-label cursor-pointer transition-all ${
                    mode === 'register'
                      ? 'glass-btn-primary'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  Register Business
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('join');
                    setErrorMsg('');
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-label-sm font-label cursor-pointer transition-all ${
                    mode === 'join'
                      ? 'glass-btn-primary'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  Join with Invite Code
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-2xl bg-danger-container text-on-danger-container border border-danger/25 text-body-sm">
                {errorMsg}
              </div>
            )}

            {mode === 'register' ? (
              <form onSubmit={handleRegister} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 flex items-center gap-4 p-3.5 rounded-2xl bg-light-surface-container-low border border-light-outline-variant">
                  <SmartImage
                    src={logoDataUrl || BRAND_IMAGES.logo}
                    alt="Store logo preview"
                    fallbackText="RL"
                    className="w-12 h-12 rounded-2xl object-cover border border-light-outline-variant shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-label text-label-lg text-light-on-surface">
                      Business Logo (optional)
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      PNG, JPG, or WebP · automatically compressed for cloud receipts.
                    </p>
                  </div>
                  <label className="px-3.5 py-1.5 glass-btn text-label-sm font-label text-light-on-surface cursor-pointer shrink-0">
                    {uploadingLogo ? 'Validating...' : 'Upload Logo'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLogoFile}
                      className="hidden"
                    />
                  </label>
                </div>

                <div>
                  <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                    Business / Store Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="e.g. Urban Threads Studio"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                    Legal Entity Name
                  </label>
                  <input
                    type="text"
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    placeholder="e.g. Urban Threads Retail Pvt Ltd"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                    GSTIN (optional)
                  </label>
                  <input
                    type="text"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    placeholder="27AABCU9603R1ZM"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant font-mono text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                    Business Phone
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98200 00000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                    Primary City *
                  </label>
                  <input
                    required
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Mumbai, MH"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                    First Branch Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder="Flagship Store"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                    Branch Short Label
                  </label>
                  <input
                    type="text"
                    value={branchShortName}
                    onChange={(e) => setBranchShortName(e.target.value)}
                    placeholder="Main"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                    Daily Sales Target (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={dailyTarget}
                    onChange={(e) => setDailyTarget(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant font-mono text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                    Branch Street Address
                  </label>
                  <input
                    type="text"
                    value={branchAddress}
                    onChange={(e) => setBranchAddress(e.target.value)}
                    placeholder="14th Road, Bandra West"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={submitting || uploadingLogo}
                    className="px-6 py-2.5 glass-btn-primary text-label-lg font-label inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <MaterialIcon name="rocket_launch" className="text-[18px]" />
                    {submitting ? 'Creating Workspace...' : 'Create Business Workspace'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleJoin} className="flex flex-col gap-4 max-w-md">
                <div>
                  <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                    Team Invite Code *
                  </label>
                  <input
                    required
                    type="text"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="e.g. RL8F29A1"
                    className="w-full px-4 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant font-mono text-title-sm text-light-on-surface tracking-wider uppercase focus:border-accent focus:outline-none"
                  />
                  <p className="font-body text-body-sm text-light-on-surface-variant mt-1.5">
                    Ask your Store Owner or Manager to generate an invite code under Staff & Attendance.
                  </p>
                </div>

                <div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-6 py-2.5 glass-btn-primary text-label-lg font-label inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <MaterialIcon name="group_add" className="text-[18px]" />
                    {submitting ? 'Joining Workspace...' : 'Join Store Team'}
                  </button>
                </div>
              </form>
            )}
          </section>
        )}
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center font-body text-body-sm text-light-on-surface-variant">
        RetailLoop Multi-Tenant POS · Secure Cloud Workspace
      </footer>
    </div>
  );
};
