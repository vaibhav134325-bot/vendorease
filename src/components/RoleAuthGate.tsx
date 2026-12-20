import React, { useState } from 'react';
import { Check, Copy, Lock, LogIn, Plus, ShieldAlert, Store } from 'lucide-react';
import { isValidUpiId, useVendorEase } from '../context/VendorEaseContext';
import { DEFAULT_LOGO_PATH } from '../data/demoData';
import { DashboardLoadingSkeleton } from './FeedbackPrimitives';
import { VendorEaseIconSvg } from './VendorEaseBrandMark';

interface RoleAuthGateProps {
  requiredRole: 'owner' | 'kitchen';
}

export function RoleAuthGate({ requiredRole }: RoleAuthGateProps) {
  const {
    authReady,
    currentUser,
    authError,
    signInWithGoogle,
    signOutUser,
    restaurants,
    restaurantsLoading,
    restaurant,
    selectedRestaurantId,
    setSelectedRestaurantId,
    isAdmin,
    createRestaurant,
    seedSampleRestaurant,
  } = useVendorEase();

  const [copiedUid, setCopiedUid] = useState(false);
  const [creating, setCreating] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [upiId, setUpiId] = useState('');
  const [payeeName, setPayeeName] = useState('');

  if (!authReady || restaurantsLoading) {
    return <DashboardLoadingSkeleton />;
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 sm:py-16">
        <div className="ve-card rounded-2xl p-6 sm:p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#101B2D] text-[#D9AD63] shadow-sm">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-5 font-display text-xl font-bold tracking-tight text-[#182435]">
            {requiredRole === 'owner'
              ? 'Restaurant Owner Sign-In Required'
              : 'Kitchen Staff Sign-In Required'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#738094]">
            {requiredRole === 'owner'
              ? 'Sign in with an authorized Google account to manage restaurant settings, Merchant UPI QR details, menu items, and manual payment verification.'
              : 'Sign in with an authorized Kitchen Chef or Owner Google account to view approved paid tickets and update stock.'}
          </p>

          {authError && (
            <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {authError}
            </p>
          )}

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={signInWithGoogle}
              className="ve-focus-ring inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#0E9F8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0A8270] transition-colors"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Sign in with Google
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (restaurants.length === 0 && !isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12">
        <div className="ve-card rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-lg font-bold text-[#182435]">
            Controlled Restaurant Setup Required
          </h1>
          <p className="text-sm text-[#5B677B]">
            New restaurant creation and initial Owner onboarding are restricted to the verified workspace administrator. Public accounts cannot claim Owner privileges.
          </p>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="ve-focus-ring min-h-[44px] rounded-lg bg-[#101B2D] px-5 py-2 text-sm font-semibold text-white hover:bg-[#17263D]"
          >
            Sign Out &amp; Switch Account
          </button>
        </div>
      </div>
    );
  }

  if (restaurants.length === 0 && isAdmin) {
    const handleCreateFirst = async (e: React.FormEvent) => {
      e.preventDefault();
      setFormError(null);
      if (!name.trim()) {
        setFormError('Restaurant name is required.');
        return;
      }
      if (!isValidUpiId(upiId)) {
        setFormError('Enter a valid Merchant UPI ID (e.g. mycafe@hdfcbank).');
        return;
      }
      setCreating(true);
      try {
        await createRestaurant({
          id: name,
          name,
          tagline: tagline || 'Fresh Food & Beverages',
          address: address || 'City Center',
          phone: phone || '+91 80000 00000',
          logoUrl: DEFAULT_LOGO_PATH,
          gstPercent: 5,
          merchantUpiId: upiId,
          merchantAccountName: payeeName || name.toUpperCase(),
        });
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Could not create restaurant.');
      } finally {
        setCreating(false);
      }
    };

    const handleSeedSample = async () => {
      setFormError(null);
      setSeeding(true);
      try {
        await seedSampleRestaurant();
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Could not seed sample restaurant.');
      } finally {
        setSeeding(false);
      }
    };

    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <div className="ve-card rounded-2xl p-6 sm:p-8">
          <div className="flex items-start justify-between gap-4 border-b border-[#F0F3F7] pb-4">
            <div className="flex items-start gap-3">
              <VendorEaseIconSvg size={40} className="shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-[#0E9F8A]">
                  Initial Storefront Setup · Signed in as {currentUser.email}
                </p>
                <h1 className="mt-1 font-display text-xl font-bold text-[#182435]">
                  Create Your First Restaurant Profile
                </h1>
                <p className="mt-1 text-xs text-[#738094]">
                  No restaurants exist in Firestore yet. Register your restaurant below or initialize a clearly labeled sample starter storefront.
                </p>
              </div>
            </div>
            <Store className="h-5 w-5 text-[#738094] shrink-0" aria-hidden="true" />
          </div>

          <form onSubmit={handleCreateFirst} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#182435]">
                  Restaurant / Cafe Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Copper Kettle Cafe"
                  className="ve-focus-ring mt-1 h-10 w-full rounded-lg border border-[#E3E8F0] px-3 text-sm text-[#182435]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#182435]">Tagline</label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="Artisan Coffee & Kitchen"
                  className="ve-focus-ring mt-1 h-10 w-full rounded-lg border border-[#E3E8F0] px-3 text-sm text-[#182435]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#182435]">
                  Merchant UPI ID (VPA) *
                </label>
                <input
                  type="text"
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="merchant@hdfcbank"
                  className="ve-focus-ring mt-1 h-10 w-full rounded-lg border border-[#E3E8F0] px-3 font-mono text-sm text-[#182435]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#182435]">
                  Registered Bank Payee Name *
                </label>
                <input
                  type="text"
                  required
                  value={payeeName}
                  onChange={(e) => setPayeeName(e.target.value)}
                  placeholder="COPPER KETTLE FOODS"
                  className="ve-focus-ring mt-1 h-10 w-full rounded-lg border border-[#E3E8F0] px-3 text-sm text-[#182435]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#182435]">Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, City"
                  className="ve-focus-ring mt-1 h-10 w-full rounded-lg border border-[#E3E8F0] px-3 text-sm text-[#182435]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#182435]">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98..."
                  className="ve-focus-ring mt-1 h-10 w-full rounded-lg border border-[#E3E8F0] px-3 text-sm text-[#182435]"
                />
              </div>
            </div>

            {formError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                {formError}
              </p>
            )}

            <div className="flex flex-col gap-3 border-t border-[#F0F3F7] pt-4 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="submit"
                disabled={creating || seeding}
                className="ve-focus-ring inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#0E9F8A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0A8270] disabled:opacity-50 transition-colors"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {creating ? 'Saving to Firestore...' : 'Save Restaurant'}
              </button>

              <button
                type="button"
                disabled={creating || seeding}
                onClick={handleSeedSample}
                className="ve-focus-ring inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#E3E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#182435] hover:bg-[#F5F7FA] disabled:opacity-50 transition-colors"
              >
                {seeding
                  ? 'Seeding Sample Store...'
                  : 'Initialize Sample Menu, 4-Table Floor & Wi-Fi'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const handleCopyUid = () => {
    navigator.clipboard?.writeText(currentUser.uid).catch(() => {});
    setCopiedUid(true);
    window.setTimeout(() => setCopiedUid(false), 2000);
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <div className="ve-card rounded-2xl p-6 sm:p-8">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D9AD63]/50 bg-[#FBF5E8] text-[#8A6118]">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-lg font-bold text-[#182435]">
              {requiredRole === 'owner' ? 'Owner Access Required' : 'Kitchen Staff Access Required'}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#738094]">
              Your account ({currentUser.email}) does not currently have{' '}
              <strong className="text-[#182435]">{requiredRole}</strong> permissions on{' '}
              <strong className="text-[#182435]">{restaurant?.name ?? 'this restaurant'}</strong>. Share your User ID below with the restaurant owner so they can assign your role in{' '}
              <strong className="text-[#182435]">Staff &amp; Roles</strong>.
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] p-3.5">
          <p className="text-[11px] font-medium text-[#738094]">Your Firebase Auth UID</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <code className="truncate font-mono text-xs text-[#182435]">{currentUser.uid}</code>
            <button
              type="button"
              onClick={handleCopyUid}
              className="ve-focus-ring inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-md border border-[#E3E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#182435] hover:bg-slate-50"
            >
              {copiedUid ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#0E9F8A]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#738094]" aria-hidden="true" />
                  Copy UID
                </>
              )}
            </button>
          </div>
        </div>

        {restaurants.length > 1 && (
          <div className="mt-4">
            <label className="block text-xs font-semibold text-[#182435]">
              Switch Restaurant
            </label>
            <select
              value={selectedRestaurantId ?? ''}
              onChange={(e) => setSelectedRestaurantId(e.target.value)}
              className="ve-focus-ring mt-1 h-10 w-full rounded-lg border border-[#E3E8F0] bg-white px-3 text-sm text-[#182435]"
            >
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="ve-focus-ring min-h-[44px] rounded-lg bg-[#101B2D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#17263D] transition-colors"
          >
            Sign Out &amp; Switch Account
          </button>
        </div>
      </div>
    </div>
  );
}
