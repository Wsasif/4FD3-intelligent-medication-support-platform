// "Add Medication" page: a 3-step form (details, schedule and pharmacy, review).
// Each step is checked before moving on. On save, the new medication is added to
// the shared list and the user is sent back to the medications table.

import { useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Info, X } from 'lucide-react';
import { useMedications } from '../context/useMedications';
import DrugPicker from '../components/DrugPicker';
import FrequencyPicker from '../components/FrequencyPicker';
import { describeFrequency, frequencyError, toDateString } from '../utils/schedule';
import type { FrequencyValue } from '../utils/schedule';
import InteractionReview from '../components/InteractionReview';
import type { InteractionStatus } from '../components/InteractionReview';
import type { ApiDrug } from '../utils/api';
import {
  LIMITS, blockNonDigitKeys, cleanText, dosageError, supplyWarnings, textError, wholeNumberError,
} from '../utils/validation';

// Everything the form collects. Inputs give us text, so numbers are kept as
// strings here and only converted to numbers when saving.
interface FormState {
  name: string;
  dosage: string;
  condition: string;
  remaining: string;
  intakeTimes: string[];
  tabletsPerIntake: string;
  refillThreshold: string;
  notes: string;
}

// An error message for any field of the form (all optional).
type Errors = Partial<Record<keyof FormState, string>>;

// Blank starting values for a new medication.
const emptyForm: FormState = {
  name: '',
  dosage: '',
  condition: '',
  remaining: '',
  intakeTimes: [],
  tabletsPerIntake: '1',
  refillThreshold: '',
  notes: '',
};

const stepLabels = ['Medication Details', 'Schedule', 'Review'];

// Shared styling for text boxes and dropdowns.
const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-base focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-200';

interface FieldProps {
  label: string;
  htmlFor: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
}

