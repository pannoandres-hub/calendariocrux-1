import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { LegalModal, type LegalDocType } from './LegalModal';

interface WelcomeScreenProps {
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  errorMsg: string;
}

export function WelcomeScreen({
  onSignIn,
  signingIn,
  errorMsg,
}: WelcomeScreenProps) {
  const [legalDoc, setLegalDoc] = useState<LegalDocType>(null);

  return (
    <div className="min-h-screen bg-[#F6F7FB] flex flex-col">
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200/90 rounded-2xl p-10 text-center space-y-7 shadow-[0_12px_40px_-20px_rgba(15,23,42,0.12)]">
          {/* Clean geometric Crux color emblem */}
          <div className="flex items-center justify-center gap-1.5 mx-auto" aria-hidden="true">
            <span className="w-3 h-3 rounded-sm bg-indigo-600" />
            <span className="w-3 h-3 rounded-sm bg-emerald-500" />
            <span className="w-3 h-3 rounded-sm bg-amber-400" />
            <span className="w-3 h-3 rounded-sm bg-rose-500" />
          </div>

          <div className="space-y-3">
            <h1
              className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900"
              style={{ textWrap: 'balance' }}
            >
              Calendario Crux
            </h1>
            <p className="text-sm text-slate-500 leading-relaxed max-w-xs mx-auto">
              Tus calendarios privados y compartidos en vistas de calendario, tablero y lista.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg text-left">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={onSignIn}
            className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-xl transition-colors"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
              />
            </svg>
            <span>{signingIn ? 'Ingresando...' : 'Continuar con Google'}</span>
            <ArrowRight className="w-4 h-4 opacity-80" />
          </button>

          <div className="pt-2 flex items-center justify-center gap-3 text-xs text-slate-400">
            <span>Privado por usuario</span>
            <span aria-hidden="true">·</span>
            <span>Compartible por rol</span>
          </div>
        </div>
      </div>

      <footer className="py-5 px-6 text-center text-xs text-slate-500 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        <span>© {new Date().getFullYear()} Calendario Crux</span>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <button
          type="button"
          onClick={() => setLegalDoc('terms')}
          className="hover:text-indigo-600 transition-colors"
        >
          Términos y condiciones
        </button>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <button
          type="button"
          onClick={() => setLegalDoc('privacy')}
          className="hover:text-indigo-600 transition-colors"
        >
          Política de privacidad
        </button>
      </footer>

      <LegalModal docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </div>
  );
}
