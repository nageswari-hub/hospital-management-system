import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  HeartPulse,
  Phone,
  Save,
  ShieldCheck,
  User,
} from 'lucide-react';
import { apiRequest, formatDate } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { PatientRecord } from '../lib/types';
import { StatusBadge } from './StatusBadge';

interface PatientProfilePanelProps {
  patient: PatientRecord;
  onUpdated: () => Promise<void>;
}

export function PatientProfilePanel({ patient, onUpdated }: PatientProfilePanelProps) {
  const { refreshUser } = useAuth();
  const [fullName, setFullName] = useState(patient.fullName);
  const [phone, setPhone] = useState(patient.phone);
  const [email, setEmail] = useState(patient.email ?? '');
  const [address, setAddress] = useState(patient.address);

  const [ecName, setEcName] = useState('');
  const [ecRelation, setEcRelation] = useState('');
  const [ecPhone, setEcPhone] = useState('');

  const [insProvider, setInsProvider] = useState(patient.insurance?.provider ?? '');
  const [insPolicy, setInsPolicy] = useState(patient.insurance?.policyNumber ?? '');

  const [chronicNotes, setChronicNotes] = useState('');
  const [familyRel, setFamilyRel] = useState('');
  const [familyCond, setFamilyCond] = useState('');
  const [familyHistory, setFamilyHistory] = useState<Array<{ relation: string; condition: string }>>([]);

  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const completion = useMemo(() => {
    const checks = [
      Boolean(fullName.trim()),
      Boolean(phone.trim()),
      Boolean(email.trim()),
      Boolean(address.trim()),
      Boolean(patient.bloodGroup),
      Boolean(insProvider.trim() && insPolicy.trim()),
    ];
    const pct = Math.round((checks.filter(Boolean).length / checks.length) * 100);
    return pct;
  }, [fullName, phone, email, address, patient.bloodGroup, insProvider, insPolicy]);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await apiRequest('/patients/my-profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          address: address.trim(),
          ...(ecName.trim() && ecPhone.trim()
            ? {
                emergencyContact: {
                  name: ecName.trim(),
                  relation: ecRelation.trim() || 'Family',
                  phone: ecPhone.trim(),
                },
              }
            : {}),
          ...(insProvider.trim() && insPolicy.trim()
            ? {
                insurance: {
                  provider: insProvider.trim(),
                  policyNumber: insPolicy.trim(),
                },
              }
            : {}),
        }),
      });
      setFeedback({ type: 'success', message: 'Profile updated successfully.' });
      await onUpdated();
      await refreshUser();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Failed to update profile' });
    } finally {
      setSaving(false);
    }
  }

  function handlePhotoChange(file: File | undefined) {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setFeedback({ type: 'error', message: 'Unsupported image format. Allowed: PNG, JPEG, WEBP.' });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFeedback({ type: 'error', message: 'Profile photo must be under 2 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPhotoPreview(String(reader.result));
    reader.readAsDataURL(file);
  }

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{feedback.message}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="underline">Dismiss</button>
        </div>
      )}

      {/* Profile Overview & Completion */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {photoPreview ? (
            <img src={photoPreview} alt="Profile" className="w-16 h-16 rounded-2xl object-cover border border-slate-200" />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0">
              <User className="w-8 h-8" />
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-slate-900">{patient.fullName}</h3>
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">{patient.mrn}</span>
              <StatusBadge value={patient.careStatus} />
            </div>
            <p className="text-xs text-slate-500 mt-1">
              DOB: {formatDate(patient.dateOfBirth)} • Gender: {patient.gender} • Blood Group: {patient.bloodGroup}
            </p>
            <div className="flex items-center gap-2 mt-2">
              <label className="text-[11px] font-semibold text-teal-700 cursor-pointer hover:underline">
                Upload Photo
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => handlePhotoChange(e.target.files?.[0])} />
              </label>
              {photoPreview && (
                <button type="button" onClick={() => setPhotoPreview(null)} className="text-[11px] text-rose-600 hover:underline">
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="w-full md:w-56">
          <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
            <span>Profile Completion</span>
            <span>{completion}%</span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-teal-600 rounded-full transition-all" style={{ width: `${completion}%` }} />
          </div>
        </div>
      </div>

      {/* Edit Personal, Emergency & Insurance Form */}
      <form onSubmit={handleSaveProfile} className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h4 className="text-sm font-semibold text-slate-900">Personal, Emergency & Insurance Details</h4>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Full Name</label>
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Phone Number</label>
            <input required value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Email Address</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Address</label>
            <input required value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Emergency Contact Name</label>
            <input placeholder="Contact name" value={ecName} onChange={(e) => setEcName(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Relationship</label>
            <input placeholder="e.g. Spouse, Parent" value={ecRelation} onChange={(e) => setEcRelation(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Emergency Phone</label>
            <input placeholder="+91..." value={ecPhone} onChange={(e) => setEcPhone(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Insurance Provider</label>
            <input placeholder="Provider name" value={insProvider} onChange={(e) => setInsProvider(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Policy Number</label>
            <input placeholder="Policy #" value={insPolicy} onChange={(e) => setInsPolicy(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
        </div>
      </form>

      {/* Medical & Family History */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-600" />
            <h4 className="text-sm font-semibold text-slate-900">Clinician-Verified Medical Info</h4>
          </div>
          <div className="flex justify-between"><span className="text-slate-500">Blood Group</span><span className="font-semibold">{patient.bloodGroup}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Known Allergies</span><span className="font-semibold">{patient.allergies?.length ? patient.allergies.join(', ') : 'None'}</span></div>
          <div className="pt-2 border-t border-slate-100">
            <label className="block font-medium text-slate-700 mb-1">Patient-Reported Chronic Conditions / Notes</label>
            <textarea rows={2} value={chronicNotes} onChange={(e) => setChronicNotes(e.target.value)} placeholder="Add self-reported notes..." className="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs">
          <div className="flex items-center gap-2">
            <HeartPulse className="w-4 h-4 text-rose-600" />
            <h4 className="text-sm font-semibold text-slate-900">Family Medical History</h4>
          </div>
          <div className="flex gap-2">
            <input placeholder="Relation (e.g. Father)" value={familyRel} onChange={(e) => setFamilyRel(e.target.value)} className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300" />
            <input placeholder="Condition" value={familyCond} onChange={(e) => setFamilyCond(e.target.value)} className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300" />
            <button
              type="button"
              onClick={() => {
                if (!familyRel.trim() || !familyCond.trim()) return;
                setFamilyHistory((prev) => [...prev, { relation: familyRel.trim(), condition: familyCond.trim() }]);
                setFamilyRel('');
                setFamilyCond('');
              }}
              className="px-3 py-1.5 rounded-lg bg-[#0F2942] text-white font-semibold"
            >
              Add
            </button>
          </div>
          {familyHistory.length === 0 ? (
            <p className="text-slate-400 py-2">No family history entries added</p>
          ) : (
            <div className="space-y-1">
              {familyHistory.map((fh, i) => (
                <div key={i} className="flex justify-between p-2 rounded bg-slate-50 border border-slate-200">
                  <span><strong>{fh.relation}:</strong> {fh.condition}</span>
                  <button type="button" onClick={() => setFamilyHistory((p) => p.filter((_, idx) => idx !== i))} className="text-rose-600">Remove</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
