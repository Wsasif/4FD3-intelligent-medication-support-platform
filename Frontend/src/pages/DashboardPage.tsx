// Dashboard page: a quick summary of today. Shows counts (medications, doses taken,
// alerts, refills), the next dose, and a short list of things needing attention.

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pill, ShieldAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useMedications } from '../context/useMedications';
import { useAuth } from '../context/useAuth';
import { getRefillAlerts } from '../utils/alerts';
import { formatTime, getNextDose, getTodaysDoses } from '../utils/schedule';
import { getProfile } from '../utils/api';
import type { AlertItem, Severity } from '../types';

interface StatCardProps {
  label: string;
  value: string | number;
  to: string;
  warn?: boolean;
}

// A clickable summary box with a label and a big number.
// "warn" turns it amber to draw attention to it.
function StatCard({ label, value, to, warn }: StatCardProps) {
  return (
    <Link
      to={to}
      aria-label={`${label}: ${value}${warn ? ', attention needed' : ''}`}
      className={`rounded-xl border p-5 hover:shadow ${
        warn ? 'border-amber-200 bg-amber-50' : 'border-slate-200 bg-white'
      }`}
    >
      <p className="text-sm text-slate-600">{label}</p>
      <p className="mt-1 text-3xl font-bold text-blue-900">{value}</p>
    </Link>
  );
}

const severityStyles: Record<Severity, string> = {
  Low: 'bg-green-100 text-green-800',
  Medium: 'bg-amber-100 text-amber-800',
  High: 'bg-red-100 text-red-800',
};

interface AttentionGroupProps {
  title: string;
  description: string;
  alerts: AlertItem[];
  to: string;
  action: string;
  icon: LucideIcon;
  accent: string;
}

function AttentionGroup({
  title,
  description,
  alerts,
  to,
  action,
  icon: Icon,
  accent,
}: AttentionGroupProps) {
  return (
    <section className="rounded-lg border border-slate-200 bg-slate-50 p-4" aria-label={title}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Icon className={`mt-0.5 shrink-0 ${accent}`} size={20} aria-hidden="true" />
          <div>
            <h3 className="font-semibold text-slate-900">{title}</h3>
            <p className="text-sm text-slate-600">{description}</p>
          </div>
        </div>
        <span className="rounded-full bg-white px-2.5 py-1 text-sm font-semibold text-slate-700" aria-label={`${alerts.length} alerts`}>
          {alerts.length}
        </span>
      </div>

      {alerts.length > 0 ? (
        <ul className="mb-3 space-y-2">
          {alerts.map(alert => (
            <li key={alert.id} className="flex items-start justify-between gap-3 rounded-md bg-white p-3">
              <p className="text-sm text-slate-700">{alert.message}</p>
              <span className={`shrink-0 rounded px-2 py-1 text-xs font-semibold ${severityStyles[alert.severity]}`}>
                {alert.severity}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-3 rounded-md bg-white p-3 text-sm text-slate-600">None right now.</p>
      )}

      <Link to={to} className="font-semibold text-blue-700 underline underline-offset-2">
        {action}
      </Link>
    </section>
  );
}

export default function DashboardPage() {
  const { medications, takenDoses, interactionAlerts } = useMedications();
  const { session } = useAuth();
  const [profileName, setProfileName] = useState('');
  const [profileLoading, setProfileLoading] = useState(true);

  useEffect(() => {
    if (!session?.access_token) {
      return;
    }
    let active = true;
    getProfile(session.access_token)
      .then(profile => {
        if (active) {
          setProfileName(profile.full_name);
          setProfileLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setProfileLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [session?.access_token]);

  const emailName = session?.user.email?.split('@')[0];
  const isProfileLoading = Boolean(session?.access_token) && profileLoading;
  const displayName = profileName.trim() || (!isProfileLoading ? emailName || 'there' : '');

  // Numbers used by the summary cards
  const doses = getTodaysDoses(medications);
  const doneToday = doses.filter(d => takenDoses.includes(d.key)).length;
  const next = getNextDose(doses, takenDoses);

  const refillAlerts = getRefillAlerts(medications);
  const alertCount = refillAlerts.length + interactionAlerts.length;

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold text-blue-900">
        {isProfileLoading ? 'Welcome back' : `Welcome back, ${displayName}`}
      </h1>
      <p className="mb-5 text-slate-600">Here is your medication summary for today.</p>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active medications" value={medications.length} to="/medications" />
        <StatCard label="Doses taken today" value={`${doneToday} / ${doses.length}`} to="/medications" />
        <StatCard label="Active alerts" value={alertCount} to="/alerts" warn={alertCount > 0} />
        <StatCard label="Refills needed" value={refillAlerts.length} to="/pharmacies" warn={refillAlerts.length > 0} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-2 text-lg font-semibold">Next medication</h2>
          {next ? (
            <>
              <p className="text-2xl font-bold text-blue-900">{formatTime(next.time)}</p>
              <p>
                {next.medication.name} {next.medication.dosage}
              </p>
              <Link to="/alerts" className="mt-3 inline-block font-semibold text-blue-700 underline">
                Go to reminders
              </Link>
            </>
          ) : (
            <p className="text-green-800">Everything is taken for today.</p>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">Needs attention</h2>
            <p className="text-sm text-slate-600">
              {alertCount === 0 ? 'You are all caught up.' : `${alertCount} active ${alertCount === 1 ? 'alert' : 'alerts'}`}
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <AttentionGroup
              title="Drug interactions"
              description="Review medication combinations"
              alerts={interactionAlerts}
              to="/alerts"
              action="Review interactions"
              icon={ShieldAlert}
              accent="text-red-600"
            />
            <AttentionGroup
              title="Refills"
              description="Medications below their refill threshold"
              alerts={refillAlerts}
              to="/pharmacies"
              action="Find a pharmacy"
              icon={Pill}
              accent="text-amber-600"
            />
          </div>
        </section>
      </div>
    </div>
  );
}
