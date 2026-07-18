import React, { useState, useEffect } from 'react';
import { Key, ShieldAlert, CheckCircle, Eye, EyeOff } from 'lucide-react';

interface AdminConfigProps {
  onKeyChange: (newKey: string) => void;
}

export default function AdminConfig({ onKeyChange }: AdminConfigProps) {
  const [key, setKey] = useState<string>('');
  const [showKey, setShowKey] = useState<boolean>(false);
  const [isSaved, setIsSaved] = useState<boolean>(false);

  useEffect(() => {
    // Load existing key or initialize with the standard default key for quick demo/dev
    const savedKey = localStorage.getItem('admin_secret_key');
    const initialKey = savedKey || 'MY_ADMIN_SECRET_KEY';
    setKey(initialKey);
    onKeyChange(initialKey);
    if (!savedKey) {
      localStorage.setItem('admin_secret_key', initialKey);
    }
  }, [onKeyChange]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('admin_secret_key', key);
    onKeyChange(key);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2500);
  };

  return (
    <div id="admin-config-card" className="glass-panel rounded-2xl p-5 mb-6 transition-all shadow-lg shadow-black/5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-white/10 text-indigo-300 rounded-lg">
              <Key size={18} />
            </div>
            <h2 className="text-sm font-semibold text-white">Door Staff Authentication</h2>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Required for all POST (uploads) and PATCH (check-ins) API transactions.
          </p>
        </div>

        <form onSubmit={handleSave} className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <input
              type={showKey ? 'text' : 'password'}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="Enter ADMIN_SECRET_KEY"
              className="w-full text-xs font-mono px-3 py-2 border border-white/10 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-500 bg-white/5 text-white placeholder-slate-500"
              required
            />
            <button
              type="button"
              onClick={() => setShowKey(!showKey)}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white transition-colors"
              title={showKey ? "Hide Secret" : "Show Secret"}
            >
              {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          
          <button
            type="submit"
            className="text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-lg active:scale-95 transition-all shrink-0 cursor-pointer shadow-lg shadow-indigo-600/20"
          >
            Save Key
          </button>
        </form>
      </div>

      {isSaved && (
        <div className="flex items-center gap-1.5 mt-3 text-xs text-emerald-400">
          <CheckCircle size={14} />
          <span>Security key updated and stored in local cache.</span>
        </div>
      )}
    </div>
  );
}
