import React, { useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { CheckCircle2, ShieldCheck, Heart, Sparkles, ClipboardCheck } from 'lucide-react';
import AdminConfig from './components/AdminConfig';
import StatsDashboard from './components/StatsDashboard';
import CSVImporter from './components/CSVImporter';
import AttendeeList from './components/AttendeeList';
import { Stats } from './types';

// Create TanStack Query Client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function AttendanceAppContent() {
  const [adminSecretKey, setAdminSecretKey] = useState<string>('MY_ADMIN_SECRET_KEY');

  // Real-Time Stats Query (Auto-poll stats every 5 seconds)
  const { data: stats, isLoading, refetch: refetchStats } = useQuery<Stats>({
    queryKey: ['stats'],
    queryFn: async () => {
      const res = await fetch('/api/stats');
      if (!res.ok) {
        throw new Error('Failed to load stats');
      }
      return res.json();
    },
    refetchInterval: 5000,
  });

  const handleRefreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['stats'] });
    queryClient.invalidateQueries({ queryKey: ['attendees'] });
  };

  return (
    <div className="min-h-screen bg-frosted-radial text-slate-100 flex flex-col font-sans selection:bg-indigo-600 selection:text-white">
      {/* Top Professional Header */}
      <header className="glass-header sticky top-0 z-50 shadow-lg shadow-black/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-lg shadow-indigo-600/30 flex items-center justify-center">
              <ClipboardCheck size={20} />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white flex items-center gap-1.5">
                Event Attendance System
                <span className="text-[10px] bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-1.5 py-0.5 rounded-full font-semibold">
                  MVP Active
                </span>
              </h1>
              <p className="text-[10px] text-slate-400 font-medium">Door staff & check-in terminal</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Live Sync Status */}
            <div className="flex items-center gap-1.5 text-[11px] text-slate-300 bg-white/5 border border-white/10 px-3 py-1.5 rounded-lg backdrop-blur-sm">
              <span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-ping" />
              <span className="font-medium">Live Terminal Synced</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Admin Authentication Banner */}
        <AdminConfig onKeyChange={setAdminSecretKey} />

        {/* Real-time Statistics Grid */}
        <StatsDashboard stats={stats} isLoading={isLoading} />

        {/* Bulk Upload Dropzone (Collapsible) */}
        <CSVImporter adminSecretKey={adminSecretKey} onImportSuccess={handleRefreshAll} />

        {/* Guest Check-in List & Toolbar */}
        <AttendeeList adminSecretKey={adminSecretKey} />

      </main>

      {/* Footer */}
      <footer className="glass-footer py-6 mt-12 text-center text-xs text-slate-400 font-medium shadow-inner">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">Powered by</span>
            <span className="font-bold text-slate-300 bg-white/5 border border-white/10 px-2 py-0.5 rounded-md">Vite & SQLite</span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <span>Admin Key Protected</span>
            <ShieldCheck size={14} className="text-indigo-400" />
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AttendanceAppContent />
    </QueryClientProvider>
  );
}
