import React, { useState, useRef } from 'react';
import { Upload, FileSpreadsheet, Check, AlertTriangle, X, ChevronDown, ChevronUp } from 'lucide-react';
import { UploadResponse } from '../types';

interface CSVImporterProps {
  adminSecretKey: string;
  onImportSuccess: () => void;
}

export default function CSVImporter({ adminSecretKey, onImportSuccess }: CSVImporterProps) {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [result, setResult] = useState<UploadResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.name.endsWith('.csv')) {
        setFile(droppedFile);
        setErrorMsg(null);
        setResult(null);
      } else {
        setErrorMsg("Please upload a valid .csv file.");
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      if (selectedFile.name.endsWith('.csv')) {
        setFile(selectedFile);
        setErrorMsg(null);
        setResult(null);
      } else {
        setErrorMsg("Please upload a valid .csv file.");
      }
    }
  };

  const onButtonClick = () => {
    fileInputRef.current?.click();
  };

  const handleUpload = async () => {
    if (!file) return;

    setIsUploading(true);
    setErrorMsg(null);
    setResult(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch("/api/upload", {
        method: "POST",
        headers: {
          "Authorization": adminSecretKey,
        },
        body: formData,
      });

      const contentType = response.headers.get("content-type") || "";
      if (response.ok) {
        if (contentType.includes("application/json")) {
          const data = await response.json();
          setResult(data);
          onImportSuccess();
          setFile(null);
        } else {
          setErrorMsg("Server uploaded successfully but returned an unexpected response format.");
        }
      } else {
        if (contentType.includes("application/json")) {
          const data = await response.json();
          setErrorMsg(data.error || "An error occurred during file upload.");
        } else {
          const text = await response.text().catch(() => "");
          if (response.status === 413) {
            setErrorMsg("File is too large to upload. Please upload a smaller CSV file.");
          } else if (response.status === 403 || response.status === 401) {
            setErrorMsg("Unauthorized: Invalid administrative key. Please double check the Door Staff Authentication Key.");
          } else {
            setErrorMsg(`Server error (${response.status}): ${text.substring(0, 80) || "Check connection or admin key."}`);
          }
        }
      }
    } catch (err: any) {
      console.error("Upload error:", err);
      setErrorMsg("Failed to connect to the server. Check your connection or administrative authorization key.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div id="csv-importer-container" className="glass-panel rounded-2xl shadow-lg shadow-black/5 mb-6 overflow-hidden">
      {/* Header Panel */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-5 py-4 flex items-center justify-between hover:bg-white/5 transition-colors cursor-pointer text-left"
      >
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 bg-white/10 text-indigo-300 rounded-lg border border-white/10">
            <FileSpreadsheet size={18} />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">Bulk Guest List Import</h2>
            <p className="text-xs text-slate-400">Upload CSV files to populate your guest list instantly</p>
          </div>
        </div>
        <div className="text-slate-400">
          {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </div>
      </button>

      {isOpen && (
        <div className="p-5 border-t border-white/10 bg-white/[0.01]">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Left side: Upload Area */}
            <div className="lg:col-span-2">
              <div
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                className={`relative border-2 border-dashed rounded-xl p-6 text-center transition-all ${
                  dragActive ? "border-indigo-500 bg-white/10" : "border-white/10 hover:border-white/20"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <div className="flex flex-col items-center justify-center">
                  <div className="p-3 bg-white/5 border border-white/10 rounded-full text-indigo-300 mb-3">
                    <Upload size={22} />
                  </div>
                  <p className="text-xs font-semibold text-slate-200">
                    {file ? file.name : "Drag & drop your guest list CSV file here"}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1 mb-3">
                    {file ? `${(file.size / 1024).toFixed(1)} KB` : "Supports any CSV file with headers mapping to Name, Email, and Ticket ID"}
                  </p>

                  <div className="flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={onButtonClick}
                      className="text-xs font-medium px-3.5 py-1.5 bg-white/5 border border-white/10 text-slate-300 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      Browse Files
                    </button>

                    {file && (
                      <button
                        type="button"
                        onClick={handleUpload}
                        disabled={isUploading}
                        className="text-xs font-medium px-4 py-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-500 transition-colors disabled:opacity-50 cursor-pointer shadow-md shadow-indigo-600/10"
                      >
                        {isUploading ? "Uploading..." : "Import List"}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div className="mt-3 p-3 bg-red-500/10 border border-red-500/20 text-red-300 rounded-lg text-xs flex items-start gap-2">
                  <AlertTriangle className="shrink-0 mt-0.5 text-red-400" size={14} />
                  <div>
                    <span className="font-semibold text-red-200">Upload failed: </span>
                    {errorMsg}
                  </div>
                </div>
              )}
            </div>

            {/* Right side: CSV format hints & instructions */}
            <div className="bg-white/5 border border-white/10 rounded-xl p-4 text-xs text-slate-300">
              <h3 className="font-semibold text-white mb-2">CSV Column Mapping Guide</h3>
              <p className="mb-3 leading-relaxed text-slate-400">
                The importer auto-detects header labels. Ensure your CSV has these column concepts:
              </p>
              <ul className="space-y-1.5 list-disc pl-4 mb-4 text-slate-400">
                <li><span className="font-medium text-white">Name</span>: e.g. "Name", "Full Name", "Guest"</li>
                <li><span className="font-medium text-white">Email</span>: e.g. "Email", "Mail"</li>
                <li><span className="font-medium text-white">Ticket ID</span>: e.g. "Ticket ID", "Ticket", "Code"</li>
              </ul>
              <div className="border-t border-white/10 pt-3">
                <span className="font-semibold text-white block mb-1">Example Row:</span>
                <code className="block bg-slate-950 border border-white/10 p-1.5 rounded-sm font-mono text-[10px] text-indigo-300 overflow-x-auto select-all">
                  Name,Email,Ticket ID<br/>
                  John Doe,john@test.com,TKT-10042
                </code>
              </div>
            </div>

          </div>

          {/* Results Summary Section */}
          {result && (
            <div className="mt-5 p-4 border border-emerald-500/20 bg-emerald-500/5 rounded-xl">
              <div className="flex items-center gap-2 mb-3">
                <div className="p-1 bg-emerald-500/20 text-emerald-400 rounded-full border border-emerald-500/30">
                  <Check size={16} />
                </div>
                <h3 className="text-xs font-semibold text-emerald-400">CSV Import Summary</h3>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-3">
                <div className="bg-white/5 p-2.5 rounded-lg border border-white/10">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Added Guests</span>
                  <span className="block text-lg font-mono font-bold text-emerald-400 mt-0.5">{result.added}</span>
                </div>
                <div className="bg-white/5 p-2.5 rounded-lg border border-white/10">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Duplicates Skipped</span>
                  <span className="block text-lg font-mono font-bold text-amber-400 mt-0.5">{result.duplicates}</span>
                </div>
                <div className="bg-white/5 p-2.5 rounded-lg border border-white/10 col-span-2 sm:col-span-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Errors Found</span>
                  <span className={`block text-lg font-mono font-bold mt-0.5 ${result.errors.length > 0 ? "text-red-400" : "text-slate-400"}`}>
                    {result.errors.length}
                  </span>
                </div>
              </div>

              {result.errors.length > 0 && (
                <div className="border-t border-white/10 pt-3 mt-3">
                  <span className="text-xs font-semibold text-slate-200 block mb-1.5">Parsing Details & Errors:</span>
                  <div className="max-h-24 overflow-y-auto bg-slate-950 border border-white/10 rounded-lg p-2 font-mono text-[10px] text-red-400 space-y-1">
                    {result.errors.map((err, idx) => (
                      <div key={idx} className="flex gap-1">
                        <span>•</span>
                        <span>{err}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

        </div>
      )}
    </div>
  );
}
