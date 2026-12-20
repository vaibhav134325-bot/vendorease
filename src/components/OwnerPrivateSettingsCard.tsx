import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { useVendorEase } from '../context/VendorEaseContext';

export function OwnerPrivateSettingsCard() {
  const { ownerPrivateSettings, saveOwnerPrivateSettings, selectedRestaurantId } = useVendorEase();

  const [ownerLegalName, setOwnerLegalName] = useState('');
  const [ownerPersonalPhone, setOwnerPersonalPhone] = useState('');
  const [ownerPersonalEmail, setOwnerPersonalEmail] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [payoutNotes, setPayoutNotes] = useState('');
  const [confidentialNotes, setConfidentialNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    setOwnerLegalName(ownerPrivateSettings?.ownerLegalName || '');
    setOwnerPersonalPhone(ownerPrivateSettings?.ownerPersonalPhone || '');
    setOwnerPersonalEmail(ownerPrivateSettings?.ownerPersonalEmail || '');
    setBankName(ownerPrivateSettings?.bankName || '');
    setAccountHolderName(ownerPrivateSettings?.accountHolderName || '');
    setBankAccountNumber(ownerPrivateSettings?.bankAccountNumber || '');
    setBankIfsc(ownerPrivateSettings?.bankIfsc || '');
    setPayoutNotes(ownerPrivateSettings?.payoutNotes || '');
    setConfidentialNotes(ownerPrivateSettings?.confidentialNotes || '');
  }, [ownerPrivateSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrMsg(null);
    try {
      await saveOwnerPrivateSettings({
        ownerLegalName,
        ownerPersonalPhone,
        ownerPersonalEmail,
        bankName,
        accountHolderName,
        bankAccountNumber,
        bankIfsc,
        payoutNotes,
        confidentialNotes,
      });
      setSavedMsg('Saved securely to ownerPrivate/settings (blocked for Kitchen, Delivery, and Customers).');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to save private settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="ve-card rounded-2xl p-5 sm:p-6 space-y-5 border border-[#D9AD63]/35">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#8A611C]">
            <Lock className="h-3.5 w-3.5" />
            Owner-Only Vault · Strictly Private
          </p>
          <h3 className="mt-1 font-display text-lg font-bold text-[#101B2D]">
            Bank Account & Owner Personal Details
          </h3>
          <p className="mt-1 text-xs text-[#5B677B]">
            Stored in <code>restaurants/{selectedRestaurantId}/ownerPrivate/settings</code>. Protected by Firestore Security Rules so staff, riders, and customers can never read these fields.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-md bg-[#FDF6E9] border border-[#D9AD63]/40 px-2.5 py-1 text-[11px] font-semibold text-[#8A611C] shrink-0">
          <ShieldCheck className="h-3.5 w-3.5" />
          Owner Only
        </span>
      </div>

      {savedMsg && (
        <div className="rounded-xl border border-[#0E9F8A]/35 bg-[#DDF5EF] px-3.5 py-2.5 text-xs font-semibold text-[#0A6E60] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {savedMsg}
        </div>
      )}
      {errMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
          {errMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="text-xs font-semibold text-[#182435]">Owner Legal Name</label>
          <input
            value={ownerLegalName}
            onChange={(e) => setOwnerLegalName(e.target.value)}
            placeholder="Full legal name"
            className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 text-sm"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-[#182435]">Personal Mobile</label>
          <input
            value={ownerPersonalPhone}
            onChange={(e) => setOwnerPersonalPhone(e.target.value)}
            placeholder="+91 ..."
            className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 text-sm"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-[#182435]">Personal Email</label>
          <input
            type="email"
            value={ownerPersonalEmail}
            onChange={(e) => setOwnerPersonalEmail(e.target.value)}
            placeholder="owner@email.com"
            className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="text-xs font-semibold text-[#182435]">Bank Name</label>
          <input
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            placeholder="HDFC Bank"
            className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 text-sm"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-[#182435]">Account Holder Name</label>
          <input
            value={accountHolderName}
            onChange={(e) => setAccountHolderName(e.target.value)}
            placeholder="Business / Owner name"
            className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 text-sm"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-[#182435]">Bank Account Number</label>
          <input
            type="password"
            autoComplete="off"
            value={bankAccountNumber}
            onChange={(e) => setBankAccountNumber(e.target.value)}
            placeholder="••••••••••••"
            className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 text-sm font-mono"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-[#182435]">IFSC Code</label>
          <input
            value={bankIfsc}
            onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
            placeholder="HDFC0001234"
            className="mt-1 h-10 w-full rounded-lg border border-[#DCE3EC] px-3 text-sm font-mono uppercase"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="text-xs font-semibold text-[#182435]">Payout / Settlement Notes</label>
          <textarea
            rows={2}
            value={payoutNotes}
            onChange={(e) => setPayoutNotes(e.target.value)}
            placeholder="Settlement schedule or bank reconciliation notes"
            className="mt-1 w-full rounded-lg border border-[#DCE3EC] p-2.5 text-sm"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-[#182435]">Confidential Owner Notes</label>
          <textarea
            rows={2}
            value={confidentialNotes}
            onChange={(e) => setConfidentialNotes(e.target.value)}
            placeholder="Private operational notes (never visible to staff)"
            className="mt-1 w-full rounded-lg border border-[#DCE3EC] p-2.5 text-sm"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-[#101B2D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#17263D] disabled:opacity-60 transition-colors"
        >
          {saving ? 'Saving Securely...' : 'Save Private Bank & Owner Details'}
        </button>
      </div>
    </form>
  );
}
