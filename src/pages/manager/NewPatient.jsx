import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ScanFace, Smile } from 'lucide-react';
import { PageHeader } from '../../components/common/ui.jsx';
import { prefetchIntake } from '../../services/query.js';

export default function NewPatient({ base = '/manager/patients/new' }) {
  useEffect(() => {
    import('../../features/intake/IntakeForm.jsx');
    prefetchIntake('SKIN');
    prefetchIntake('DENTAL');
  }, []);

  return (
    <div>
      <PageHeader title="New patient form" text="Choose the department. Each form is separate." />
      <div className="grid gap-4 md:grid-cols-2">
        <Link
          to={`${base}/skin`}
          onMouseEnter={() => { import('../../features/intake/IntakeForm.jsx'); prefetchIntake('SKIN'); }}
          onFocus={() => { import('../../features/intake/IntakeForm.jsx'); prefetchIntake('SKIN'); }}
          className="card flex gap-4 p-6 transition duration-200 hover:border-brand-600 hover:bg-teal-50/40"
        >
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-brand-700"><ScanFace size={28} /></span>
          <span>
            <p className="text-sm font-bold uppercase tracking-wide text-teal-700">SKN</p>
            <h2 className="mt-1 text-3xl font-bold text-ink-900">Skin Department</h2>
            <p className="mt-2 text-base text-slate-600">Register a skin visit. The patient ID uses the SKN series.</p>
          </span>
        </Link>
        <Link
          to={`${base}/dental`}
          onMouseEnter={() => { import('../../features/intake/IntakeForm.jsx'); prefetchIntake('DENTAL'); }}
          onFocus={() => { import('../../features/intake/IntakeForm.jsx'); prefetchIntake('DENTAL'); }}
          className="card flex gap-4 p-6 transition duration-200 hover:border-brand-600 hover:bg-teal-50/40"
        >
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-brand-700"><Smile size={28} /></span>
          <span>
            <p className="text-sm font-bold uppercase tracking-wide text-teal-700">DNT</p>
            <h2 className="mt-1 text-3xl font-bold text-ink-900">Dental Department</h2>
            <p className="mt-2 text-base text-slate-600">Register a dental visit. The patient ID uses the DNT series.</p>
          </span>
        </Link>
      </div>
    </div>
  );
}
