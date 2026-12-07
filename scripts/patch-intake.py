from pathlib import Path

p = Path(__file__).resolve().parents[1] / 'src' / 'features' / 'intake' / 'IntakeForm.jsx'
text = p.read_text(encoding='utf-8')

# imports
if "import PageSkeleton" not in text:
    text = text.replace(
        "import { Button, Field, Modal, PageHeader, Spinner, TextArea, TextInput, useToast } from '../../components/common/ui.jsx';",
        "import { Button, Field, Modal, PageHeader, TextArea, TextInput, useToast } from '../../components/common/ui.jsx';\n"
        "import PageSkeleton from '../../components/common/PageSkeleton.jsx';\n"
        "import { departmentLabel, isDentalDepartment, normalizeDepartmentCode } from '../../utils/departments.js';",
    )

text = text.replace(
    "export default function IntakeForm({ departmentCode }) {",
    "export default function IntakeForm({ departmentCode: rawDepartmentCode, publicMode = false }) {\n"
    "  const departmentCode = normalizeDepartmentCode(rawDepartmentCode);",
)

# load effect - replace SURGERY checks and public bundle path
text = text.replace("departmentCode === 'SURGERY'", "isDentalDepartment(departmentCode)")

old_load_start = """        const [departments, policyBody, fieldBody, occupationBody, nationalityBody, cityBody, referralBody] = await Promise.all([
          cached(['departments', 'active'], '/departments', { active: 'true' }),
          cached(['policy', 'current', departmentCode], '/policy/current', { departmentCode }),
          api.get('/form-fields', { departmentCode, active: 'true' }),
          cached(['master-data', 'OCCUPATION'], '/master-data', { type: 'OCCUPATION', active: 'true' }),
          cached(['master-data', 'NATIONALITY'], '/master-data', { type: 'NATIONALITY', active: 'true' }),
          cached(['master-data', 'CITY'], '/master-data', { type: 'CITY', active: 'true' }),
          cached(['master-data', 'REFERRAL_SOURCE'], '/master-data', { type: 'REFERRAL_SOURCE', active: 'true' }),
        ]);
        const department = departments.data.find((item) => item.code === departmentCode);
        if (!department) throw new Error('Department was not found');
        const departmentId = String(department._id || department.id);
        const [doctorBody, procedureBody, surgeryLists] = await Promise.all([
          api.get('/directory/doctors', { departmentCode, limit: '100' }),
          cached(['procedures', departmentCode], '/procedures', { departmentCode, active: 'true' }),
          isDentalDepartment(departmentCode)
            ? Promise.all(['ANESTHESIA_TYPE', 'DIET', 'BLOOD_TEST_STATUS', 'SURGERY_LOCATION', 'MRI_STATUS'].map((type) => cached(['master-data', type], '/master-data', { type, active: 'true' })))
            : Promise.resolve([]),
        ]);
        if (!active) return;
        let doctorList = (doctorBody.data || []).filter((doctor) => (doctor.departments || []).some((item) => String(item.id || item._id) === departmentId || item.code === departmentCode));
        if (!doctorList.length) {
          const allDoctors = await api.get('/directory/doctors', { limit: '100' });
          doctorList = (allDoctors.data || []).filter((doctor) => (doctor.departments || []).some((item) => String(item.id || item._id) === departmentId || item.code === departmentCode));
        }
        const surgery = {};
        if (isDentalDepartment(departmentCode)) {
          ['anesthesia', 'diet', 'blood', 'location', 'mri'].forEach((key, index) => { surgery[key] = surgeryLists[index].data; });
        }
        setFormFields(fieldBody.data || []);
        setCatalog({
          occupations: occupationBody.data,
          nationalities: nationalityBody.data,
          cities: cityBody.data,
          referrals: referralBody.data,
          surgery,
          GENDER: genders,
          WEIGHT: weights,
          HEIGHT: heights,
          FOLLOW_UP: followUpOptions,
          NATIONALITY: nationalityBody.data,
          OCCUPATION: occupationBody.data,
          CITY: cityBody.data,
          REFERRAL_SOURCE: referralBody.data,
          ANESTHESIA_TYPE: surgery.anesthesia || [],
          DIET: surgery.diet || [],
          BLOOD_TEST_STATUS: surgery.blood || [],
          SURGERY_LOCATION: surgery.location || [],
          MRI_STATUS: surgery.mri || [],
        });
        setDoctors(doctorList);
        setProcedures(procedureBody.data);
        setPolicy(policyBody.data);
        const pakistan = nationalityBody.data.find((item) => item.value === 'pakistan');
        if (pakistan) setValue('nationality', pakistan.value);"""

