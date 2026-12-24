import ClinicLogo from '../components/common/ClinicLogo.jsx';

export default function PublicIntakeLayout({ children }) {
  return (
    <div className="min-h-dvh w-full max-w-[100vw] overflow-x-hidden bg-slate-50">
      <header className="border-b border-slate-200 bg-ink-900 text-white">
        <div className="mx-auto flex w-full max-w-4xl items-center gap-3 px-3 py-3 sm:px-4 sm:py-4">
          <ClinicLogo className="h-12 w-12 shrink-0 sm:h-14 sm:w-14" />
          <div className="min-w-0">
            <p className="truncate text-xs font-bold uppercase tracking-[0.14em] text-teal-100">Enfield Royal Clinics</p>
            <h1 className="text-lg font-bold tracking-tight sm:text-xl">Patient registration</h1>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl px-3 py-4 sm:px-4 sm:py-6">{children}</main>
    </div>
  );
}
