import ClinicLogo from '../components/common/ClinicLogo.jsx';

export default function PublicIntakeLayout({ children }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-ink-900 text-white">
        <div className="mx-auto flex w-full max-w-4xl items-center gap-3 px-4 py-4">
          <ClinicLogo className="h-14 w-14" />
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-teal-100">Enfield Royal Clinics</p>
            <h1 className="text-xl font-bold tracking-tight">Patient registration</h1>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl px-4 py-6">{children}</main>
    </div>
  );
}
