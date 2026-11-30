// SYNTHETIC DATA ONLY. No real patients, staff or hospital records.
// Setting: a fictional 8-bed district-hospital ICU, day shift 07:00–19:00.
import type { CareData, Nurse, Patient, Task } from '../domain/types';

export const SHIFT_DATE = '2026-11-30';
const t = (hhmm: string) => `${SHIFT_DATE}T${hhmm}:00`;

const vit = (at: string, hr: number, sbp: number, spo2: number, rr: number, temp: number) => ({
  at: t(at),
  hr,
  sbp,
  spo2,
  rr,
  temp,
});

export function seedNurses(): Nurse[] {
  return [
    { id: 'N1', name: 'Asha Verma', initials: 'AV', role: 'staff', shift: 'day', experienceYears: 6, skills: ['ventilator', 'vasoactive', 'senior'], status: 'busy', location: 'B1', interruptionsLastHour: 3 },
    { id: 'N2', name: 'Ravi Kumar', initials: 'RK', role: 'staff', shift: 'day', experienceYears: 3, skills: ['ventilator'], status: 'available', location: 'station', interruptionsLastHour: 1 },
    { id: 'N3', name: 'Meena Das', initials: 'MD', role: 'staff', shift: 'day', experienceYears: 0.8, skills: [], status: 'busy', location: 'B5', interruptionsLastHour: 2 },
    { id: 'N4', name: 'Sunita Rao', initials: 'SR', role: 'charge', shift: 'day', experienceYears: 12, skills: ['ventilator', 'vasoactive', 'senior', 'dialysis'], status: 'available', location: 'station', interruptionsLastHour: 2 },
  ];
}

export function seedIncomingNurses(): Nurse[] {
  return [
    { id: 'N5', name: 'Kavita Behera', initials: 'KB', role: 'staff', shift: 'night', experienceYears: 8, skills: ['ventilator', 'vasoactive', 'senior'], status: 'available', location: 'station', interruptionsLastHour: 0 },
    { id: 'N6', name: 'Arjun Patnaik', initials: 'AP', role: 'staff', shift: 'night', experienceYears: 2, skills: ['ventilator'], status: 'available', location: 'station', interruptionsLastHour: 0 },
    { id: 'N7', name: 'Priya Nayak', initials: 'PN', role: 'staff', shift: 'night', experienceYears: 5, skills: ['ventilator', 'dialysis'], status: 'available', location: 'station', interruptionsLastHour: 0 },
    { id: 'N8', name: 'Deepak Sahu', initials: 'DS', role: 'charge', shift: 'night', experienceYears: 15, skills: ['ventilator', 'vasoactive', 'senior', 'dialysis'], status: 'available', location: 'station', interruptionsLastHour: 0 },
  ];
}

