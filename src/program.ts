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
    entries: s.day.exercises.map((pe) => {
      const rx = prescription(pe, s.week)
      const last = lastPerformance(logs, rx.exerciseId, { skipDeload: !rx.deload })
      const w = suggestWeight(last, rx, s.week)
      return {
        id: uid(),
        exerciseId: rx.exerciseId,
        target: rxText(rx),
        sets: Array.from({ length: rx.sets }, () => ({ weight: w, reps: null, done: false })),
      }
    }),
  }
}

export const estimate1RM = (weight: number, reps: number) => (reps <= 1 ? weight : Math.round(weight * (1 + reps / 30)))

// ---------- generator ----------

export interface SplitTemplate {
  id: string
  name: string
  description: string
  days: { name: string; weekday: number; lifts: string[] }[]
}

const D = (name: string, weekday: number, lifts: string[]) => ({ name, weekday, lifts: lifts.map((l) => `ex-${l}`) })

const UPPER_A = ['bb-bench', 'barbell-row', 'ohp', 'lat-pulldown', 'lateral-raise', 'barbell-curl', 'triceps-pushdown']
const LOWER_A = ['back-squat', 'rdl', 'leg-press', 'seated-leg-curl', 'standing-calf', 'cable-crunch']
const UPPER_B = ['incline-db-press', 'seated-cable-row', 'pull-up', 'cable-fly', 'rear-delt-fly', 'hammer-curl', 'overhead-triceps-ext']
const LOWER_B = ['hip-thrust', 'hack-squat', 'lying-leg-curl', 'walking-lunge', 'leg-extension', 'seated-calf', 'hanging-leg-raise']
const PUSH_A = ['bb-bench', 'ohp', 'incline-db-press', 'lateral-raise', 'cable-fly', 'triceps-pushdown']
const PULL_A = ['barbell-row', 'lat-pulldown', 'seated-cable-row', 'face-pull', 'barbell-curl', 'hammer-curl']
const LEGS_A = ['back-squat', 'rdl', 'leg-press', 'seated-leg-curl', 'standing-calf', 'cable-crunch']
const PUSH_B = ['incline-bb-bench', 'seated-db-press', 'dips', 'cable-lateral-raise', 'pec-deck', 'overhead-triceps-ext']
const PULL_B = ['pull-up', 'cs-db-row', 'single-arm-db-row', 'rear-delt-fly', 'incline-db-curl', 'cable-curl']
const LEGS_B = ['front-squat', 'hip-thrust', 'bulgarian-split-squat', 'lying-leg-curl', 'leg-extension', 'seated-calf']

export const SPLITS: SplitTemplate[] = [
  {
    id: 'fb3',
    name: 'Full Body, 3 days',
    description: 'Mon / Wed / Fri. Every muscle three times a week.',
    days: [
      D('Full Body A', 0, ['back-squat', 'bb-bench', 'seated-cable-row', 'lateral-raise', 'seated-leg-curl', 'cable-crunch']),
      D('Full Body B', 2, ['rdl', 'incline-db-press', 'lat-pulldown', 'leg-press', 'triceps-pushdown', 'barbell-curl']),
      D('Full Body C', 4, ['bulgarian-split-squat', 'ohp', 'cs-db-row', 'cable-fly', 'leg-extension', 'hammer-curl']),
    ],
  },
  {
    id: 'ul4',
    name: 'Upper / Lower, 4 days',
    description: 'Mon / Tue / Thu / Fri. Each muscle twice a week.',
    days: [D('Upper A', 0, UPPER_A), D('Lower A', 1, LOWER_A), D('Upper B', 3, UPPER_B), D('Lower B', 4, LOWER_B)],
  },
  {
    id: 'ulppl5',
    name: 'Upper / Lower + Push / Pull / Legs, 5 days',
    description: 'Mon / Tue / Thu / Fri / Sat.',
    days: [D('Upper', 0, UPPER_A), D('Lower', 1, LOWER_A), D('Push', 3, PUSH_B), D('Pull', 4, PULL_B), D('Legs', 5, LEGS_B)],
  },
  {
    id: 'ppl3',
    name: 'Push / Pull / Legs, 3 days',
    description: 'Mon / Wed / Fri.',
    days: [D('Push', 0, PUSH_A), D('Pull', 2, PULL_A), D('Legs', 4, LEGS_A)],
  },
  {
    id: 'ppl6',
    name: 'Push / Pull / Legs, 6 days',
    description: 'Mon to Sat, two rotations a week.',
    days: [D('Push A', 0, PUSH_A), D('Pull A', 1, PULL_A), D('Legs A', 2, LEGS_A), D('Push B', 3, PUSH_B), D('Pull B', 4, PULL_B), D('Legs B', 5, LEGS_B)],
  },
]

export function defaultSchemes(kind: Exercise['kind']): { p1: PlanExercise['p1']; p2: PlanExercise['p2'] } {
  return kind === 'compound'
    ? { p1: { sets: 3, reps: '8-10' }, p2: { sets: 4, reps: '5-7' } }
    : { p1: { sets: 3, reps: '10-12' }, p2: { sets: 3, reps: '8-10' } }
}

export function newPlanExercise(ex: Exercise): PlanExercise {
  return { id: uid(), exerciseId: ex.id, ...defaultSchemes(ex.kind) }
}

export function generateBlock(split: SplitTemplate, startDate: string, name: string, exercises: Map<string, Exercise>, varyPhase2: boolean): Block {
  return {
    id: uid(),
    name,
    startDate,
    createdAt: Date.now(),
    days: split.days.map((d) => ({
      id: uid(),
      name: d.name,
      weekday: d.weekday,
      exercises: d.lifts
        .map((id) => exercises.get(id))
        .filter((e): e is Exercise => !!e)
        .map((ex) => {
          const pe = newPlanExercise(ex)
          const alt = PHASE2_VARIATIONS[ex.id]
          if (varyPhase2 && alt && exercises.has(alt) && !d.lifts.includes(alt)) pe.p2ExerciseId = alt
          return pe
        }),
    })),
  }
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
      `DESCRIPTION:${icsEscape(`${weekLabel(s.week)}\nOpen the app: ${opts.appUrl}\n\n${list.join('\n')}`)}`,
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
