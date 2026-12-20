import { addDays, diffDays } from './dates'
import { PHASE2_VARIATIONS } from './seed'
import type { Block, Exercise, LogEntry, PlanDay, PlanExercise, WorkoutLog } from './types'

export const BLOCK_WEEKS = 9
export const DELOAD_WEEK = 5

export type Phase = 1 | 'deload' | 2

export const uid = () => crypto.randomUUID()

export function phaseOf(week: number): Phase {
  if (week === DELOAD_WEEK) return 'deload'
  return week < DELOAD_WEEK ? 1 : 2
}

export function weekLabel(week: number): string {
  const p = phaseOf(week)
  if (p === 'deload') return `Week ${week} · Deload`
  return `Week ${week} · Phase ${p}`
}

/** Effort target by week within a phase: build from 3 reps in reserve to near failure. */
const EFFORT = ['3 RIR', '2 RIR', '1 RIR', '0–1 RIR']

export interface Prescription {
  exerciseId: string
  sets: number
  reps: string
  effort: string
  deload: boolean
}

export function prescription(pe: PlanExercise, week: number): Prescription {
  const phase = phaseOf(week)
  if (phase === 'deload') {
    return { exerciseId: pe.exerciseId, sets: Math.max(1, Math.ceil(pe.p1.sets / 2)), reps: pe.p1.reps, effort: '~60% load, easy', deload: true }
  }
  const inPhase = phase === 1 ? week - 1 : week - DELOAD_WEEK - 1
  if (phase === 1) return { exerciseId: pe.exerciseId, ...pe.p1, effort: EFFORT[inPhase], deload: false }
  return { exerciseId: pe.p2ExerciseId || pe.exerciseId, ...pe.p2, effort: EFFORT[inPhase], deload: false }
}

export function rxText(rx: Prescription): string {
  return `${rx.sets} × ${rx.reps} · ${rx.effort}`
}

export function blockEnd(block: Block): string {
  return addDays(block.startDate, BLOCK_WEEKS * 7 - 1)
}

/** Week number (1-9) for a date inside the block, else null. */
export function blockWeek(block: Block, date: string): number | null {
  const d = diffDays(block.startDate, date)
  if (d < 0 || d >= BLOCK_WEEKS * 7) return null
  return Math.floor(d / 7) + 1
}

export interface PlannedSession {
  date: string
  week: number
  block: Block
  day: PlanDay
}