export function seedPatients(): Patient[] {
  return [
    {
      id: 'P1', bed: 'B1', label: 'Patient A', ageBand: '60–69', sex: 'M', problem: 'Septic shock (abdominal source)',
      acuity: 4, trend: 'worsening', monitoring: 'continuous', ivLines: 4, vasoactive: true, ventilated: true,
      medsDueThisShift: 9, highAlertMeds: true, mobility: 'full', behaviour: 'calm', isolation: false, familyNeeds: false,
      language: 'Odia', allergies: ['Penicillin'], requiredSkills: ['ventilator', 'vasoactive'], assignedNurseId: 'N1', assignedSince: t('07:00'),
      baseline: 'Independent at home; no known heart disease.', background: 'Day 2 in ICU after laparotomy. Intubated in theatre.',
      vitals: [vit('08:00', 104, 98, 95, 18, 38.4), vit('12:00', 112, 92, 94, 18, 38.1), vit('16:00', 121, 86, 93, 20, 38.6)],
      admittedAt: '2026-11-29T22:10:00', status: 'active',
    },
    {
      id: 'P2', bed: 'B2', label: 'Patient B', ageBand: '50–59', sex: 'F', problem: 'Acute kidney injury',
      acuity: 3, trend: 'stable', monitoring: 'q1h', ivLines: 2, vasoactive: false, ventilated: false,
      medsDueThisShift: 6, highAlertMeds: true, mobility: 'assist', behaviour: 'calm', isolation: false, familyNeeds: false,
      language: 'Hindi', allergies: [], requiredSkills: [], assignedNurseId: 'N1', assignedSince: t('07:00'),
      baseline: 'Type 2 diabetes, usually walks with a stick.', background: 'Admitted 2 days ago; urine output low overnight.',
      vitals: [vit('08:00', 88, 132, 97, 16, 36.9), vit('12:00', 90, 128, 97, 17, 37.0), vit('16:00', 92, 130, 96, 17, 37.1)],
      admittedAt: '2026-11-28T11:40:00', status: 'active',
    },
    {
      id: 'P3', bed: 'B3', label: 'Patient C', ageBand: '30–39', sex: 'M', problem: 'Post-operative observation',
      acuity: 1, trend: 'improving', monitoring: 'q4h', ivLines: 1, vasoactive: false, ventilated: false,
      medsDueThisShift: 3, highAlertMeds: false, mobility: 'independent', behaviour: 'calm', isolation: false, familyNeeds: false,
      language: 'Odia', allergies: [], requiredSkills: [], assignedNurseId: 'N2', assignedSince: t('07:00'),
      baseline: 'Fit and well.', background: 'Emergency appendicectomy yesterday; awaiting ward bed.',
      vitals: [vit('08:00', 78, 124, 99, 14, 36.8), vit('12:00', 76, 120, 99, 14, 36.7), vit('16:00', 74, 122, 99, 14, 36.6)],
      admittedAt: '2026-11-29T19:05:00', status: 'active',
    },
    {
      id: 'P4', bed: 'B4', label: 'Patient D', ageBand: '70–79', sex: 'F', problem: 'COPD exacerbation on non-invasive ventilation',
      acuity: 2, trend: 'stable', monitoring: 'q2h', ivLines: 1, vasoactive: false, ventilated: false,
      medsDueThisShift: 5, highAlertMeds: false, mobility: 'assist', behaviour: 'confused', isolation: false, familyNeeds: true,
      language: 'Odia', allergies: null, requiredSkills: [], assignedNurseId: 'N2', assignedSince: t('07:00'),
      baseline: 'Home oxygen at night. Normally oriented and chatty (per daughter).', background: 'Third ICU admission this year.',
      vitals: [vit('08:00', 96, 138, 89, 24, 37.2), vit('12:00', 98, 136, 90, 23, 37.3), vit('14:00', 101, 140, 89, 25, 37.4)],
      admittedAt: '2026-11-29T03:30:00', status: 'active',
    },
    {
      id: 'P5', bed: 'B5', label: 'Patient E', ageBand: '40–49', sex: 'M', problem: 'Head injury (road traffic collision)',
      acuity: 3, trend: 'stable', monitoring: 'q1h', ivLines: 2, vasoactive: false, ventilated: false,
      medsDueThisShift: 4, highAlertMeds: false, mobility: 'full', behaviour: 'agitated', isolation: false, familyNeeds: false,
      language: 'Odia', allergies: [], requiredSkills: [], assignedNurseId: 'N3', assignedSince: t('07:00'),
      baseline: 'Calm, works as a driver (per family).', background: 'CT head at admission reviewed; referral to medical college requested.',
      vitals: [vit('08:00', 82, 134, 98, 16, 37.0), vit('12:00', 86, 142, 98, 17, 37.1), vit('16:00', 90, 148, 97, 18, 37.2)],
      admittedAt: '2026-11-30T02:15:00', status: 'active',
    },
    {
      id: 'P6', bed: 'B6', label: 'Patient F', ageBand: '80–89', sex: 'F', problem: 'Ischaemic stroke',
      acuity: 2, trend: 'stable', monitoring: 'q2h', ivLines: 1, vasoactive: false, ventilated: false,
      medsDueThisShift: 6, highAlertMeds: false, mobility: 'full', behaviour: 'calm', isolation: false, familyNeeds: true,
      language: 'Odia', allergies: [], requiredSkills: [], assignedNurseId: 'N3', assignedSince: t('07:00'),
      baseline: 'Lives with son; walked unaided before admission.', background: 'Right-sided weakness; NG tube for medicines.',
      vitals: [vit('08:00', 76, 156, 96, 16, 36.8), vit('12:00', 78, 150, 96, 16, 36.9), vit('16:00', 80, 152, 95, 16, 37.0)],
      admittedAt: '2026-11-28T17:20:00', status: 'active',
    },
    {
      id: 'P7', bed: 'B7', label: 'Patient G', ageBand: '20–29', sex: 'F', problem: 'Dengue with low platelets',
      acuity: 2, trend: 'improving', monitoring: 'q2h', ivLines: 1, vasoactive: false, ventilated: false,
      medsDueThisShift: 3, highAlertMeds: false, mobility: 'independent', behaviour: 'calm', isolation: false, familyNeeds: false,
      language: 'Hindi', allergies: [], requiredSkills: [], assignedNurseId: 'N4', assignedSince: t('07:00'),
      baseline: 'Student, no past illness.', background: 'Day 5 of fever; platelets falling until yesterday.',
      vitals: [vit('08:00', 92, 108, 98, 16, 37.6), vit('12:00', 88, 110, 98, 16, 37.4), vit('16:00', 86, 112, 99, 15, 37.2)],
      admittedAt: '2026-11-29T09:00:00', status: 'active',
    },
    {
      id: 'P8', bed: 'B8', label: 'Patient H', ageBand: '50–59', sex: 'M', problem: 'Heart attack, after clot-dissolving treatment',
      acuity: 3, trend: 'stable', monitoring: 'continuous', ivLines: 2, vasoactive: false, ventilated: false,
      medsDueThisShift: 5, highAlertMeds: true, mobility: 'assist', behaviour: 'calm', isolation: false, familyNeeds: false,
      language: 'Odia', allergies: ['Sulfa drugs'], requiredSkills: [], assignedNurseId: 'N4', assignedSince: t('07:00'),
      baseline: 'Smoker; hypertension on tablets.', background: 'Thrombolysed at 05:40; referral for angiography pending.',
      vitals: [vit('08:00', 84, 128, 97, 16, 36.9), vit('12:00', 80, 124, 98, 15, 36.8), vit('16:00', 78, 122, 98, 15, 36.8)],
      admittedAt: '2026-11-30T05:10:00', status: 'active',
    },
  ];
}

