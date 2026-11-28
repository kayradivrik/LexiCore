import React, { useState } from 'react';
import { Download, Share, Smartphone, X, CheckCircle2, PlusSquare } from 'lucide-react';
import type { PWAInstallState } from '../../hooks/usePWAInstall';

interface InstallBannerProps {
  pwa: PWAInstallState;
  compact?: boolean;
}

export const InstallBanner: React.FC<InstallBannerProps> = ({ pwa, compact = false }) => {
  const [dismissed, setDismissed] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  if (pwa.isInstalled) {
    if (compact) return null;
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
        <span>LexiCore cihazınıza uygulama olarak kurulu ve çevrimdışı hazır.</span>
      </div>
    );
  }

  if (dismissed && !compact) return null;

  const handleInstallClick = async () => {
    if (pwa.isInstallable) {
      setInstalling(true);
      try {
        await pwa.promptInstall();
      } finally {
        setInstalling(false);
      }
      return;
    }
    setShowIOSGuide(true);
  };

  if (compact) {
    if (!pwa.canShowInstallCTA) return null;
    return (
      <>
        <button
          type="button"
          onClick={handleInstallClick}
          disabled={installing}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF4D00] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#FF621F] active:scale-[0.98] disabled:opacity-60"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Uygulamayı Telefona Kur</span>
          <span className="sm:hidden">Kur</span>
        </button>
        {showIOSGuide && <IOSInstallModal onClose={() => setShowIOSGuide(false)} isIOS={pwa.isIOS} />}
      </>
    );
  }

  if (!pwa.canShowInstallCTA) return null;

  return (
    <>
      <div className="animate-slide-up relative flex flex-col gap-3 rounded-2xl border border-[#FF4D00]/35 bg-gradient-to-r from-[#FF4D00]/15 via-[#18181B] to-[#18181B] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 pr-6 sm:pr-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF4D00]/20 text-[#FF4D00]">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Uygulamayı Telefona Kur
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
              Mağaza gerekmeden ana ekranınıza ekleyin; tam ekran ve %100 çevrimdışı çalışır.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleInstallClick}
            disabled={installing}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#FF4D00] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#FF621F] active:scale-[0.98] sm:flex-none"
          >
            <Download className="h-4 w-4" />
            {installing ? 'Yükleniyor...' : 'Uygulamayı Telefona Kur'}
          </button>
          <button
            type="button"
            aria-label="Bildirimi kapat"
            onClick={() => setDismissed(true)}
            className="absolute right-2.5 top-2.5 rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200 sm:static"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showIOSGuide && <IOSInstallModal onClose={() => setShowIOSGuide(false)} isIOS={pwa.isIOS} />}
    </>
  );
};

interface IOSInstallModalProps {
  onClose: () => void;
  isIOS: boolean;
}

export const IOSInstallModal: React.FC<IOSInstallModalProps> = ({ onClose, isIOS }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        className="animate-slide-up w-full max-w-md rounded-2xl border border-[#27272A] bg-[#18181B] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF4D00]/20 text-[#FF4D00]">
              <Smartphone className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-white">Ana Ekrana Ekle</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-sm text-zinc-400">
          {isIOS
            ? 'iOS Safari üzerinde LexiCore’u tam ekran uygulama olarak kurmak için şu iki adımı izleyin:'
            : 'Tarayıcı menüsünden LexiCore’u cihazınıza kurarak çevrimdışı ve tam ekran kullanabilirsiniz:'}
        </p>

        <ol className="mt-4 space-y-3 text-sm text-zinc-200">
          <li className="flex items-start gap-3 rounded-xl border border-[#27272A] bg-[#09090B] p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FF4D00] font-mono text-xs font-bold text-white">
              1
            </span>
            <div className="flex-1">
              {isIOS ? (
                <span className="inline-flex flex-wrap items-center gap-1">
                  Alt bardaki <Share className="inline h-4 w-4 text-[#FF4D00]" />{' '}
                  <strong className="text-white">Paylaş</strong> simgesine dokunun.
                </span>
              ) : (
                <span>
                  Tarayıcının sağ üst menüsünü (<strong className="text-white">⋮</strong>) açın.
                </span>
              )}
            </div>
          </li>
          <li className="flex items-start gap-3 rounded-xl border border-[#27272A] bg-[#09090B] p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FF4D00] font-mono text-xs font-bold text-white">
              2
            </span>
            <div className="flex-1">
              <span className="inline-flex flex-wrap items-center gap-1">
                <PlusSquare className="inline h-4 w-4 text-[#FF4D00]" />{' '}
                <strong className="text-white">Ana Ekrana Ekle</strong> (veya Uygulamayı Yükle)
                seçeneğini onaylayın.
              </span>
            </div>
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-zinc-800 py-2.5 text-sm font-semibold text-white transition hover:bg-zinc-700"
        >
          Anladım
        </button>
      </div>
    </div>
  );
};
