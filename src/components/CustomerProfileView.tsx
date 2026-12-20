import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  LogIn,
  Receipt,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { formatINR, useVendorEase } from '../context/VendorEaseContext';
import { PAYMENT_STATUS_META } from '../lib/orderPaymentEngine';

interface CustomerProfileViewProps {
  mode: 'register' | 'profile';
  onNavigate: (path: string) => void;
}

export function CustomerProfileView({ mode, onNavigate }: CustomerProfileViewProps) {
  const {
    authReady,
    currentUser,
    signInWithGoogle,
    restaurant,
    selectedRestaurantId,
    myCustomerProfile,
    orders,
    upsertMyCustomerProfile,
    requestMyDataDeletion,
    deleteMyCustomerProfile,
  } = useVendorEase();

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [defaultAddress, setDefaultAddress] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [busyPrivacy, setBusyPrivacy] = useState(false);

  useEffect(() => {
    if (myCustomerProfile) {
      setDisplayName(myCustomerProfile.displayName || currentUser?.displayName || '');
      setPhone(myCustomerProfile.phone || '');
      setDefaultAddress(myCustomerProfile.defaultAddress || '');
      setConsentAccepted(myCustomerProfile.consentAccepted);
    } else if (currentUser) {
      setDisplayName(currentUser.displayName || '');
    }
  }, [myCustomerProfile, currentUser]);

  const myOrders = orders.filter((o) => o.customerUid === currentUser?.uid);
  const myVerifiedSpend = myOrders.reduce((acc, o) => acc + (o.verifiedPaidAmount || 0), 0);

  if (!currentUser) {
    return (
      <main className="mx-auto max-w-md px-4 py-14">
        <div className="rounded-2xl border border-[#DCE3EC] bg-white p-7 shadow-sm text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#DDF5EF] text-[#0E9F8A]">
            <UserCheck className="h-7 w-7" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0E9F8A]">
              Customer Portal · {restaurant?.name || 'VendorEase'}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-[#101B2D]">
              {mode === 'register' ? 'Create Customer Profile' : 'My Customer Profile'}
            </h1>
            <p className="mt-2 text-sm text-[#5B677B]">
              Sign in with Google to save your contact details, track your own orders and bills, and manage your privacy preferences.
            </p>
          </div>
          <button
            type="button"
            disabled={!authReady}
            onClick={signInWithGoogle}
            className="inline-flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0E9F8A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0A8270] disabled:opacity-60 transition-colors"
          >
            <LogIn className="h-4 w-4" />
            {authReady ? 'Continue with Google' : 'Connecting...'}
          </button>
          <p className="text-[11px] text-[#738094]">
            Your profile is strictly isolated to your account and the restaurant you order from.
          </p>
        </div>
      </main>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      await upsertMyCustomerProfile({
        displayName,
        phone,
        defaultAddress,
        consentAccepted,
      });
      setSavedMsg('Your customer profile and privacy consent have been saved securely.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save customer profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0E9F8A]">
            {restaurant?.name || 'Customer Website'} · Private Account
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#101B2D]">
            {mode === 'register' && !myCustomerProfile ? 'Complete Customer Registration' : 'My Profile & Privacy'}
          </h1>
          <p className="mt-1 text-xs text-[#5B677B]">
            Customer ID: <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] border border-[#DCE3EC]">{currentUser.uid}</code>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate(selectedRestaurantId ? `/menu/${selectedRestaurantId}` : '/')}
            className="rounded-xl border border-[#DCE3EC] bg-white px-4 py-2 text-xs font-semibold text-[#182435] hover:bg-[#F5F7FA]"
          >
            Browse Menu
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/customer/my-orders')}
            className="rounded-xl bg-[#101B2D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17263D]"
          >
            My Orders &amp; Bills
          </button>
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#DCE3EC] bg-white p-4">
          <p className="text-xs font-medium text-[#5B677B]">My Total Orders</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#101B2D]">{myOrders.length}</p>
        </div>
        <div className="rounded-2xl border border-[#DCE3EC] bg-white p-4">
          <p className="text-xs font-medium text-[#5B677B]">Verified Spend</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#0E9F8A]">{formatINR(myVerifiedSpend)}</p>
        </div>
        <div className="rounded-2xl border border-[#DCE3EC] bg-white p-4">
          <p className="text-xs font-medium text-[#5B677B]">Privacy Consent</p>
          <p className="mt-1 text-sm font-bold text-[#101B2D]">
            {myCustomerProfile?.consentAccepted ? 'Granted' : 'Pending'}
          </p>
        </div>
      </div>

      {/* Profile Form */}
      <form onSubmit={handleSave} className="rounded-2xl border border-[#DCE3EC] bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-[#EEF2F6] pb-3">
          <ShieldCheck className="h-5 w-5 text-[#0E9F8A]" />
          <h2 className="font-display text-base font-semibold text-[#101B2D]">
            Contact Details &amp; Delivery Preferences
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#182435]">Full Name *</label>
            <input
              type="text"
              required
              maxLength={120}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
              className="mt-1 h-10 w-full rounded-xl border border-[#DCE3EC] px-3 text-sm text-[#101B2D] focus:border-[#0E9F8A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#182435]">Verified Email</label>
            <input
              type="email"
              readOnly
              value={currentUser.email || ''}
              className="mt-1 h-10 w-full rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] px-3 text-sm text-[#5B677B]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#182435]">Mobile Number</label>
            <input
              type="tel"
              maxLength={30}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98XXXXXX10"
              className="mt-1 h-10 w-full rounded-xl border border-[#DCE3EC] px-3 text-sm text-[#101B2D] focus:border-[#0E9F8A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#182435]">Default Delivery Address</label>
            <input
              type="text"
              maxLength={400}
              value={defaultAddress}
              onChange={(e) => setDefaultAddress(e.target.value)}
              placeholder="Flat / Street / Landmark"
              className="mt-1 h-10 w-full rounded-xl border border-[#DCE3EC] px-3 text-sm text-[#101B2D] focus:border-[#0E9F8A] focus:outline-none"
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] p-3.5 text-xs text-[#5B677B] cursor-pointer">
          <input
            type="checkbox"
            checked={consentAccepted}
            onChange={(e) => setConsentAccepted(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#DCE3EC] accent-[#0E9F8A]"
          />
          <span>
            I consent to <strong>{restaurant?.name || 'this restaurant'}</strong> securely storing only the contact and order details needed for fulfilling my orders, receipts, and delivery. My data is never visible to other customers or shared with Kitchen staff.
          </span>
        </label>

        {errorMsg && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {errorMsg}
          </p>
        )}
        {savedMsg && (
          <p className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            {savedMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#0E9F8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0A8270] disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Profile & Consent'}
        </button>
      </form>

      {/* Recent Personal Orders */}
      <div className="rounded-2xl border border-[#DCE3EC] bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-[#101B2D]" />
            <h2 className="font-display text-base font-semibold text-[#101B2D]">
              My Order &amp; Purchase History ({myOrders.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/customer/my-bill')}
            className="text-xs font-semibold text-[#0E9F8A] hover:underline"
          >
            View Receipts
          </button>
        </div>
        {myOrders.length === 0 ? (
          <p className="text-xs text-[#738094]">You have not placed any orders at this restaurant yet.</p>
        ) : (
          <div className="divide-y divide-[#EEF2F6]">
            {myOrders.slice(0, 8).map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                <div>
                  <p className="font-mono font-bold text-[#101B2D]">{o.orderNumber}</p>
                  <p className="text-[#5B677B]">
                    {o.items.length} item(s) · {new Date(o.createdAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono font-semibold text-[#101B2D]">{formatINR(o.totalAmount)}</p>
                  <p className="text-[11px] font-medium text-[#0E9F8A]">
                    {PAYMENT_STATUS_META[o.paymentStatus]?.label || o.paymentStatus}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Privacy & Data Deletion */}
      <div className="rounded-2xl border border-red-200 bg-white p-6 space-y-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-red-600" />
          <h2 className="font-display text-base font-semibold text-[#101B2D]">
            Privacy &amp; Data Deletion Controls
          </h2>
        </div>
        <p className="text-xs text-[#5B677B]">
          You may request deletion of your restaurant customer profile or remove your stored profile record immediately. Historical invoices may be retained by the restaurant owner only where required for tax/accounting compliance.
        </p>

        {myCustomerProfile?.privacyDeletionRequested && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
            Data deletion request submitted to the restaurant owner.
          </p>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          {myCustomerProfile && !myCustomerProfile.privacyDeletionRequested && (
            <button
              type="button"
              disabled={busyPrivacy}
              onClick={async () => {
                setBusyPrivacy(true);
                try {
                  await requestMyDataDeletion();
                  setSavedMsg('Deletion request flagged for the restaurant owner.');
                } finally {
                  setBusyPrivacy(false);
                }
              }}
              className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
            >
              Request Data Deletion
            </button>
          )}
          {myCustomerProfile && (
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete My Profile Now
            </button>
          )}
        </div>
      </div>

      {confirmDeleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 space-y-4 shadow-xl">
            <h3 className="font-display text-base font-bold text-[#101B2D]">
              Delete customer profile?
            </h3>
            <p className="text-xs text-[#5B677B]">
              This permanently removes your saved name, phone, and address from this restaurant&apos;s customer directory.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="rounded-lg border border-[#DCE3EC] px-3 py-2 text-xs font-semibold text-[#182435]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyPrivacy}
                onClick={async () => {
                  setBusyPrivacy(true);
                  try {
                    await deleteMyCustomerProfile();
                    setDisplayName('');
                    setPhone('');
                    setDefaultAddress('');
                    setConsentAccepted(false);
                    setConfirmDeleteOpen(false);
                    setSavedMsg('Your customer profile record has been deleted.');
                  } finally {
                    setBusyPrivacy(false);
                  }
                }}
                className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
