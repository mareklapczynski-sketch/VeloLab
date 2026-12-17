import React from 'react';
import { Activity, Box, Calendar, Sliders } from 'lucide-react';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  onSignIn,
  isSigningIn,
  notice,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            VeloLab
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#funkcje" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Możliwości
            </a>
            <a href="#intervals" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Intervals.icu
            </a>
            <a href="#trex" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Moduł TREX 3D
            </a>
            <a href="#kalendarz" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Kalendarz
            </a>
          </nav>

          <button
            type="button"
            onClick={onSignIn}
            disabled={isSigningIn}
            className="px-4 py-2 text-sm font-medium bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0"
          >
            {isSigningIn ? 'Łączenie...' : 'Rozpocznij trening'}
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        <section className="max-w-7xl mx-auto px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
              <div className="space-y-5">
                <p className="text-sm font-medium text-orange-600">
                  Kolarstwo szosowe · Trenażer Smart · Taśmy TREX 3D
                </p>
                <h1 className="font-display text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1] [text-wrap:balance]">
                  Precyzyjne planowanie formy na trenażerze i w domu
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                  Zarządzaj własną bazą interwałów kolarskich, generuj spersonalizowany plan z
                  krótkiej ankiety, analizuj obciążenie z Intervals.icu, synchronizuj treningi z
                  Kalendarzem Google oraz ćwicz z modelem 3D taśm oporowych TREX.
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-slate-900">
                    Połącz konto Google i Kalendarz Google
                  </h2>
                  <p className="text-sm text-slate-600">
                    Logowanie zapisuje Twój profil FTP, bazę treningów na trenażer, plany i historię
                    TREX w chmurze oraz umożliwia automatyczną synchronizację z Kalendarzem Google.
                  </p>
                </div>

                {notice && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                    {notice}
                  </div>
                )}

                <div className="pt-1 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={isSigningIn}
                    className="gsi-material-button"
                  >
                    <div className="gsi-material-button-content-wrapper">
                      <div className="gsi-material-button-icon">
                        <svg
                          version="1.1"
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 48 48"
                          style={{ display: 'block' }}
                        >
                          <path
                            fill="#EA4335"
                            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                          />
                          <path
                            fill="#4285F4"
                            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                          />
                          <path
                            fill="#34A853"
                            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                          />
                        </svg>
                      </div>
                      <span>{isSigningIn ? 'Logowanie...' : 'Zaloguj się przez Google'}</span>
                    </div>
                  </button>
                  <span className="text-xs text-slate-500">
                    Dostęp do Kalendarza Google wyłącznie za Twoją zgodą
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 min-h-[340px]">
              <img
                src={`${import.meta.env.BASE_URL}src/assets/images/hero_cycling_studio_1797504621635.jpg`}
                alt="Kolarz szosowy na trenażerze direct-drive w minimalistycznym studiu treningowym"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent flex flex-col justify-end p-6">
                <p className="text-xs text-slate-300">
                  Ergonomia kolarska · Strefy Z1–Z7 · Eksport .ZWO i .ICS
                </p>
                <p className="mt-1 text-lg font-semibold text-white">
                  Pełna kontrola nad jednostkami ERG, TSS i treningiem uzupełniającym
                </p>
              </div>
            </div>
          </div>

          <div id="funkcje" className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
              <Sliders className="w-5 h-5 text-orange-600" />
              <h3 className="text-base font-semibold text-slate-900">Baza i edytor interwałów</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Gotowe bloki Sweet Spot, Over-Unders, VO2max oraz edytor mocy %FTP i kadencji z
                eksportem ZWO.
              </p>
            </div>

            <div id="kalendarz" className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
              <Calendar className="w-5 h-5 text-orange-600" />
              <h3 className="text-base font-semibold text-slate-900">Ankieta i Kalendarz Google</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Generator planu na podstawie wagi, FTP, formy i celu z automatyczną synchronizacją
                wydarzeń.
              </p>
            </div>

            <div id="intervals" className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
              <Activity className="w-5 h-5 text-orange-600" />
              <h3 className="text-base font-semibold text-slate-900">Analityka Intervals.icu</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Śledzenie CTL/ATL/TSB, tętna spoczynkowego i historii aktywności przez API lub
                import CSV.
              </p>
            </div>

            <div id="trex" className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
              <Box className="w-5 h-5 text-orange-600" />
              <h3 className="text-base font-semibold text-slate-900">Taśmy TREX w 3D + Wideo</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Interaktywny model 3D montażu kotwicy i techniki ruchu dla zestawu Neon Trex 4,6–22,8 kg.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
