'use client';

import { useRef, useState } from 'react';
import { FlagIcon } from '@heroicons/react/24/outline';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';

type ReportTarget =
  | 'post'
  | 'chat_message'
  | 'user'
  | 'community'
  | 'audio_room';

const REASONS = [
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'hate_speech', label: 'Hate speech or discrimination' },
  { value: 'spam', label: 'Spam or scams' },
  { value: 'sexual_content', label: 'Sexual or inappropriate content' },
  { value: 'violence', label: 'Violence or threats' },
  { value: 'illegal_content', label: 'Illegal content' },
  { value: 'privacy', label: 'Privacy violation' },
  { value: 'underage_user', label: 'Underage user' },
  { value: 'other', label: 'Other' },
];

export default function ReportButton({
  targetType,
  targetId,
}: {
  targetType: ReportTarget;
  targetId: string;
}) {
  const supabase = createClientComponentClient();

  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  function openReport() {
    setReason('');
    setDetails('');
    setError('');
    setSuccess(false);

    dialogRef.current?.showModal();
  }

  async function submitReport(
    e: React.FormEvent
  ) {
    e.preventDefault();

    if (!reason || busy) return;

    setBusy(true);
    setError('');

    try {
      const { error } = await supabase
        .from('orbi_reports')
        .insert({
          target_type: targetType,
          target_id: targetId,
          reason,
          details: details.trim() || null,
        });

      if (error) {
        if (error.code === '23505') {
          setError(
            'You already have an unresolved report for this item.'
          );
          return;
        }

        if (error.message.includes('Report limit reached')) {
          setError(
            'You have reached the reporting limit. Please try again later or contact support.'
          );
          return;
        }

        throw error;
      }

      setSuccess(true);

    } catch {
      setError(
        'Unable to submit your report. Please try again or contact support.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openReport}
        className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-slate-500 transition hover:bg-red-50 hover:text-red-600"
      >
        <FlagIcon className="h-5 w-5" />
        Report
      </button>

      <dialog
        ref={dialogRef}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl backdrop:bg-black/50"
      >
        {success ? (
          <div className="space-y-4 text-center">

            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-2xl text-green-700">
              ✓
            </div>

            <h2 className="text-xl font-semibold">
              Report submitted
            </h2>

            <p className="text-sm text-slate-600">
              Thank you for bringing this to our attention.
              Your report has been submitted for review.
            </p>

            <button
              type="button"
              onClick={() =>
                dialogRef.current?.close()
              }
              className="w-full rounded-xl bg-[#6354E8] py-3 text-sm font-semibold text-white"
            >
              Done
            </button>

          </div>
        ) : (
          <form
            onSubmit={submitReport}
            className="space-y-4"
          >
            <div>
              <h2 className="text-xl font-semibold">
                Submit a report
              </h2>

              <p className="mt-2 text-sm text-slate-500">
                Help us understand what happened.
                Reports are confidential and will be
                reviewed by platform moderation.
              </p>
            </div>

            <div>
              <label
                htmlFor="report-reason"
                className="mb-2 block text-sm font-medium"
              >
                Reason
              </label>

              <select
                id="report-reason"
                value={reason}
                onChange={(e) =>
                  setReason(e.target.value)
                }
                required
                disabled={busy}
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm outline-none focus:border-[#6354E8]"
              >
                <option value="">
                  Select a reason
                </option>

                {REASONS.map((item) => (
                  <option
                    key={item.value}
                    value={item.value}
                  >
                    {item.label}
                  </option>
                ))}

              </select>
            </div>

            <div>
              <label
                htmlFor="report-details"
                className="mb-2 block text-sm font-medium"
              >
                Additional details (optional)
              </label>

              <textarea
                id="report-details"
                value={details}
                onChange={(e) =>
                  setDetails(e.target.value)
                }
                rows={4}
                maxLength={2000}
                disabled={busy}
                placeholder="Describe what happened..."
                className="w-full resize-none rounded-xl border border-slate-300 p-3 text-sm outline-none focus:border-[#6354E8]"
              />

              <p className="mt-1 text-right text-xs text-slate-400">
                {details.length}/2000
              </p>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  dialogRef.current?.close()
                }
                className="flex-1 rounded-xl border border-slate-300 py-3 text-sm font-medium"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={!reason || busy}
                className="flex-1 rounded-xl bg-[#6354E8] py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy
                  ? 'Submitting...'
                  : 'Submit report'}
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Alternatively, email{' '}
              <a
                href="mailto:orbiltd.support@gmail.com"
                className="break-all text-[#6354E8] underline"
              >
                orbiltd.support@gmail.com
              </a>
            </p>

          </form>
        )}
      </dialog>
    </>
  );
}