// Small reusable wrapper: a label, the input passed in as children,
// and a red error message underneath if there is one.
function Field({ label, htmlFor, required, error, children }: FieldProps) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-semibold text-slate-700">
        {label} {required && <span className="text-red-600">*</span>}
      </label>
      {children}
      {error && (
        <p id={`${htmlFor}-error`} role="alert" className="mt-1 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

export default function AddMedicationPage() {
  const navigate = useNavigate();
  const { addMedication, medications } = useMedications();

  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [errors, setErrors] = useState<Errors>({});
  const [newTime, setNewTime] = useState('');
  // How often it is taken (every day by default, starting today).
  const [schedule, setSchedule] = useState<FrequencyValue>({
    frequency: 'daily', repeatEvery: 1, daysOfWeek: [], startDate: toDateString(),
  });
  const [scheduleError, setScheduleError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  // The DDInter drug this medication is linked to (null = not linked, can't be checked).
  const [drug, setDrug] = useState<ApiDrug | null>(null);
  const [interactionStatus, setInteractionStatus] = useState<InteractionStatus>({
    ready: false, hasMajor: false, acknowledged: false,
  });
  const blockedByMajor = interactionStatus.hasMajor && !interactionStatus.acknowledged;

  // Changes one field of the form and clears that field's error message.
  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm(prev => ({ ...prev, [key]: value }));
    setErrors(prev => ({ ...prev, [key]: undefined }));
  }

  // Links a drug from the search. Fills in the name if the user hasn't typed one.
  function chooseDrug(chosen: ApiDrug | null) {
    setDrug(chosen);
    if (chosen && !form.name.trim()) update('name', chosen.name);
  }

  // Adds the chosen time to the list of intake times (ignores blanks and duplicates).
  function addTime() {
    if (!newTime) return;
    if (form.intakeTimes.includes(newTime)) {
      setNewTime('');
      return;
    }
    if (form.intakeTimes.length >= LIMITS.maxTimesPerDay) {
      setErrors(prev => ({ ...prev, intakeTimes: `You can add up to ${LIMITS.maxTimesPerDay} times per day.` }));
      return;
    }
    update('intakeTimes', [...form.intakeTimes, newTime].sort());
    setNewTime('');
  }

  // Removes one intake time from the list.
  function removeTime(time: string) {
    update('intakeTimes', form.intakeTimes.filter(t => t !== time));
  }

  // Checks the required fields of one step. Returns true if everything is valid,
  // otherwise stores the error messages so they appear under the fields.
  function validate(stepToCheck: number): boolean {
    const e: Errors = {};

    if (stepToCheck === 1) {
    const nameProblem = textError(form.name, 'Medication name', LIMITS.nameMax);
    if (nameProblem) e.name = nameProblem;

    const dosageProblem = dosageError(form.dosage);
    if (dosageProblem) e.dosage = dosageProblem;

    const conditionProblem = textError(form.condition, 'Disease / condition', LIMITS.conditionMax);
    if (conditionProblem) e.condition = conditionProblem;

    const remainingProblem = wholeNumberError(form.remaining, 'Quantity remaining', 0, LIMITS.quantityMax);
    if (remainingProblem) e.remaining = remainingProblem;

    // Same medication and dosage already in the list
    const sameName = (a: string, b: string) => cleanText(a).toLowerCase() === cleanText(b).toLowerCase();
    if (!e.name && !e.dosage && medications.some(m => sameName(m.name, form.name) && sameName(m.dosage, form.dosage))) {
      e.name = 'You already have this medication with the same dosage in your list.';
    }
  }

  if (stepToCheck === 2) {
    if (form.intakeTimes.length === 0) e.intakeTimes = 'Add at least one intake time.';

    const tabletsProblem = wholeNumberError(form.tabletsPerIntake, 'Tablets per intake', 1, LIMITS.tabletsPerIntakeMax);
    if (tabletsProblem) e.tabletsPerIntake = tabletsProblem;

    if (!form.refillThreshold) e.refillThreshold = 'Select a refill alert threshold.';

    if (form.notes.length > LIMITS.notesMax) e.notes = `Notes must be ${LIMITS.notesMax} characters or fewer.`;
  }

    const scheduleProblem = stepToCheck === 2 ? frequencyError(schedule) : '';
    setScheduleError(scheduleProblem);

    setErrors(e);
    return Object.keys(e).length === 0 && !scheduleProblem;
  }

  // Goes to the next step, but only if the current one is valid.
  function next() {
    if (validate(step)) setStep(step + 1);
  }

  // Goes back one step and clears any error messages.
  function back() {
    setErrors({});
    setStep(step - 1);
  }

  // Final check of both steps, then adds the medication and returns to the list.
  async function save() {
    if (!validate(1)) return setStep(1);
    if (!validate(2)) return setStep(2);
    if (!interactionStatus.ready || blockedByMajor) return;

    setSaveError('');
    setSaving(true);
    try {
      await addMedication({
        name: cleanText(form.name),
        dosage: cleanText(form.dosage),
        tabletsPerIntake: Number(form.tabletsPerIntake),
        condition: cleanText(form.condition),
        intakeTimes: form.intakeTimes,
        remaining: Number(form.remaining),
        refillThreshold: Number(form.refillThreshold),
        pharmacyId: '',
        remindersOn: true,
        notes: cleanText(form.notes) || undefined,
        drugId: drug?.id ?? null,
        ...schedule,
      }, interactionStatus.acknowledged);
      navigate('/medications');
    } catch (error: unknown) {
      setSaveError(error instanceof Error ? error.message : 'Could not save this medication.');
    } finally {
      setSaving(false);
    }
  }

 const reviewWarnings = supplyWarnings({
  remaining: Number(form.remaining),
  threshold: Number(form.refillThreshold),
  // Only for daily medications, since other schedules vary
  dosesPerDay: schedule.frequency === 'daily' ? Number(form.tabletsPerIntake) * form.intakeTimes.length : 0,
});

  return (
    <div>
      {/* Page title with a back button */}
      <div className="mb-6 flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('/medications')}
          aria-label="Back to medications"
          className="rounded-lg p-2 hover:bg-slate-100"
        >
          <ArrowLeft aria-hidden="true" />
        </button>
        <h1 className="text-2xl font-bold text-blue-900">Add Medication</h1>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        {/* Step indicator: numbered circles, finished steps show a check mark */}
        <ol className="mb-8 flex items-center gap-4" aria-label="Medication setup progress">
          {stepLabels.map((label, i) => {
            const number = i + 1;
            const active = number === step;
            const done = number < step;
            return (
              <li key={label} className="flex items-center gap-2" aria-current={active ? 'step' : undefined}>
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
                    active || done ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {done ? <Check size={16} /> : number}
                </span>
                <span className={`text-sm ${active ? 'font-semibold text-blue-700' : 'text-slate-500'}`}>
                  {label}
                </span>
                {number < stepLabels.length && <span className="mx-2 h-px w-10 bg-slate-300" />}
              </li>
            );
          })}
        </ol>

        {/* STEP 1: medication details */}
        {step === 1 && (
          <div className="grid gap-5 md:grid-cols-2">
            <div className="md:col-span-2">
              <Field label="Find the drug in our database (for interaction checks)" htmlFor="drugSearch">
                <DrugPicker value={drug} onChange={chooseDrug} />
              </Field>
            </div>

            <Field label="Medication name" htmlFor="name" required error={errors.name}>
              <input
                id="name"
                name="name"
                required
                maxLength={LIMITS.nameMax}
                autoComplete="off"
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? 'name-error' : undefined}
                className={inputClass}
                placeholder="e.g. Lisinopril"
                value={form.name}
                onChange={e => update('name', e.target.value)}
              />
            </Field>

            <Field label="Dosage" htmlFor="dosage" required error={errors.dosage}>
              <input
                id="dosage"
                name="dosage"
                required
                maxLength={30}
                autoComplete="off"
                aria-invalid={Boolean(errors.dosage)}
                aria-describedby={errors.dosage ? 'dosage-error' : undefined}
                className={inputClass}
                placeholder="e.g. 10 mg"
                value={form.dosage}
                onChange={e => update('dosage', e.target.value)}
              />
            </Field>

            <Field label="Disease / Condition" htmlFor="condition" required error={errors.condition}>
              <input
                id="condition"
                name="condition"
                required
                maxLength={LIMITS.conditionMax}
                autoComplete="off"
                aria-invalid={Boolean(errors.condition)}
                aria-describedby={errors.condition ? 'condition-error' : undefined}
                className={inputClass}
                placeholder="e.g. High Blood Pressure"
                value={form.condition}
                onChange={e => update('condition', e.target.value)}
              />
            </Field>

            <Field label="Quantity remaining" htmlFor="remaining" required error={errors.remaining}>
              <input
                id="remaining"
                name="remaining"
                type="number"
                min={0}
                max={LIMITS.quantityMax}
                step={1}
                inputMode="numeric"
                onKeyDown={blockNonDigitKeys}
                required
                aria-invalid={Boolean(errors.remaining)}
                aria-describedby={errors.remaining ? 'remaining-error' : undefined}
                className={inputClass}
                placeholder="e.g. 30 tablets"
                value={form.remaining}
                onChange={e => update('remaining', e.target.value)}
              />
            </Field>
          </div>
        )}

        {/* STEP 2: schedule details */}
        {step === 2 && (
          <div className="grid gap-5 md:grid-cols-2">
            <div className="md:col-span-2">
              <FrequencyPicker
                value={schedule}
                onChange={value => {
                  setSchedule(value);
                  setScheduleError('');
                }}
                error={scheduleError}
              />
            </div>

            <div>
              <Field label="Intake times (on each day it's taken)" htmlFor="newTime" required error={errors.intakeTimes}>
                <div className="flex gap-2">
                  <input
                    id="newTime"
                    name="newTime"
                    type="time"
                    aria-invalid={Boolean(errors.intakeTimes)}
                    aria-describedby={errors.intakeTimes ? 'newTime-error' : undefined}
                    className={inputClass}
                    value={newTime}
                    onChange={e => setNewTime(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={addTime}
                    className="rounded-lg bg-sky-100 px-4 font-semibold text-blue-800 hover:bg-sky-200"
                  >
                    Add
                  </button>
                </div>
              </Field>
              {/* Times added so far, each with an X button to remove it */}
              {form.intakeTimes.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {form.intakeTimes.map(t => (
                    <li key={t} className="flex items-center gap-1 rounded-full bg-sky-100 px-3 py-1 text-sm">
                      {t}
                      <button type="button" onClick={() => removeTime(t)} aria-label={`Remove ${t}`}>
                        <X size={14} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <Field label="Tablets per intake" htmlFor="tabletsPerIntake" required error={errors.tabletsPerIntake}>
              <input
                id="tabletsPerIntake"
                name="tabletsPerIntake"
                type="number"
                min={1}
                max={LIMITS.tabletsPerIntakeMax}
                step={1}
                inputMode="numeric"
                onKeyDown={blockNonDigitKeys}
                required
                aria-invalid={Boolean(errors.tabletsPerIntake)}
                aria-describedby={errors.tabletsPerIntake ? 'tabletsPerIntake-error' : undefined}
                className={inputClass}
                value={form.tabletsPerIntake}
                onChange={e => update('tabletsPerIntake', e.target.value)}
              />
            </Field>

            <Field
              label="Low-quantity alert threshold"
              htmlFor="refillThreshold"
              required
              error={errors.refillThreshold}
            >
              <select
                id="refillThreshold"
                name="refillThreshold"
                className={inputClass}
                value={form.refillThreshold}
                onChange={e => update('refillThreshold', e.target.value)}
              >
                <option value="">Select a threshold</option>
                {[3, 5, 7, 10, 14].map(n => (
                  <option key={n} value={n}>
                    Alert when below {n} tablets
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Notes (optional)" htmlFor="notes">
              <textarea
                id="notes"
                name="notes"
                rows={3}
                maxLength={LIMITS.notesMax}
                className={inputClass}
                placeholder="e.g. Take with food"
                value={form.notes}
                onChange={e => update('notes', e.target.value)}
              />
            </Field>
          </div>
        )}

        {/* STEP 3: review everything before saving */}
        {step === 3 && (
          <div>
            <h2 className="mb-4 text-lg font-semibold">Please review your medication</h2>
            <dl className="grid gap-x-8 gap-y-3 md:grid-cols-2">
              {[
                ['Medication name', form.name],
                ['Linked drug', drug ? drug.name : 'Not linked (not checked for interactions)'],
                ['Dosage', form.dosage],
                ['Condition', form.condition],
                ['Quantity remaining', `${form.remaining} tablets`],
                ['How often', `${describeFrequency(schedule)} (from ${schedule.startDate})`],
                ['Intake times', form.intakeTimes.join(', ')],
                ['Tablets per intake', form.tabletsPerIntake],
                ['Low-quantity alert below', `${form.refillThreshold} tablets`],
                ['Notes', form.notes || '—'],
              ].map(([term, value]) => (
                <div key={term} className="border-b border-slate-100 pb-2">
                  <dt className="text-sm text-slate-500">{term}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            {reviewWarnings.length > 0 && (
              <ul role="note" className="mt-4 list-disc space-y-1 rounded-lg bg-amber-50 p-3 pl-8 text-sm text-amber-900">
               {reviewWarnings.map(w => (
                 <li key={w}>{w}</li>
               ))}
             </ul>
           )}
            <div className="mt-6">
              {/* key: start fresh (and clear the tick box) if the linked drug changes */}
              <InteractionReview
                key={drug?.id ?? 'none'}
                drugId={drug?.id ?? null}
                onStatusChange={setInteractionStatus}
              />
            </div>
          </div>
        )}

        {saveError && <p role="alert" className="mt-4 text-sm text-red-700">{saveError}</p>}

        {/* Cancel / Back and Next / Save buttons */}
        <div className="mt-8 flex gap-4">
          <button
            type="button"
            onClick={step === 1 ? () => navigate('/medications') : back}
            className="flex-1 rounded-lg bg-sky-100 px-5 py-3 font-semibold text-blue-800 hover:bg-sky-200"
          >
            {step === 1 ? 'Cancel' : 'Back'}
          </button>
          {step < 3 ? (
            <button
              type="button"
              onClick={next}
              className="flex-1 rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700"
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              onClick={save}
              disabled={saving || !interactionStatus.ready || blockedByMajor}
              className="flex-1 rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save Medication'}
            </button>
          )}
        </div>

        {/* Disclaimer required by the project spec */}
        <p className="mt-4 flex items-center gap-2 text-sm text-slate-500">
          <Info size={16} /> Alerts are assistance only and are not medical advice or diagnosis.
        </p>
      </div>
    </div>
  );
}
