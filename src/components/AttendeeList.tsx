import React, { useState } from 'react';
import { Search, CheckCircle, RefreshCw, XCircle, FileDown, ToggleLeft, ToggleRight, AlertCircle, Sparkles } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Attendee, Stats } from '../types';

interface AttendeeListProps {
  adminSecretKey: string;
}

export default function AttendeeList({ adminSecretKey }: AttendeeListProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'present' | 'pending'>('all');
  const [hideCheckedIn, setHideCheckedIn] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Fetch attendees list
  const { data: attendees = [], isLoading, error, refetch, isFetching } = useQuery<Attendee[]>({
    queryKey: ['attendees', search, filterStatus],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      // If we are filtering using the status toggle, pass it
      if (filterStatus !== 'all') {
        params.append('status', filterStatus);
      }
      
      const res = await fetch(`/api/attendees?${params.toString()}`);
      if (!res.ok) {
        throw new Error('Failed to load guest list');
      }
      return res.json();
    },
    // Auto-poll the list and stats every 5 seconds as specified in real-time dashboard requirement
    refetchInterval: 5000,
  });

  // Toggle check-in mutation with Optimistic UI updates
  const checkInMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'present' | 'pending' }) => {
      const res = await fetch(`/api/check-in/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': adminSecretKey,
        },
        body: JSON.stringify({ status }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Unauthorized or server error');
      }
      return res.json();
    },
    // On mutate, perform optimistic update
    onMutate: async ({ id, status }) => {
      setErrorMessage(null);
      // Cancel any outgoing refetches so they don't overwrite our optimistic update
      await queryClient.cancelQueries({ queryKey: ['attendees'] });
      await queryClient.cancelQueries({ queryKey: ['stats'] });

      // Snapshot previous values
      const previousAttendees = queryClient.getQueryData<Attendee[]>(['attendees', search, filterStatus]);
      const previousStats = queryClient.getQueryData<Stats>(['stats']);

      // Optimistically update the attendees query data
      if (previousAttendees) {
        queryClient.setQueryData<Attendee[]>(
          ['attendees', search, filterStatus],
          previousAttendees.map((a) =>
            a.id === id
              ? { ...a, status, checked_in_at: status === 'present' ? new Date().toISOString() : null }
              : a
          )
        );
      }

      // Optimistically update the stats counts
      if (previousStats) {
        const diff = status === 'present' ? 1 : -1;
        const newCheckedIn = Math.max(0, previousStats.checked_in + diff);
        const newPercentage = previousStats.total > 0 ? Number(((newCheckedIn / previousStats.total) * 100).toFixed(1)) : 0;
        
        queryClient.setQueryData<Stats>(['stats'], {
          ...previousStats,
          checked_in: newCheckedIn,
          percentage: newPercentage,
        });
      }

      // Return context with rollback snapshots
      return { previousAttendees, previousStats };
    },
    // If mutation fails, rollback
    onError: (err, variables, context) => {
      console.error('Check-in error, rolling back:', err);
      setErrorMessage(err.message || 'Check-in failed. Please ensure your authentication key is valid.');
      
      if (context?.previousAttendees) {
        queryClient.setQueryData(['attendees', search, filterStatus], context.previousAttendees);
      }
      if (context?.previousStats) {
        queryClient.setQueryData(['stats'], context.previousStats);
      }
    },
    // Always refetch or invalidate after success or error to sync with server
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['attendees'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
    },
  });

  const handleToggleCheckIn = (id: string, currentStatus: 'present' | 'pending') => {
    const nextStatus = currentStatus === 'present' ? 'pending' : 'present';
    checkInMutation.mutate({ id, status: nextStatus });
  };

  // Client-side filter to hide already checked-in attendees if specified
  const displayedAttendees = hideCheckedIn
    ? attendees.filter((a) => a.status === 'pending')
    : attendees;

  const handleExport = () => {
    // Navigate directly to export route for file download
    window.location.href = '/api/export';
  };

  return (
    <div id="attendee-section" className="glass-panel rounded-2xl shadow-lg p-6">
      
      {/* Search and Action Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        
        {/* Search */}
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-3.5 text-slate-400" size={16} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search attendees by name, email, or ticket ID..."
            className="w-full text-xs pl-10 pr-12 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-slate-400 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 focus:bg-white/10 transition-all"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-3 top-3.5 text-slate-400 hover:text-white transition-colors text-xs font-semibold"
            >
              Clear
            </button>
          )}
        </div>

        {/* Filters and Exports */}
        <div className="flex flex-wrap items-center gap-2">
          
          {/* Status Tabs */}
          <div className="flex bg-white/5 p-0.5 rounded-xl border border-white/10">
            <button
              onClick={() => setFilterStatus('all')}
              className={`text-xs px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                filterStatus === 'all' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/10' : 'text-slate-400 hover:text-white'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setFilterStatus('present')}
              className={`text-xs px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                filterStatus === 'present' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/10' : 'text-slate-400 hover:text-indigo-300'
              }`}
            >
              Checked In
            </button>
            <button
              onClick={() => setFilterStatus('pending')}
              className={`text-xs px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                filterStatus === 'pending' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/10' : 'text-slate-400 hover:text-amber-300'
              }`}
            >
              Pending
            </button>
          </div>

          {/* Hide Checked In Toggle */}
          <button
            onClick={() => setHideCheckedIn(!hideCheckedIn)}
            className="flex items-center gap-1.5 bg-white/5 border border-white/10 text-slate-300 px-3.5 py-2 rounded-xl hover:bg-white/10 transition-colors cursor-pointer text-xs font-semibold"
          >
            {hideCheckedIn ? <ToggleRight className="text-indigo-400" size={18} /> : <ToggleLeft className="text-slate-400" size={18} />}
            <span>Hide Checked-in</span>
          </button>

          {/* Download CSV Export */}
          <button
            onClick={handleExport}
            className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-xl transition-all cursor-pointer text-xs font-semibold active:scale-95 shrink-0 shadow-lg shadow-indigo-600/20"
            title="Download CSV export"
          >
            <FileDown size={14} />
            <span>Export CSV</span>
          </button>

          {/* Manual Refresh */}
          <button
            onClick={() => refetch()}
            className="p-2 border border-white/10 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Refresh list"
          >
            <RefreshCw size={14} className={isFetching ? "animate-spin text-slate-400" : ""} />
          </button>
        </div>
      </div>

      {/* Error notification bar */}
      {errorMessage && (
        <div className="mb-4 p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <AlertCircle size={14} className="text-rose-400" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)} className="text-rose-400 hover:text-white text-xs font-bold font-mono px-1">
            ✕
          </button>
        </div>
      )}

      {/* Table & List View */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
          <RefreshCw size={24} className="animate-spin mb-2 text-indigo-400" />
          <span className="text-xs font-medium">Syncing real-time guest list...</span>
        </div>
      ) : displayedAttendees.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-white/10 rounded-2xl bg-white/[0.01]">
          <p className="text-xs font-medium text-slate-400">No attendees match your filter parameters.</p>
          <p className="text-[11px] text-slate-500 mt-1">Try refining your search query or upload a new guest list above.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/10">
          {/* Mobile Layout (Cards) */}
          <div className="block lg:hidden space-y-3 p-1">
            {displayedAttendees.map((attendee) => {
              const isCheckedIn = attendee.status === 'present';
              return (
                <div
                  key={attendee.id}
                  className={`p-4 rounded-xl border transition-all ${
                    isCheckedIn ? 'border-indigo-500/20 bg-indigo-500/5' : 'border-white/5 bg-white/5 shadow-xs'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-white">{attendee.name}</h4>
                      <p className="text-xs text-slate-400 font-mono mt-0.5">{attendee.email}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="px-2 py-0.5 font-mono text-[10px] font-semibold bg-white/5 text-slate-300 border border-white/10 rounded-sm">
                          {attendee.ticket_id}
                        </span>
                        {isCheckedIn && (
                          <span className="text-[10px] text-slate-400 font-mono">
                            Checked in: {new Date(attendee.checked_in_at!).toLocaleTimeString()}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => handleToggleCheckIn(attendee.id, attendee.status)}
                      className={`min-h-[44px] min-w-[100px] flex flex-col items-center justify-center rounded-lg border text-xs font-bold px-3 transition-all active:scale-95 cursor-pointer uppercase tracking-wider ${
                        isCheckedIn
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-red-500/20 hover:text-red-300'
                          : 'bg-indigo-600 text-white border-indigo-700 hover:bg-indigo-500 shadow-lg shadow-indigo-600/15'
                      }`}
                    >
                      <span>{isCheckedIn ? "Undo" : "Check In"}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Layout (Table) */}
          <table className="hidden lg:table w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-[11px] uppercase tracking-widest text-slate-400 font-bold bg-white/5">
                <th className="py-4 px-6 font-semibold">Attendee Info</th>
                <th className="py-4 px-6 font-semibold">Ticket ID</th>
                <th className="py-4 px-6 font-semibold">Check-in Status</th>
                <th className="py-4 px-6 font-semibold">Timestamp</th>
                <th className="py-4 px-6 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {displayedAttendees.map((attendee) => {
                const isCheckedIn = attendee.status === 'present';
                return (
                  <tr
                    key={attendee.id}
                    className={`group hover:bg-white/5 transition-colors ${
                      isCheckedIn ? "bg-indigo-500/5" : ""
                    }`}
                  >
                    <td className="py-4 px-6">
                      <span className="block text-xs font-semibold text-white">{attendee.name}</span>
                      <span className="block text-[10px] text-slate-400 font-mono mt-0.5">{attendee.email}</span>
                    </td>
                    <td className="py-4 px-6">
                      <span className="font-mono text-xs font-semibold text-slate-300 bg-white/5 border border-white/10 px-2 py-0.5 rounded-md">
                        {attendee.ticket_id}
                      </span>
                    </td>
                    <td className="py-4 px-6">
                      {isCheckedIn ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
                          <CheckCircle size={14} className="text-emerald-400" />
                          Checked In
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs text-amber-400 font-medium">
                          <span className="w-1.5 h-1.5 bg-amber-400 rounded-full animate-pulse" />
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-6 font-mono text-xs text-slate-400">
                      {attendee.checked_in_at
                        ? new Date(attendee.checked_in_at).toLocaleTimeString()
                        : "—"}
                    </td>
                    <td className="py-4 px-6 text-right">
                      {isCheckedIn ? (
                        <button
                          onClick={() => handleToggleCheckIn(attendee.id, attendee.status)}
                          className="px-4 py-2 rounded-lg bg-green-500/20 text-green-400 border border-green-500/30 text-xs font-bold hover:bg-red-500/20 hover:text-red-300 hover:border-red-500/30 transition-all cursor-pointer uppercase tracking-wider"
                          title="Click to undo check-in"
                        >
                          Undo Check-in
                        </button>
                      ) : (
                        <button
                          onClick={() => handleToggleCheckIn(attendee.id, attendee.status)}
                          className="px-4 py-2 rounded-lg bg-white/10 text-white border border-white/20 text-xs font-bold hover:bg-indigo-600 hover:border-indigo-500 transition-all cursor-pointer uppercase tracking-wider"
                        >
                          Check In
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Footer statistics reminder */}
      {!isLoading && displayedAttendees.length > 0 && (
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-4 border-t border-white/5 pt-3">
          <Sparkles size={12} className="text-indigo-400 animate-pulse" />
          <span>Real-time door listing is active. Auto-polls guest records every 5 seconds.</span>
        </div>
      )}

    </div>
  );
}