export function sessionsForBlock(block: Block): PlannedSession[] {
  const out: PlannedSession[] = []
  for (let w = 1; w <= BLOCK_WEEKS; w++) {
    const weekStart = addDays(block.startDate, (w - 1) * 7)
    for (const day of block.days) out.push({ date: addDays(weekStart, day.weekday), week: w, block, day })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

export function plannedByDate(blocks: Block[]): Map<string, PlannedSession[]> {
  const map = new Map<string, PlannedSession[]>()
  for (const b of blocks)
    for (const s of sessionsForBlock(b)) {
      const arr = map.get(s.date) ?? []
      arr.push(s)
      map.set(s.date, arr)
    }
  return map
}

export function findLogFor(logs: WorkoutLog[], s: PlannedSession): WorkoutLog | undefined {
  return logs.find((l) => l.blockId === s.block.id && l.dayId === s.day.id && l.week === s.week)
}

// ---------- history & suggestions ----------

const workSets = (e: LogEntry) => e.sets.filter((s) => s.weight != null && s.reps != null && (s.done || s.reps > 0))

export function lastPerformance(
  logs: WorkoutLog[],
  exerciseId: string,
  opts: { excludeLogId?: string; skipDeload?: boolean } = {},
): { log: WorkoutLog; entry: LogEntry } | null {
  const sorted = [...logs].sort((a, b) => b.date.localeCompare(a.date) || (b.completedAt ?? 0) - (a.completedAt ?? 0))
  for (const log of sorted) {
    if (log.id === opts.excludeLogId) continue
    if (opts.skipDeload && log.week === DELOAD_WEEK) continue
    const entry = log.entries.find((e) => e.exerciseId === exerciseId && workSets(e).length > 0)
    if (entry) return { log, entry }
  }
  return null
}

export function setsSummary(e: LogEntry): string {
  return workSets(e)
    .map((s) => `${s.weight}×${s.reps}`)
    .join(', ')
}

const topOfRange = (reps: string) => {
  const nums = reps.match(/\d+/g)?.map(Number) ?? []
  return nums.length ? Math.max(...nums) : 0
}
const round5 = (n: number) => Math.round(n / 5) * 5

/** Double progression: hit the top of the range on every set and the weight goes up 5. */
export function suggestWeight(last: { log: WorkoutLog; entry: LogEntry } | null, rx: Prescription, week: number): number | null {
  if (!last) return null
  const sets = workSets(last.entry)
  if (!sets.length) return null
  const w = Math.max(...sets.map((s) => s.weight ?? 0))
  if (rx.deload) return round5(w * 0.6)
  if (phaseOf(week) === 2 && (last.log.week ?? 0) < DELOAD_WEEK && last.log.week != null) return round5(w * 1.1)
  const top = topOfRange(rx.reps)
  if (top && sets.every((s) => (s.reps ?? 0) >= top)) return w + 5
  return w
}

export function buildLogFromPlan(s: PlannedSession, logs: WorkoutLog[]): WorkoutLog {
  return {
    id: uid(),
    date: s.date,
    title: s.day.name,
    blockId: s.block.id,
    dayId: s.day.id,
    week: s.week,
    description: s.day.description,
    warmup: s.day.warmup ? { plan: s.day.warmup, done: false } : undefined,
    cardio: s.day.cardio ? { plan: (phaseOf(s.week) === 'deload' ? 'Deload week: keep it easy and conversational. ' : '') + s.day.cardio, done: false } : undefined,
    cooldown: s.day.cooldown ? { plan: s.day.cooldown, done: false } : undefined,
    entries: s.day.exercises.map((pe) => {
      const rx = prescription(pe, s.week)
      const last = lastPerformance(logs, rx.exerciseId, { skipDeload: !rx.deload })
      const w = suggestWeight(last, rx, s.week)
      return {
        id: uid(),
        exerciseId: rx.exerciseId,
        target: rxText(rx),
        group: pe.group,
        sets: Array.from({ length: rx.sets }, () => ({ weight: w, reps: null, done: false })),
      }
    }),
  }
}

export const estimate1RM = (weight: number, reps: number) => (reps <= 1 ? weight : Math.round(weight * (1 + reps / 30)))

// ---------- generator ----------

export interface LiftSpec {
  id: string
  sets: number
  group?: string
  reps?: string
}

export interface DayTemplate {
  name: string
  weekday: number
  description: string
  lifts: LiftSpec[]
}

export interface SplitTemplate {
  id: string
  name: string
  description: string
  days: DayTemplate[]
}

/** X('bb-bench', 4) = straight sets. X('ohp', 3, 'A') = part of superset/circuit A. */
const X = (id: string, sets: number, group?: string, reps?: string): LiftSpec => ({ id: `ex-${id}`, sets, group, reps })
const D = (name: string, weekday: number, description: string, lifts: LiftSpec[]): DayTemplate => ({ name, weekday, description, lifts })

export const CARDIO = [
  'Incline walk: treadmill at 12% incline, 3.2–3.5 mph, steady pace you can still talk at.',
  'Bike intervals: 3 min easy, then 8 rounds of 30 s hard / 90 s easy, then 1 min easy.',
  'Rower intervals: 10 rounds of 1 min strong / 1 min easy.',
  'Stair climber: steady zone 2, breathing hard but able to speak in short sentences.',
  'Assault bike EMOM: odd minutes 10–12 calories hard, even minutes easy spin.',
  'Treadmill run/walk: 4 min walk, 6 rounds of 1 min run / 1 min walk, then 4 min walk.',
  'Conditioning circuit, 4 rounds: 250 m row, 12 kettlebell swings, 10 burpees, 40 yd sled push or carry.',
  'Elliptical: zone 2, adding a little resistance every 5 minutes.',
]

export const COOLDOWNS = {
  upper: 'Cool-down and stretch (10 min): 2 min easy walk, then about 60 s each: doorway chest stretch, cross-body shoulder stretch (each side), lat stretch on a rack, overhead triceps stretch (each side), thread the needle (each side), child\'s pose.',
  lower: 'Cool-down and stretch (10 min): 2 min easy walk, then about 60 s each: couch stretch (each side), standing hamstring stretch (each side), pigeon pose (each side), butterfly stretch, calf stretch on a wall.',
  full: 'Cool-down and stretch (10 min): 2 min easy walk, then about 60 s each: world\'s greatest stretch (each side), downward dog, pigeon pose (each side), doorway chest stretch, supine twist (each side), child\'s pose.',
}

export const WARMUPS = {
  upper: 'Mobility warm-up (5 min): 1 min easy row or bike, then 10 each: arm circles, band pull-aparts, scap push-ups, thoracic open books (each side), wall slides.',
  lower: 'Mobility warm-up (5 min): 1 min easy bike, then 10 each: leg swings front-to-back and side-to-side (each leg), 90/90 hip switches, paused bodyweight squats, glute bridges, ankle rocks (each side).',
  full: "Mobility warm-up (5 min): 1 min easy row, then world's greatest stretch (5/side), inchworms (5), cat-cow (10), hip airplanes (5/side), bodyweight squats (10).",
}

export function warmupFor(dayName: string): string {
  if (/upper|push|pull/i.test(dayName)) return WARMUPS.upper
  if (/lower|leg/i.test(dayName)) return WARMUPS.lower
  return WARMUPS.full
}

export function cooldownFor(dayName: string): string {
  if (/upper|push|pull/i.test(dayName)) return COOLDOWNS.upper
  if (/lower|leg/i.test(dayName)) return COOLDOWNS.lower
  return COOLDOWNS.full
}

const UPPER_A = D('Upper A', 0, 'Heavy pressing and rowing on straight sets, a shoulder and back superset, then an arm circuit. Finish with deep core work.', [
  X('bb-bench', 4), X('barbell-row', 4),
  X('ohp', 3, 'A'), X('lat-pulldown', 3, 'A'),
  X('lateral-raise', 3, 'B'), X('barbell-curl', 3, 'B'), X('triceps-pushdown', 3, 'B'),
  X('dead-bug', 3, 'C', '8/side'), X('cable-crunch', 3, 'C', '12-15'),
])
const LOWER_A = D('Lower A', 1, 'Squat-focused strength day. Straight sets on squats and leg press, a hamstring superset, then a lunge and calf pairing.', [
  X('back-squat', 4), X('leg-press', 3),
  X('rdl', 3, 'A'), X('seated-leg-curl', 3, 'A'),
  X('walking-lunge', 3, 'B', '10/leg'), X('standing-calf', 3, 'B', '12-15'),
  X('pallof-press', 3, 'C', '10/side'), X('hanging-leg-raise', 3, 'C', '10-12'),
])
const UPPER_B = D('Upper B', 3, 'Power and volume. Opens with a contrast pair (heavy press, then explosive push-ups), pull-ups and rows, then a 4-move pump circuit.', [
  X('incline-db-press', 4, 'A'), X('plyo-push-up', 4, 'A', '6'),
  X('pull-up', 4), X('seated-cable-row', 3),
  X('cable-fly', 3, 'B'), X('rear-delt-fly', 3, 'B'), X('hammer-curl', 3, 'B'), X('overhead-triceps-ext', 3, 'B'),
  X('bird-dog', 3, 'C', '8/side'), X('ab-wheel', 3, 'C', '8-12'),
])
const LOWER_B = D('Lower B', 4, 'Glute and posterior chain day. Hip thrusts paired with kettlebell swings, hack squats, then two leg supersets.', [
  X('hip-thrust', 4, 'A'), X('kb-swing', 4, 'A', '15'),
  X('hack-squat', 3),
  X('lying-leg-curl', 3, 'B'), X('leg-extension', 3, 'B'),
  X('seated-calf', 3, 'C', '12-15'), X('hip-abduction', 3, 'C', '15-20'),
  X('side-plank', 3, 'D', '30s/side'), X('bicycle-crunch', 3, 'D', '20'),
])
const FB_A = D('Full Body A', 0, 'Big-lift day: straight sets of squats and bench, then two supersets.', [
  X('back-squat', 4), X('bb-bench', 4),
  X('seated-cable-row', 3, 'A'), X('seated-leg-curl', 3, 'A'),
  X('lateral-raise', 3, 'B'), X('hammer-curl', 3, 'B'),
  X('dead-bug', 3, 'C', '8/side'), X('cable-crunch', 3, 'C', '12-15'),
])
const FB_B = D('Full Body B', 2, 'Starts with a barbell complex (all five moves without setting the bar down), then deadlifts and two supersets.', [
  X('barbell-complex', 3, undefined, '6 each'), X('rdl', 4),
  X('incline-db-press', 3, 'A'), X('lat-pulldown', 3, 'A'),
  X('triceps-pushdown', 3, 'B'), X('barbell-curl', 3, 'B'),
  X('stomach-vacuum', 3, 'C', '20s'), X('hanging-leg-raise', 3, 'C', '10-12'),
])
const FB_C = D('Full Body C', 4, 'Athletic day: a hip thrust and box jump contrast pair, overhead press, rows, then a conditioning circuit.', [
  X('hip-thrust', 4, 'A'), X('box-jump', 4, 'A', '5'),
  X('ohp', 4), X('cs-db-row', 3),
  X('goblet-squat', 3, 'B', '12'), X('kb-swing', 3, 'B', '15'), X('farmer-carry', 3, 'B', '40 yd'), X('med-ball-slam', 3, 'B', '10'),
  X('mcgill-curl-up', 3, 'C', '8'), X('russian-twist', 3, 'C', '20'),
])
const PUSH_A = D('Push A', 0, 'Chest, shoulders and triceps. Heavy bench, a contrast pair for power, overhead press, then a pump circuit.', [
  X('bb-bench', 4),
  X('incline-db-press', 3, 'A'), X('plyo-push-up', 3, 'A', '6'),
  X('ohp', 3),
  X('lateral-raise', 3, 'B'), X('cable-fly', 3, 'B'), X('triceps-pushdown', 3, 'B'),
  X('dead-bug', 3, 'C', '8/side'), X('plank', 3, 'C', '45s'),
])
const PULL_A = D('Pull A', 2, 'Back and biceps. Heavy rows, a pulldown and slam contrast pair, cable rows, then a rear delt and arm circuit.', [
  X('barbell-row', 4),
  X('lat-pulldown', 3, 'A'), X('med-ball-slam', 3, 'A', '8'),
  X('seated-cable-row', 3),
  X('face-pull', 3, 'B', '15'), X('barbell-curl', 3, 'B'), X('hammer-curl', 3, 'B'),
  X('bird-dog', 3, 'C', '8/side'), X('hanging-leg-raise', 3, 'C', '10-12'),
])
const LEGS_A = D('Legs A', 4, 'Squat and hinge strength on straight sets, then two leg supersets.', [
  X('back-squat', 4), X('rdl', 4),
  X('leg-press', 3, 'A'), X('seated-leg-curl', 3, 'A'),
  X('walking-lunge', 3, 'B', '10/leg'), X('standing-calf', 3, 'B', '12-15'),
  X('pallof-press', 3, 'C', '10/side'), X('cable-crunch', 3, 'C', '12-15'),
])
const PUSH_B = D('Push B', 3, 'Incline-focused push day with an explosive contrast pair, dumbbell press, dips and a shoulder and chest circuit.', [
  X('incline-bb-bench', 4, 'A'), X('plyo-push-up', 4, 'A', '6'),
  X('seated-db-press', 3), X('dips', 3),
  X('cable-lateral-raise', 3, 'B'), X('pec-deck', 3, 'B'), X('overhead-triceps-ext', 3, 'B'),
  X('hollow-hold', 3, 'C', '20-30s'), X('ab-wheel', 3, 'C', '8-12'),
])
const PULL_B = D('Pull B', 4, 'Vertical and horizontal pulling on straight sets, a lat superset, then a rear delt and biceps circuit.', [
  X('pull-up', 4), X('cs-db-row', 4),
  X('single-arm-db-row', 3, 'A'), X('straight-arm-pulldown', 3, 'A', '12-15'),
  X('rear-delt-fly', 3, 'B'), X('incline-db-curl', 3, 'B'), X('cable-curl', 3, 'B'),
  X('side-plank', 3, 'C', '30s/side'), X('russian-twist', 3, 'C', '20'),
])
const LEGS_B = D('Legs B', 5, 'Starts with a dumbbell complex, front squats, a hip thrust and broad jump contrast pair, then two leg supersets.', [
  X('db-complex', 3, undefined, '6 each'), X('front-squat', 4),
  X('hip-thrust', 3, 'A'), X('broad-jump', 3, 'A', '5'),
  X('bulgarian-split-squat', 3, 'B', '8/leg'), X('lying-leg-curl', 3, 'B'),
  X('leg-extension', 3, 'C'), X('seated-calf', 3, 'C', '12-15'),
  X('stomach-vacuum', 3, 'D', '20s'), X('bicycle-crunch', 3, 'D', '20'),
])
const at = (d: DayTemplate, weekday: number, name = d.name): DayTemplate => ({ ...d, weekday, name })

export const SPLITS: SplitTemplate[] = [
  { id: 'fb3', name: 'Full Body, 3 days', description: 'Mon / Wed / Fri. Every muscle three times a week.', days: [FB_A, FB_B, FB_C] },
  { id: 'ul4', name: 'Upper / Lower, 4 days', description: 'Mon / Tue / Thu / Fri. Each muscle twice a week.', days: [UPPER_A, LOWER_A, UPPER_B, LOWER_B] },
  { id: 'ulppl5', name: 'Upper / Lower + Push / Pull / Legs, 5 days', description: 'Mon / Tue / Thu / Fri / Sat.', days: [at(UPPER_A, 0, 'Upper'), at(LOWER_A, 1, 'Lower'), at(PUSH_B, 3, 'Push'), at(PULL_B, 4, 'Pull'), at(LEGS_B, 5, 'Legs')] },
  { id: 'ppl3', name: 'Push / Pull / Legs, 3 days', description: 'Mon / Wed / Fri.', days: [at(PUSH_A, 0, 'Push'), at(PULL_A, 2, 'Pull'), at(LEGS_A, 4, 'Legs')] },
  { id: 'ppl6', name: 'Push / Pull / Legs, 6 days', description: 'Mon to Sat, two rotations a week.', days: [at(PUSH_A, 0), at(PULL_A, 1), at(LEGS_A, 2), at(PUSH_B, 3), at(PULL_B, 4), at(LEGS_B, 5)] },
]

export function defaultSchemes(kind: Exercise['kind']): { p1: PlanExercise['p1']; p2: PlanExercise['p2'] } {
  return kind === 'compound'
    ? { p1: { sets: 3, reps: '8-10' }, p2: { sets: 4, reps: '5-7' } }
    : { p1: { sets: 3, reps: '10-12' }, p2: { sets: 3, reps: '8-10' } }
}

export function newPlanExercise(ex: Exercise): PlanExercise {
  return { id: uid(), exerciseId: ex.id, ...defaultSchemes(ex.kind) }
}

function fromSpec(spec: LiftSpec, ex: Exercise): PlanExercise {
  const d = defaultSchemes(ex.kind)
  return {
    id: uid(),
    exerciseId: ex.id,
    group: spec.group,
    p1: { sets: spec.sets, reps: spec.reps ?? d.p1.reps },
    p2: { sets: spec.sets, reps: spec.reps ?? d.p2.reps },
  }
}

export function generateBlock(split: SplitTemplate, startDate: string, name: string, exercises: Map<string, Exercise>, varyPhase2: boolean): Block {
  return {
    id: uid(),
    name,
    startDate,
    createdAt: Date.now(),
    days: split.days.map((d, i) => ({
      id: uid(),
      name: d.name,
      weekday: d.weekday,
      description: d.description,
      warmup: warmupFor(d.name),
      cardio: CARDIO[i % CARDIO.length],
      cooldown: cooldownFor(d.name),
      exercises: d.lifts
        .filter((l) => exercises.has(l.id))
        .map((l) => {
          const ex = exercises.get(l.id)!
          const pe = fromSpec(l, ex)
          const alt = PHASE2_VARIATIONS[ex.id]
          if (varyPhase2 && alt && exercises.has(alt) && !d.lifts.some((x) => x.id === alt)) pe.p2ExerciseId = alt
          return pe
        }),
    })),
  }
}

// ---------- structure, labels and time ----------

export type GroupKind = 'Superset' | 'Contrast pair' | 'Circuit' | 'Core'

export interface Segment {
  group?: string
  kind?: GroupKind
  items: PlanExercise[]
}

/** Splits a day into straight-set exercises and groups (consecutive exercises sharing a letter). */
export function segments(exs: PlanExercise[], exMap: Map<string, Exercise>): Segment[] {
  const out: Segment[] = []
  for (const pe of exs) {
    const last = out[out.length - 1]
    if (pe.group && last?.group === pe.group) last.items.push(pe)
    else out.push({ group: pe.group || undefined, items: [pe] })
  }
  for (const seg of out) {
    if (!seg.group) continue
    if (seg.items.length === 1) {
      seg.group = undefined
      continue
    }
    const muscles = seg.items.map((pe) => exMap.get(pe.exerciseId)?.muscle)
    if (muscles.every((m) => m === 'Core')) seg.kind = 'Core'
    else if (seg.items.length === 2 && muscles.includes('Power') && muscles.some((m) => m !== 'Power')) seg.kind = 'Contrast pair'
    else seg.kind = seg.items.length === 2 ? 'Superset' : 'Circuit'
  }
  return out
}

/** "A1", "A2" labels for grouped exercises, keyed by plan exercise id. */
export function groupLabels(exs: PlanExercise[], exMap: Map<string, Exercise>): Map<string, { label: string; kind: GroupKind }> {
  const m = new Map<string, { label: string; kind: GroupKind }>()
  for (const seg of segments(exs, exMap)) if (seg.group && seg.kind) seg.items.forEach((pe, i) => m.set(pe.id, { label: `${seg.group}${i + 1}`, kind: seg.kind! }))
  return m
}

/** Estimated lifting time in minutes (5 min warm-up + sets + rest). Cardio and stretching are extra. */
export function estimateMinutes(day: PlanDay, week: number, exMap: Map<string, Exercise>): number {
  let sec = 5 * 60
  for (const seg of segments(day.exercises, exMap)) {
    const rxs = seg.items.map((pe) => prescription(pe, week))
    if (!seg.group) {
      const ex = exMap.get(rxs[0].exerciseId)
      const complex = ex?.muscle === 'Full Body' && ex.kind === 'compound'
      const work = complex ? 60 : ex?.kind === 'compound' ? 45 : 40
      const rest = ex?.kind === 'compound' ? 120 : 60
      sec += rxs[0].sets * (work + rest)
    } else {
      const rounds = Math.max(...rxs.map((r) => r.sets))
      const n = rxs.length
      sec += rounds * (n * 45 + (n - 1) * 15 + (seg.kind === 'Core' ? 30 : 75))
    }
  }
  return Math.round(sec / 60)
}

export function formatSummary(day: PlanDay, week: number, exMap: Map<string, Exercise>): string {
  return segments(day.exercises, exMap)
    .map((seg) => {
      const sets = Math.max(...seg.items.map((pe) => prescription(pe, week).sets))
      if (!seg.group) return `${exMap.get(prescription(seg.items[0], week).exerciseId)?.name ?? 'Exercise'} ${sets}×`
      return `${seg.kind === 'Core' ? 'Core circuit' : seg.kind} ${seg.group} ${sets}×`
    })
    .join(' → ')
}

/** Copy a block's days into a new block starting the Monday after it ends. */
export function nextBlockFrom(block: Block): Block {
  return {
    id: uid(),
    name: `${block.name} (next)`,
    startDate: addDays(block.startDate, BLOCK_WEEKS * 7),
    createdAt: Date.now(),
    days: block.days.map((d) => ({ ...d, id: uid(), exercises: d.exercises.map((e) => ({ ...e, id: uid() })) })),
  }
}

// ---------- calendar export ----------

const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
const icsDate = (date: string, time: string) => `${date.replace(/-/g, '')}T${time.replace(':', '')}00`

/** An .ics file with every session of the block as a timed event (local time) plus a reminder. */
export function blockToIcs(block: Block, exercises: Map<string, Exercise>, opts: { start: string; end: string; alertMinutes: number; appUrl: string }): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Block Trainer//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsEscape(block.name)}`]
  for (const s of sessionsForBlock(block)) {
    const list = s.day.exercises.map((pe) => {
      const rx = prescription(pe, s.week)
      return `${exercises.get(rx.exerciseId)?.name ?? 'Exercise'}: ${rx.sets} x ${rx.reps}`
    })
    lines.push(
      'BEGIN:VEVENT',
      `UID:${block.id}-${s.day.id}-w${s.week}@block-trainer`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsDate(s.date, opts.start)}`,
      `DTEND:${icsDate(s.date, opts.end)}`,
      `SUMMARY:${icsEscape(`${s.day.name} workout${phaseOf(s.week) === 'deload' ? ' (deload)' : ''}`)}`,
      `DESCRIPTION:${icsEscape(`${weekLabel(s.week)}\nOpen the app: ${opts.appUrl}\n\n${list.join('\n')}${s.day.cardio ? `\n\nCardio (20 min): ${s.day.cardio}` : ''}${s.day.cooldown ? `\n\n${s.day.cooldown}` : ''}`)}`,
      `URL:${opts.appUrl}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsEscape(`${s.day.name} workout. Open Training to start.`)}`,
      `TRIGGER:-PT${Math.max(0, opts.alertMinutes)}M`,
      'END:VALARM',
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  // Fold long lines at 74 chars as the spec asks.
  return lines.map((l) => (l.length <= 74 ? l : l.match(/.{1,73}/g)!.join('\r\n '))).join('\r\n') + '\r\n'
}
