'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';

import {
  ShieldCheckIcon,
  FlagIcon,
  ArrowPathIcon,
  ArrowTopRightOnSquareIcon,
} from '@heroicons/react/24/outline';

type ReportStatus =
  | 'pending'
  | 'in_review'
  | 'resolved'
  | 'dismissed';

type Report = {
  id: string;
  reporter_id: string | null;
  target_type: string;
  target_id: string;
  reason: string;
  details: string | null;
  status: ReportStatus;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  resolution_notes: string | null;
};

const STATUS_STYLES: Record<ReportStatus, string> = {
  pending: 'bg-amber-100 text-amber-700',
  in_review: 'bg-blue-100 text-blue-700',
  resolved: 'bg-green-100 text-green-700',
  dismissed: 'bg-slate-100 text-slate-600',
};

function formatLabel(value: string) {
  return value.replace(/_/g, ' ').replace(
    /^\w/,
    (letter) => letter.toUpperCase()
  );
}

function ReportCard({
  report,
  onReview,
}: {
  report: Report;
  onReview: (
    report: Report,
    status: ReportStatus,
    notes: string
  ) => Promise<void>;
}) {
  const [notes, setNotes] = useState(
    report.resolution_notes ?? ''
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const closed =
    report.status === 'resolved' ||
    report.status === 'dismissed';

  async function updateStatus(status: ReportStatus) {
    if (busy) return;

    if (
      (status === 'resolved' ||
        status === 'dismissed') &&
      !notes.trim()
    ) {
      setError(
        'Please enter a reason for your decision.'
      );
      return;
    }

    setBusy(true);
    setError('');

    try {
      await onReview(report, status, notes);
    } catch (e: unknown) {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to update this report.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

      <div className="flex flex-wrap items-center justify-between gap-3">

        <div className="flex items-center gap-3">
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_STYLES[report.status]}`}
          >
            {formatLabel(report.status)}
          </span>

          <span className="text-xs text-slate-500">
            {formatLabel(report.target_type)} report
          </span>
        </div>

        <span className="text-xs text-slate-500">
          {new Date(report.created_at).toLocaleString(
            'en-GB'
          )}
        </span>

      </div>

      <h2 className="mt-4 text-xl font-semibold text-slate-900">
        {formatLabel(report.reason)}
      </h2>

      <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-600">
        {report.details ||
          'No additional details provided.'}
      </p>

      <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-4 text-xs text-slate-500">

        <p className="break-all">
          Report ID: {report.id}
        </p>

        <p className="break-all">
          Reporter: {report.reporter_id ?? 'Deleted account'}
        </p>

        <p className="break-all">
          Target ID: {report.target_id}
        </p>

      </div>

      {report.target_type === 'post' && (
        <Link
          href={`/post/${report.target_id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-[#6354E8] hover:underline"
        >
          View reported discussion

          <ArrowTopRightOnSquareIcon
            className="h-4 w-4"
          />
        </Link>
      )}

      {!closed ? (
        <div className="mt-5 border-t border-slate-100 pt-5">

          <label className="mb-2 block text-sm font-medium text-slate-700">
            Moderation notes
          </label>

          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            maxLength={2000}
            disabled={busy}
            placeholder="Record your findings and decision..."
            className="w-full rounded-xl border border-slate-300 p-3 text-sm outline-none focus:border-[#6354E8]"
          />

          {error && (
            <p
              role="alert"
              className="mt-2 text-sm text-red-600"
            >
              {error}
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-3">

            {report.status === 'pending' && (
              <button
                disabled={busy}
                onClick={() =>
                  updateStatus('in_review')
                }
                className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-medium text-blue-700 disabled:opacity-50"
              >
                Start review
              </button>
            )}

            <button
              disabled={busy}
              onClick={() =>
                updateStatus('resolved')
              }
              className="rounded-xl bg-[#6354E8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#5143CE] disabled:opacity-50"
            >
              Resolve
            </button>

            <button
              disabled={busy}
              onClick={() =>
                updateStatus('dismissed')
              }
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 disabled:opacity-50"
            >
              Dismiss
            </button>

          </div>

        </div>
      ) : (
        <div className="mt-5 rounded-xl bg-slate-50 p-4">

          <h3 className="text-sm font-semibold text-slate-700">
            Review outcome
          </h3>

          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-600">
            {report.resolution_notes || 'No notes.'}
          </p>

          {report.reviewed_at && (
            <p className="mt-3 text-xs text-slate-500">
              Reviewed on{' '}
              {new Date(
                report.reviewed_at
              ).toLocaleString('en-GB')}
            </p>
          )}

        </div>
      )}

    </article>
  );
}

export default function ModerationPage() {
  const supabase = createClientComponentClient();

  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [authorised, setAuthorised] = useState(false);
  const [error, setError] = useState('');

  const [filter, setFilter] = useState<
    'open' | 'all' | ReportStatus
  >('open');

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setAuthorised(false);
        setReports([]);
        return;
      }

      // Check the database-controlled reviewer permission.
      const {
        data: reviewer,
        error: reviewerError,
      } = await supabase
        .from('orbi_report_reviewers')
        .select('user_id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (reviewerError) throw reviewerError;

      if (!reviewer) {
        setAuthorised(false);
        setReports([]);
        return;
      }

      setAuthorised(true);

      let query = supabase
        .from('orbi_reports')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);

      if (filter === 'open') {
        query = query.in('status', [
          'pending',
          'in_review',
        ]);
      } else if (filter !== 'all') {
        query = query.eq('status', filter);
      }

      const { data, error: reportsError } =
        await query;

      if (reportsError) throw reportsError;

      setReports((data ?? []) as Report[]);

    } catch {
      setReports([]);
      setError('Unable to load moderation reports.');
    } finally {
      setLoading(false);
    }
  }, [supabase, filter]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  async function reviewReport(
    report: Report,
    status: ReportStatus,
    notes: string
  ) {
    const { error } = await supabase.rpc(
      'orbi_review_report',
      {
        p_report_id: report.id,
        p_expected_status: report.status,
        p_new_status: status,
        p_notes: notes.trim(),
      }
    );

    if (error) {
      throw new Error(error.message);
    }

    await loadReports();
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl rounded-2xl border border-slate-200 bg-white p-8">
        Loading moderation centre...
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-5xl rounded-2xl border border-red-200 bg-red-50 p-8 text-red-700"
      >
        {error}

        <button
          onClick={loadReports}
          className="ml-3 font-semibold underline"
        >
          Try again
        </button>
      </div>
    );
  }

  if (!authorised) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-10 text-center">

        <ShieldCheckIcon className="mx-auto mb-4 h-12 w-12 text-slate-400" />

        <h1 className="text-2xl font-bold">
          Access restricted
        </h1>

        <p className="mt-3 text-sm text-slate-500">
          This area is only available to authorised
          platform reviewers.
        </p>

        <Link
          href="/home"
          className="mt-6 inline-block rounded-xl bg-[#6354E8] px-5 py-3 text-sm font-medium text-white"
        >
          Return to Home
        </Link>

      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">

        <div className="flex items-center gap-4">

          <div className="rounded-2xl bg-[#EEEBFF] p-3">
            <ShieldCheckIcon className="h-8 w-8 text-[#6354E8]" />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-slate-900 md:text-3xl">
              Moderation centre
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Review and manage platform-wide reports.
            </p>
          </div>

        </div>

        <button
          onClick={loadReports}
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium"
        >
          <ArrowPathIcon className="h-5 w-5" />
          Refresh
        </button>

      </div>

      {/* Report filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">

        <div className="flex items-center gap-4">

          <FlagIcon className="h-5 w-5 text-[#6354E8]" />

          <span className="font-semibold">
            Reports
          </span>

        </div>

        <select
          value={filter}
          onChange={(e) =>
            setFilter(
              e.target.value as typeof filter
            )
          }
          className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm"
        >
          <option value="open">Open reports</option>
          <option value="pending">Pending</option>
          <option value="in_review">In review</option>
          <option value="resolved">Resolved</option>
          <option value="dismissed">Dismissed</option>
          <option value="all">All reports</option>
        </select>

      </div>

      <p className="text-xs text-slate-500">
        Showing up to 100 most recent matching reports.
      </p>

      {/* Reports */}
      {reports.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">

          <ShieldCheckIcon className="mx-auto mb-4 h-12 w-12 text-slate-300" />

          <h2 className="font-semibold">
            No matching reports
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            Reports matching this filter will appear here.
          </p>

        </div>
      ) : (
        <div className="space-y-5">
          {reports.map((report) => (
            <ReportCard
              key={report.id}
              report={report}
              onReview={reviewReport}
            />
          ))}
        </div>
      )}

    </div>
  );
}