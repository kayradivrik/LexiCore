import React from 'react';
import { AlertTriangle, Download, RefreshCw } from 'lucide-react';
import { exportBackupJSON, getLocalDateKey } from '../../db/db';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Beklenmeyen bir uygulama hatası oluştu.',
    };
  }

  handleEmergencyExport = async () => {
    try {
      const backup = await exportBackupJSON();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lexicore-emergency-backup-${getLocalDateKey()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Ignore if IndexedDB itself is unavailable
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090B] p-6 text-zinc-100">
        <div className="w-full max-w-md rounded-3xl border border-[#27272A] bg-[#18181B] p-6 text-center shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/30">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-extrabold text-white">Bir Şeyler Ters Gitti</h1>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Verileriniz cihaz içi IndexedDB alanında güvende. Uygulamayı yenileyebilir veya
            acil durum yedeğinizi indirebilirsiniz.
          </p>
          <pre className="mt-3 max-h-24 overflow-auto rounded-xl border border-[#27272A] bg-[#09090B] p-2.5 text-left font-mono text-[11px] text-rose-300">
            {this.state.errorMessage}
          </pre>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#FF4D00] py-2.5 text-xs font-bold text-white transition hover:bg-[#FF621F]"
            >
              <RefreshCw className="h-4 w-4" />
              Yenile
            </button>
            <button
              type="button"
              onClick={this.handleEmergencyExport}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#27272A] bg-[#09090B] py-2.5 text-xs font-bold text-zinc-200 transition hover:border-zinc-500"
            >
              <Download className="h-4 w-4 text-[#FF4D00]" />
              Acil JSON Yedek
            </button>
          </div>
        </div>
      </div>
    );
  }
}
