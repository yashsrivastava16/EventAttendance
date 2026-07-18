import React from 'react';
import { Users, CheckCircle2, UserX, Percent } from 'lucide-react';
import { Stats } from '../types';

interface StatsDashboardProps {
  stats: Stats | undefined;
  isLoading: boolean;
}

export default function StatsDashboard({ stats, isLoading }: StatsDashboardProps) {
  const total = stats?.total ?? 0;
  const checkedIn = stats?.checked_in ?? 0;
  const pending = total - checkedIn;
  const percentage = stats?.percentage ?? 0;

  return (
    <div id="stats-dashboard-grid" className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      {/* Total Card */}
      <div className="glass-panel p-5 rounded-2xl shadow-lg shadow-black/5 flex items-center justify-between">
        <div>
          <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400">Total Guest List</span>
          <h3 className="text-2xl font-mono font-bold text-white mt-1">
            {isLoading ? "---" : total}
          </h3>
        </div>
        <div className="p-3 bg-white/5 border border-white/10 text-slate-300 rounded-xl">
          <Users size={20} />
        </div>
      </div>

      {/* Checked In Card */}
      <div className="glass-panel p-5 rounded-2xl shadow-lg shadow-black/5 flex items-center justify-between">
        <div>
          <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400">Checked In</span>
          <h3 className="text-2xl font-mono font-bold text-indigo-400 mt-1">
            {isLoading ? "---" : checkedIn}
            {!isLoading && <span className="text-xs font-normal text-slate-500 font-sans ml-1">/ {total}</span>}
          </h3>
        </div>
        <div className="p-3 bg-white/5 border border-white/10 text-indigo-400 rounded-xl">
          <CheckCircle2 size={20} />
        </div>
      </div>

      {/* Pending Card */}
      <div className="glass-panel p-5 rounded-2xl shadow-lg shadow-black/5 flex items-center justify-between">
        <div>
          <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400">Remaining</span>
          <h3 className="text-2xl font-mono font-bold text-amber-400 mt-1">
            {isLoading ? "---" : pending}
          </h3>
        </div>
        <div className="p-3 bg-white/5 border border-white/10 text-amber-400 rounded-xl">
          <UserX size={20} />
        </div>
      </div>

      {/* Attendance Progress Card */}
      <div className="glass-panel p-5 rounded-2xl shadow-lg shadow-black/5 flex flex-col justify-between">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400">Check-in Rate</span>
          <span className="text-sm font-mono font-bold text-green-400">
            {isLoading ? "---" : `${percentage}%`}
          </span>
        </div>
        <div className="w-full bg-white/5 h-2.5 rounded-full overflow-hidden mt-2 border border-white/5">
          <div
            className="bg-gradient-to-r from-indigo-500 to-emerald-400 h-full rounded-full transition-all duration-500 shadow-xs"
            style={{ width: `${percentage}%` }}
          />
        </div>
      </div>
    </div>
  );
}
