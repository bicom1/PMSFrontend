from pathlib import Path
import re

root = Path(__file__).resolve().parents[1] / 'src'
replacements = [
    ("Surgery Department", "Dental Department"),
    ("Surgery department", "Dental department"),
    ("Surgery form", "Dental form"),
    ("surgery form", "dental form"),
    ("Surgery cost", "Dental cost"),
    ("surgery cost", "dental cost"),
    ("Location of surgery", "Location of procedure"),
    ("location of surgery", "location of procedure"),
    ("Save surgery details", "Save dental details"),
    ("Surgery department details", "Dental department details"),
    ("surgery department details", "dental department details"),
    ("Skin and Surgery", "Skin and Dental"),
    ("Skin or Surgery", "Skin or Dental"),
    ("'Surgery'", "'Dental'"),
    ('"Surgery"', '"Dental"'),
    ("=== 'SURGERY'", "=== 'DENTAL'"),
    ("== 'SURGERY'", "== 'DENTAL'"),
    ("!== 'SURGERY'", "!== 'DENTAL'"),
    ("'SURGERY'", "'DENTAL'"),
    ("/surgery", "/dental"),
    ("departmentCode=\"SURGERY\"", "departmentCode=\"DENTAL\""),
    ("departmentCode === \"SURGERY\"", "departmentCode === \"DENTAL\""),
]

# Skip App.jsx already written; skip utils/departments mapping file content carefully
skip = {'utils/departments.js', 'App.jsx'}

for path in root.rglob('*.{jsx,js}'.replace('{jsx,js}', '')):
    pass

for path in list(root.rglob('*.jsx')) + list(root.rglob('*.js')):
    rel = path.relative_to(root).as_posix()
    if rel in skip:
        continue
    text = path.read_text(encoding='utf-8')
    original = text
    for old, new in replacements:
        text = text.replace(old, new)
    # Fix over-replacement of API surgery-details if any became dental-details - that's ok
    # Restore SURGERY_LOCATION master type key
    text = text.replace("'DENTAL_LOCATION'", "'SURGERY_LOCATION'")
    text = text.replace('"DENTAL_LOCATION"', '"SURGERY_LOCATION"')
    # Keep surgeryDetails API field names
    # Keep surgeryCost key
    if text != original:
        path.write_text(text, encoding='utf-8')
        print('updated', rel)

print('done')