/** The new admission that arrives during the simulated shift. */
export function incomingAdmission(): Patient {
  return {
    id: 'P9', bed: 'B9', label: 'Patient I', ageBand: '30–39', sex: 'M', problem: 'Severe pneumonia (isolation room)',
    acuity: 3, trend: 'worsening', monitoring: 'q1h', ivLines: 2, vasoactive: false, ventilated: false,
    medsDueThisShift: 4, highAlertMeds: false, mobility: 'assist', behaviour: 'calm', isolation: true, familyNeeds: true,
    language: 'Telugu', allergies: null, requiredSkills: ['ventilator'], assignedNurseId: null, assignedSince: null,
    baseline: 'Not yet known — family on the way.', background: 'Transferred from emergency department.',
    vitals: [vit('17:10', 118, 104, 90, 28, 39.1)],
    admittedAt: t('17:10'), status: 'active',
  };
}

function seedTasks(): Task[] {
  const base = { status: 'pending' as const, createdAt: t('07:30') };
  return [
    { ...base, id: 'T1', patientId: 'P1', title: 'Titrate noradrenaline to MAP target; record hourly', kind: 'medication', dueAt: t('17:00'), ownerId: 'N1', timeCritical: true,
      why: 'Duty doctor set a MAP target of 65 or above at 14:10. Dose has been increased twice since noon.', next: 'Tell duty doctor if a third increase is needed.' },
    { ...base, id: 'T2', patientId: 'P1', title: 'Send repeat lactate', kind: 'lab', dueAt: t('17:30'), ownerId: 'N1', timeCritical: true,
      why: 'Lactate was 3.8 at 13:00. Doctor asked for a repeat 4 hours later to see whether treatment is working.', next: 'Phone result to duty doctor.' },
    { ...base, id: 'T3', patientId: 'P2', title: 'Follow up potassium result', kind: 'lab', dueAt: t('16:00'), ownerId: 'N1', timeCritical: true, carriedFromShift: 'night', createdAt: t('06:30'),
      why: 'Potassium has been rising (5.4 at 06:00). Doctor wants the result before deciding on treatment.', alreadyTried: 'First sample at 11:00 was haemolysed; resent at 14:30.', next: 'Inform duty doctor if above 6.0 (doctor’s instruction at 06:30).' },
    { ...base, id: 'T4', patientId: 'P4', title: 'Check NIV mask fit and skin on nose', kind: 'procedure', dueAt: t('17:00'), ownerId: 'N2', timeCritical: false,
      why: 'Red mark on nasal bridge seen at 09:00 — pressure injury risk.', alreadyTried: 'Foam dressing applied at 09:15.' },
    { ...base, id: 'T5', patientId: 'P4', title: 'Phone daughter with update', kind: 'family', dueAt: t('18:00'), ownerId: 'N2', timeCritical: false,
      why: 'Daughter makes decisions for her mother and asked to be called before 18:00. Prefers Odia.' },
    { ...base, id: 'T6', patientId: 'P5', title: 'Hourly neuro observations (GCS and pupils)', kind: 'monitoring', dueAt: t('17:00'), ownerId: 'N3', timeCritical: true,
      why: 'GCS dropped from 14 to 13 at 12:00. Referral to medical college is still awaiting reply.' },
    { ...base, id: 'T7', patientId: 'P6', title: '2-hourly repositioning', kind: 'other', dueAt: t('16:45'), ownerId: 'N3', timeCritical: false,
      why: 'High pressure-injury risk: over 80 and cannot move herself.' },
    { ...base, id: 'T8', patientId: 'P6', title: 'Swallow assessment before any oral medicine', kind: 'procedure', dueAt: t('18:00'), ownerId: 'N3', timeCritical: false,
      why: 'Failed bedside swallow screen at 09:00. Medicines go through NG tube until reassessed.' },
    { ...base, id: 'T9', patientId: 'P8', title: 'Repeat ECG', kind: 'procedure', dueAt: t('18:00'), ownerId: 'N4', timeCritical: false, why: '' },
    { ...base, id: 'T10', patientId: 'P7', title: 'Check platelet count result', kind: 'lab', dueAt: t('18:30'), ownerId: 'N4', timeCritical: false,
      why: 'Platelets were 38,000 this morning. The trend decides whether transfusion is discussed with the doctor.' },
    { ...base, id: 'T11', patientId: 'P3', title: 'Complete transfer-to-ward paperwork', kind: 'documentation', dueAt: t('18:30'), ownerId: 'N2', timeCritical: false,
      why: 'Ward bed confirmed for tomorrow 09:00; frees an ICU bed.' },
    { ...base, id: 'T12', patientId: 'P8', title: 'Heparin infusion rate check (6-hourly protocol)', kind: 'medication', dueAt: t('17:00'), ownerId: 'N4', timeCritical: true,
      why: 'Rate is adjusted by aPTT protocol; last check 11:00.' },
  ];
}

