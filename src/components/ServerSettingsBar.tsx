import { useState, useEffect, type FormEvent } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, Check, Server } from 'lucide-react';
import { getEnvDefaultApiUrl, normalizeApiUrl } from '../utils/api';

interface ServerSettingsBarProps {
  apiUrl: string;
  isOverridden: boolean;
  isOpen: boolean;
  onToggleOpen: () => void;
  onSaveApiUrl: (nextUrl: string) => void;
  onResetApiUrl: () => void;
  disabled?: boolean;
}

export function ServerSettingsBar({
  apiUrl,
  isOverridden,
  isOpen,
  onToggleOpen,
  onSaveApiUrl,
  onResetApiUrl,
  disabled = false,
}: ServerSettingsBarProps) {
  const [draftUrl, setDraftUrl] = useState(apiUrl);
  const [savedFeedback, setSavedFeedback] = useState(false);

  useEffect(() => {
    setDraftUrl(apiUrl);
  }, [apiUrl]);

  const envDefault = getEnvDefaultApiUrl();
  const displayTarget = apiUrl || 'Same-origin relative (/api/...)';
  const normalizedDraft = normalizeApiUrl(draftUrl);
  const hasUnsavedChanges = normalizedDraft !== apiUrl;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSaveApiUrl(draftUrl);
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 2000);
  };

  const handleReset = () => {
    onResetApiUrl();
    setSavedFeedback(false);
  };

  return (
    <section
      aria-label="Server Settings"
      className="bg-[#141418] border border-white/[0.08] rounded-xl overflow-hidden"
    >
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-white/[0.02] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E59A3C]"
      >
        <div className="flex items-center gap-3 min-w-0">
          <Server className="w-4 h-4 text-[#E59A3C] shrink-0" aria-hidden="true" />
          <span className="text-sm font-semibold text-[#F4F4F6] whitespace-nowrap shrink-0">
            Server Settings
          </span>
          <span className="text-[#52525E] hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span
            className="text-xs font-mono text-[#A1A1AE] truncate hidden sm:inline"
            title={displayTarget}
          >
            {displayTarget}
          </span>
          {isOverridden && (
            <>
              <span className="text-[#52525E] hidden md:inline" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-[#E59A3C] whitespace-nowrap hidden md:inline">
                Saved override
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs font-medium text-[#A1A1AE] whitespace-nowrap shrink-0">
          <span>{isOpen ? 'Hide' : 'Configure URL'}</span>
          {isOpen ? (
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
        </div>
      </button>

      {isOpen && (
        <div className="border-t border-white/[0.07] px-5 py-5 bg-[#101014]">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="backend-api-url"
                className="block text-sm font-medium text-[#F4F4F6] mb-1.5"
              >
                Backend API URL
              </label>
              <p className="text-xs text-[#A1A1AE] mb-3 leading-relaxed">
                Paste your external FastAPI or Render deployment base URL (without a trailing slash).
                Overrides <code className="font-mono text-[#D4D4DC]">VITE_API_URL</code> and persists
                locally in your browser.
              </p>

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="backend-api-url"
                  type="url"
                  inputMode="url"
                  value={draftUrl}
                  onChange={(e) => setDraftUrl(e.target.value)}
                  disabled={disabled}
                  placeholder="https://your-audiostory-backend.onrender.com"
                  className="flex-1 min-w-0 h-11 px-3.5 rounded-lg bg-[#18181F] border border-white/[0.1] text-sm font-mono text-[#F4F4F6] placeholder:text-[#636370] focus:outline-none focus:border-[#E59A3C] focus:ring-1 focus:ring-[#E59A3C] disabled:opacity-50 transition-colors"
                />

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="submit"
                    disabled={disabled}
                    className="h-11 px-5 rounded-lg bg-[#E59A3C] hover:bg-[#EEAA54] text-[#0C0C0E] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101014] inline-flex items-center gap-2"
                  >
                    {savedFeedback ? (
                      <>
                        <Check className="w-4 h-4" aria-hidden="true" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <span>{hasUnsavedChanges ? 'Save URL' : 'Save'}</span>
                    )}
                  </button>

                  {isOverridden && (
                    <button
                      type="button"
                      onClick={handleReset}
                      disabled={disabled}
                      className="h-11 px-4 rounded-lg bg-[#1B1B22] hover:bg-[#23232C] border border-white/[0.09] text-[#D4D4DC] text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C] inline-flex items-center gap-1.5"
                      title={
                        envDefault
                          ? `Reset to VITE_API_URL (${envDefault})`
                          : 'Reset to default relative path'
                      }
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#7F7F8D]">
              <span>Active endpoints:</span>
              <code className="font-mono text-[#A1A1AE]">
                {normalizedDraft || ''}/api/create-job
              </code>
              <span aria-hidden="true">·</span>
              <code className="font-mono text-[#A1A1AE]">
                {normalizedDraft || ''}/api/status/&#123;job_id&#125;
              </code>
              <span aria-hidden="true">·</span>
              <code className="font-mono text-[#A1A1AE]">
                {normalizedDraft || ''}/api/download/&#123;job_id&#125;
              </code>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