new_load = """        if (publicMode) {
          const bundle = await api.get(`/public/intake/${departmentCode}`);
          if (!active) return;
          const data = bundle.data;
          setFormFields(data.formFields || []);
          setPolicy(data.policy);
          setDoctors(data.doctors || []);
          setProcedures(data.procedures || []);
          const catalogData = data.catalog || {};
          setCatalog({
            occupations: catalogData.occupations || [],
            nationalities: catalogData.nationalities || [],
            cities: catalogData.cities || [],
            referrals: catalogData.referrals || [],
            GENDER: genders,
            WEIGHT: weights,
            HEIGHT: heights,
            FOLLOW_UP: followUpOptions,
            NATIONALITY: catalogData.nationalities || [],
            OCCUPATION: catalogData.occupations || [],
            CITY: catalogData.cities || [],
            REFERRAL_SOURCE: catalogData.referrals || [],
            ANESTHESIA_TYPE: catalogData.ANESTHESIA_TYPE || [],
            DIET: catalogData.DIET || [],
            BLOOD_TEST_STATUS: catalogData.BLOOD_TEST_STATUS || [],
            SURGERY_LOCATION: catalogData.SURGERY_LOCATION || [],
            MRI_STATUS: catalogData.MRI_STATUS || [],
          });
          const pakistan = (catalogData.nationalities || []).find((item) => item.value === 'pakistan');
          if (pakistan) setValue('nationality', pakistan.value);
        } else {
        const [departments, policyBody, fieldBody, occupationBody, nationalityBody, cityBody, referralBody] = await Promise.all([
          cached(['departments', 'active'], '/departments', { active: 'true' }),
          cached(['policy', 'current', departmentCode], '/policy/current', { departmentCode }),
          api.get('/form-fields', { departmentCode, active: 'true' }),
          cached(['master-data', 'OCCUPATION'], '/master-data', { type: 'OCCUPATION', active: 'true' }),
          cached(['master-data', 'NATIONALITY'], '/master-data', { type: 'NATIONALITY', active: 'true' }),
          cached(['master-data', 'CITY'], '/master-data', { type: 'CITY', active: 'true' }),
          cached(['master-data', 'REFERRAL_SOURCE'], '/master-data', { type: 'REFERRAL_SOURCE', active: 'true' }),
        ]);
        const department = departments.data.find((item) => item.code === departmentCode || (departmentCode === 'DENTAL' && item.code === 'SURGERY'));
        if (!department) throw new Error('Department was not found');
        const departmentId = String(department._id || department.id);
        const [doctorBody, procedureBody, surgeryLists] = await Promise.all([
          api.get('/directory/doctors', { departmentCode, limit: '100' }),
          cached(['procedures', departmentCode], '/procedures', { departmentCode, active: 'true' }),
          isDentalDepartment(departmentCode)
            ? Promise.all(['ANESTHESIA_TYPE', 'DIET', 'BLOOD_TEST_STATUS', 'SURGERY_LOCATION', 'MRI_STATUS'].map((type) => cached(['master-data', type], '/master-data', { type, active: 'true' })))
            : Promise.resolve([]),
        ]);
        if (!active) return;
        let doctorList = (doctorBody.data || []).filter((doctor) => (doctor.departments || []).some((item) => String(item.id || item._id) === departmentId || item.code === departmentCode || item.code === 'SURGERY'));
        if (!doctorList.length) {
          const allDoctors = await api.get('/directory/doctors', { limit: '100' });
          doctorList = (allDoctors.data || []).filter((doctor) => (doctor.departments || []).some((item) => String(item.id || item._id) === departmentId || item.code === departmentCode || item.code === 'SURGERY'));
        }
        const surgery = {};
        if (isDentalDepartment(departmentCode)) {
          ['anesthesia', 'diet', 'blood', 'location', 'mri'].forEach((key, index) => { surgery[key] = surgeryLists[index].data; });
        }
        setFormFields(fieldBody.data || []);
        setCatalog({
          occupations: occupationBody.data,
          nationalities: nationalityBody.data,
          cities: cityBody.data,
          referrals: referralBody.data,
          surgery,
          GENDER: genders,
          WEIGHT: weights,
          HEIGHT: heights,
          FOLLOW_UP: followUpOptions,
          NATIONALITY: nationalityBody.data,
          OCCUPATION: occupationBody.data,
          CITY: cityBody.data,
          REFERRAL_SOURCE: referralBody.data,
          ANESTHESIA_TYPE: surgery.anesthesia || [],
          DIET: surgery.diet || [],
          BLOOD_TEST_STATUS: surgery.blood || [],
          SURGERY_LOCATION: surgery.location || [],
          MRI_STATUS: surgery.mri || [],
        });
        setDoctors(doctorList);
        setProcedures(procedureBody.data);
        setPolicy(policyBody.data);
        const pakistan = nationalityBody.data.find((item) => item.value === 'pakistan');
        if (pakistan) setValue('nationality', pakistan.value);
        }"""