export function seedData(): CareData {
  return {
    now: t('16:30'),
    shift: 'day',
    shiftEndsAt: t('19:00'),
    patients: seedPatients(),
    nurses: seedNurses(),
    incomingNurses: seedIncomingNurses(),
    tasks: seedTasks(),
    requests: [
      { id: 'R1', patientId: 'P6', requestedBy: 'N3', type: 'routine', description: 'Need a second person for a 2-person turn.', createdAt: t('16:18'), status: 'open' },
    ],
    notes: [
      { id: 'NT1', patientId: 'P1', authorId: 'N1', at: t('15:50'), kind: 'soft', text: 'Knees look more mottled than at noon. Keep an eye on him.' },
      { id: 'NT2', patientId: 'P4', authorId: 'N2', at: t('14:20'), kind: 'family', text: 'Daughter worried her mother is more confused than yesterday. Prefers phone updates in Odia.' },
      { id: 'NT3', patientId: 'P5', authorId: 'N3', at: t('15:30'), kind: 'soft', text: 'More restless since 15:00 and pulling at his IV line. Family says this is not like him.' },
      { id: 'NT4', patientId: 'P8', authorId: 'N4', at: t('13:00'), kind: 'clinical', text: 'No chest pain since 10:00.' },
    ],
    escalations: [
      { id: 'E1', patientId: 'P1', to: 'Duty doctor', reason: 'Rising noradrenaline requirement', at: t('15:40'), status: 'awaiting' },
      { id: 'E2', patientId: 'P5', to: 'Neurosurgery (medical college referral)', reason: 'GCS drop 14 → 13', at: t('12:30'), status: 'awaiting' },
      { id: 'E3', patientId: 'P2', to: 'Duty doctor', reason: 'Potassium 5.4', at: t('06:30'), status: 'responded', response: 'Repeat potassium and ECG; inform if above 6.0.', respondedAt: t('06:45') },
    ],
    labs: [
      { id: 'L1', patientId: 'P2', test: 'Potassium', orderedAt: t('14:30'), status: 'pending', acknowledged: false },
      { id: 'L2', patientId: 'P1', test: 'Lactate', orderedAt: t('13:00'), status: 'resulted', value: '3.8 mmol/L', labFlag: 'abnormal', resultedAt: t('13:40'), acknowledged: true },
      { id: 'L3', patientId: 'P7', test: 'Platelet count', orderedAt: t('15:00'), status: 'pending', acknowledged: false },
    ],
    audit: [
      { id: 'A0', at: t('07:00'), actor: 'System', action: 'Shift started', detail: 'Day shift 07:00–19:00 loaded with synthetic data.' },
    ],
    history: [],
    transition: { status: 'not-started', mapping: { N1: 'N5', N2: 'N6', N3: 'N7', N4: 'N8' }, acks: [], edits: [], submittedPatients: [] },
  };
}
