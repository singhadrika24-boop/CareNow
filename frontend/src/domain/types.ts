// Core domain model for CareNow. All patient data in this prototype is synthetic.

export type Acuity = 1 | 2 | 3 | 4;
export type Trend = 'improving' | 'stable' | 'worsening';
export type MonitoringLevel = 'q4h' | 'q2h' | 'q1h' | 'continuous';
export type Mobility = 'independent' | 'assist' | 'full';
export type Behaviour = 'calm' | 'confused' | 'agitated';
export type Skill = 'ventilator' | 'vasoactive' | 'paediatric' | 'dialysis' | 'senior';
export type ShiftName = 'day' | 'night';

export interface VitalsReading {
  at: string; // ISO time
  hr: number;
  sbp: number;
  spo2: number;
  rr: number;
  temp: number;
}

export interface Patient {
  id: string;
  bed: string;
  label: string; // synthetic display label, e.g. "Patient A"
  ageBand: string;
  sex: 'M' | 'F';
  problem: string; // synthetic admitting problem, copied from "chart"
  acuity: Acuity;
  trend: Trend;
  monitoring: MonitoringLevel;
  ivLines: number;
  vasoactive: boolean;
  ventilated: boolean;
  medsDueThisShift: number;
  highAlertMeds: boolean;
  mobility: Mobility;
  behaviour: Behaviour;
  isolation: boolean;
  familyNeeds: boolean;
  language: string;
  /** null means "not recorded" — the handover checker flags this. */
  allergies: string[] | null;
  requiredSkills: Skill[];
  assignedNurseId: string | null;
  assignedSince: string | null;
  baseline: string;
  background: string;
  vitals: VitalsReading[];
  admittedAt: string;
  status: 'active' | 'incoming';
}

export type NurseStatus = 'available' | 'busy' | 'unavailable';

export interface Nurse {
  id: string;
  name: string;
  initials: string;
  role: 'staff' | 'charge';
  shift: ShiftName;
  experienceYears: number;
  skills: Skill[];
  status: NurseStatus;
  statusNote?: string;
  location: string; // bed id or "station"
  interruptionsLastHour: number;
}

export type TaskKind =
  | 'medication'
  | 'monitoring'
  | 'lab'
  | 'procedure'
  | 'documentation'
  | 'family'
  | 'transfer'
  | 'other';

export type TaskStatus = 'pending' | 'in-progress' | 'interrupted' | 'done';

export interface Interruption {
  at: string;
  reason: string;
  note: string; // where the nurse stopped
}

export interface Task {
  id: string;
  patientId: string;
  title: string;
  kind: TaskKind;
  dueAt: string;
  ownerId: string | null;
  status: TaskStatus;
  /** Why the task matters — the context that is usually lost at handover. */
  why: string;
  alreadyTried?: string;
  next?: string;
  timeCritical: boolean;
  createdAt: string;
  carriedFromShift?: ShiftName;
  interruption?: Interruption;
  completedAt?: string;
}

export type RequestType = 'emergency' | 'urgent' | 'time-critical' | 'routine';
export type RequestStatus = 'open' | 'assigned' | 'resolved';

export interface HelpRequest {
  id: string;
  patientId: string;
  requestedBy: string;
  type: RequestType;
  description: string;
  requiredSkill?: Skill;
  createdAt: string;
  status: RequestStatus;
  responderId?: string;
  assignedAt?: string;
  resolvedAt?: string;
}

export type NoteKind = 'soft' | 'family' | 'clinical';

export interface NurseNote {
  id: string;
  patientId: string;
  authorId: string;
  at: string;
  kind: NoteKind;
  text: string;
}

export interface Escalation {
  id: string;
  patientId: string;
  to: string;
  reason: string;
  at: string;
  status: 'awaiting' | 'responded';
  response?: string;
  respondedAt?: string;
}

export interface LabResult {
  id: string;
  patientId: string;
  test: string;
  orderedAt: string;
  status: 'pending' | 'resulted';
  value?: string;
  labFlag?: 'normal' | 'abnormal';
  resultedAt?: string;
  acknowledged: boolean;
}

export interface AuditEvent {
  id: string;
  at: string;
  actor: string;
  action: string;
  detail: string;
  patientId?: string;
}

export interface WorkloadSnapshot {
  at: string;
  label: string;
  loads: Record<string, number>; // nurseId -> % of capacity
}

export interface HandoverAck {
  itemId: string;
  by: string;
  at: string;
}

export interface HandoverEdit {
  itemId: string;
  text: string;
  by: string;
  at: string;
}

export interface TransitionState {
  status: 'not-started' | 'in-progress' | 'complete';
  startedAt?: string;
  completedAt?: string;
  /** outgoing nurse id -> incoming nurse id */
  mapping: Record<string, string>;
  acks: HandoverAck[];
  edits: HandoverEdit[];
  submittedPatients: string[];
}

export interface CareData {
  now: string;
  shift: ShiftName;
  shiftEndsAt: string;
  patients: Patient[];
  nurses: Nurse[];
  incomingNurses: Nurse[];
  tasks: Task[];
  requests: HelpRequest[];
  notes: NurseNote[];
  escalations: Escalation[];
  labs: LabResult[];
  audit: AuditEvent[];
  history: WorkloadSnapshot[];
  transition: TransitionState;
}