# First apply SURGERY replacement then try load replace - the old_load_start assumed already replaced
# Re-read after first replacement - better do simpler targeted replacements

text = text.replace("api.post('/patients/identify'", "api.post(publicMode ? '/public/intake/identify' : '/patients/identify'")
text = text.replace("api.post('/submissions', payload)", "api.post(publicMode ? '/public/intake' : '/submissions', payload)")
text = text.replace("api.post('/submissions', retry)", "api.post(publicMode ? '/public/intake' : '/submissions', retry)")

text = text.replace(
    "const chooser = location.pathname.startsWith('/admin/')\n        ? '/admin/patients/new'\n        : '/manager/patients/new';",
    "const chooser = publicMode\n        ? `/q/${departmentCode === 'SKIN' ? 'skin' : 'dental'}`\n        : location.pathname.startsWith('/admin/')\n        ? '/admin/patients/new'\n        : location.pathname.startsWith('/reception/')\n          ? '/reception/patients/new'\n          : '/manager/patients/new';",
)

text = text.replace(
    "const chooser = location.pathname.startsWith('/admin/')\n            ? '/admin/patients/new'\n            : '/manager/patients/new';",
    "const chooser = publicMode\n            ? `/q/${departmentCode === 'SKIN' ? 'skin' : 'dental'}`\n            : location.pathname.startsWith('/admin/')\n            ? '/admin/patients/new'\n            : location.pathname.startsWith('/reception/')\n              ? '/reception/patients/new'\n              : '/manager/patients/new';",
)

text = text.replace(
    "if (loading) return <Spinner label=\"Loading form\" />;",
    "if (loading) {\n    return (\n      <div className=\"space-y-5\">\n        <PageHeader title={`${departmentLabel(departmentCode)} department form`} text=\"Preparing the live form fields…\" />\n        <PageSkeleton rows={3} />\n      </div>\n    );\n  }",
)

text = text.replace(
    "title={departmentCode === 'SKIN' ? 'Skin department form' : 'Surgery department form'}",
    "title={`${departmentLabel(departmentCode)} department form`}",
)

text = text.replace(
    "The patient has acknowledged this policy. The manager identity and time will be stored.",
    "The patient has acknowledged this policy.",
)

# dependency array for load effect
text = text.replace(
    "}, [departmentCode, queryClient, setValue, toast]);",
    "}, [departmentCode, publicMode, queryClient, setValue, toast]);",
)

# Insert publicMode load branch - find unique marker after try {
marker = "try {\n        const cached = (key, url, params) => queryClient.fetchQuery({"
if marker in text and "if (publicMode)" not in text:
    insert = """try {
        if (publicMode) {
          const bundle = await api.get(`/public/intake/${departmentCode}`);
          if (!active) return;
          const data = bundle.data;
          setFormFields(data.formFields || []);
          setPolicy(data.policy);
          setDoctors(data.doctors || []);
          setProcedures(data.procedures || []);
          const catalogData = data.catalog || {};
          setCatalog({
            occupations: catalogData.occupations || [],
            nationalities: catalogData.nationalities || [],
            cities: catalogData.cities || [],
            referrals: catalogData.referrals || [],
            GENDER: genders,
            WEIGHT: weights,
            HEIGHT: heights,
            FOLLOW_UP: followUpOptions,
            NATIONALITY: catalogData.nationalities || [],
            OCCUPATION: catalogData.occupations || [],
            CITY: catalogData.cities || [],
            REFERRAL_SOURCE: catalogData.referrals || [],
            ANESTHESIA_TYPE: catalogData.ANESTHESIA_TYPE || [],
            DIET: catalogData.DIET || [],
            BLOOD_TEST_STATUS: catalogData.BLOOD_TEST_STATUS || [],
            SURGERY_LOCATION: catalogData.SURGERY_LOCATION || [],
            MRI_STATUS: catalogData.MRI_STATUS || [],
          });
          const pakistan = (catalogData.nationalities || []).find((item) => item.value === 'pakistan');
          if (pakistan) setValue('nationality', pakistan.value);
        } else {
        const cached = (key, url, params) => queryClient.fetchQuery({"""
    text = text.replace(marker, insert, 1)
    # close else before catch
    text = text.replace(
        "        if (pakistan) setValue('nationality', pakistan.value);\n      } catch (error) {",
        "        if (pakistan) setValue('nationality', pakistan.value);\n        }\n      } catch (error) {",
        1,
    )

p.write_text(text, encoding='utf-8')
print('intake patched', 'publicMode' in text, 'isDentalDepartment' in text)
