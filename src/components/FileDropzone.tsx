import { useRef, useState, type DragEvent, type ChangeEvent, type KeyboardEvent } from 'react';
import { BookOpen, Music, Upload, X, FileCheck2 } from 'lucide-react';
import { formatFileSize } from '../utils/api';

interface FileDropzoneProps {
  id: string;
  label: string;
  kind: 'book' | 'bgm';
  accept: string;
  allowedExtensions: readonly string[];
  formatHint: string;
  file: File | null;
  onFileSelect: (file: File | null) => void;
  disabled?: boolean;
}

export function FileDropzone({
  id,
  label,
  kind,
  accept,
  allowedExtensions,
  formatHint,
  file,
  onFileSelect,
  disabled = false,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const validateAndPick = (candidate: File | null | undefined) => {
    if (!candidate) return;
    const lowerName = candidate.name.toLowerCase();
    const isValid = allowedExtensions.some((ext) => lowerName.endsWith(ext));

    if (!isValid) {
      setFileError(`Unsupported format. Please select ${formatHint}.`);
      return;
    }

    setFileError(null);
    onFileSelect(candidate);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    validateAndPick(selected);
    // Allow re-selecting the same file after clearing
    e.target.value = '';
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!disabled) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    const dropped = e.dataTransfer.files?.[0];
    validateAndPick(dropped);
  };

  const openPicker = () => {
    if (!disabled) {
      inputRef.current?.click();
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openPicker();
    }
  };

  const Icon = kind === 'book' ? BookOpen : Music;

  return (
    <div className="flex flex-col">
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <label htmlFor={id} className="text-sm font-medium text-[#F4F4F6]">
          {label}
        </label>
        <span className="text-xs font-mono text-[#7F7F8D]">{formatHint}</span>
      </div>

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={accept}
        onChange={handleInputChange}
        disabled={disabled}
        className="sr-only"
      />

      {file ? (
        <div className="flex items-center justify-between gap-3 min-h-[104px] px-4 py-3.5 rounded-lg bg-[#1A1A21] border border-[#E59A3C]/40 transition-colors">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-md bg-[#E59A3C]/12 border border-[#E59A3C]/25 flex items-center justify-center shrink-0 mt-0.5">
              <FileCheck2 className="w-4 h-4 text-[#E59A3C]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p
                className="text-sm font-medium text-[#F4F4F6] truncate"
                title={file.name}
              >
                {file.name}
              </p>
              <div className="flex items-center gap-2 mt-1 text-xs text-[#A1A1AE]">
                <span className="font-mono tabular-nums">{formatFileSize(file.size)}</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={openPicker}
                  disabled={disabled}
                  className="text-[#E59A3C] hover:text-[#F0AD54] font-medium transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:underline"
                >
                  Replace
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setFileError(null);
              onFileSelect(null);
            }}
            disabled={disabled}
            aria-label={`Remove ${label}`}
            className="w-9 h-9 rounded-md flex items-center justify-center text-[#A1A1AE] hover:text-[#F4F4F6] hover:bg-white/[0.06] transition-colors shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          onClick={openPicker}
          onKeyDown={handleKeyDown}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          aria-disabled={disabled}
          className={`group flex flex-col items-center justify-center text-center min-h-[104px] px-4 py-4 rounded-lg border border-dashed transition-colors ${
            disabled
              ? 'opacity-50 cursor-not-allowed bg-[#16161C] border-white/[0.08]'
              : isDragging
                ? 'cursor-pointer bg-[#E59A3C]/10 border-[#E59A3C]'
                : 'cursor-pointer bg-[#18181F] border-white/[0.14] hover:border-[#E59A3C]/60 hover:bg-[#1C1C24]'
          } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C]`}
        >
          <div className="flex items-center gap-2 text-[#D4D4DC] group-hover:text-[#F4F4F6] transition-colors">
            <Icon className="w-4 h-4 text-[#E59A3C]" aria-hidden="true" />
            <span className="text-sm font-medium">
              {isDragging ? 'Drop file here' : 'Drop file or click to browse'}
            </span>
            <Upload className="w-3.5 h-3.5 text-[#7F7F8D]" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-xs text-[#7F7F8D]">
            {kind === 'book'
              ? 'Manuscript text, ebook, or JSON chapters'
              : 'Ambient score or background music track'}
          </p>
        </div>
      )}

      {fileError && (
        <p role="alert" className="mt-2 text-xs text-[#F87171]">
          {fileError}
        </p>
      )}
    </div>
  );
}
