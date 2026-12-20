export type ExerciseKind = 'compound' | 'accessory'

export interface Exercise {
  id: string
  name: string
  muscle: string
  kind: ExerciseKind
  videoUrl?: string
  notes?: string
}

/** Sets and a rep target such as "8-10" or "12". */
export interface Scheme {
  sets: number
  reps: string
}

/** One movement inside a training day of a block. */
export interface PlanExercise {
  id: string
  exerciseId: string
  /** Weeks 1-4 (and the deload, at reduced volume). */
  p1: Scheme
  /** Weeks 6-9. */
  p2: Scheme
  /** Optional variation to use in phase 2 instead of exerciseId. */
  p2ExerciseId?: string
  /** Same letter = done back to back (2 = superset, 3+ = circuit). */
  group?: string
  notes?: string
}

export interface PlanDay {
  id: string
  name: string
  /** 0 = Monday ... 6 = Sunday */
  weekday: number
  description?: string
  /** 5-minute mobility warm-up (counted in the hour). */
  warmup?: string
  /** 20-minute cardio finisher. */
  cardio?: string
  /** 10-minute cool-down and stretch. */
  cooldown?: string
  exercises: PlanExercise[]
}

/** A 9-week block: 4 weeks, deload week, 4 weeks. */
export interface Block {
  id: string
  name: string
  /** ISO date (YYYY-MM-DD) of the Monday of week 1. */
  startDate: string
  days: PlanDay[]
  createdAt: number
}

export interface LoggedSet {
  weight: number | null
  reps: number | null
  done: boolean
}

export interface LogEntry {
  id: string
  exerciseId: string
  target?: string
  group?: string
  sets: LoggedSet[]
}

export interface WorkoutLog {
  id: string
  date: string
  title: string
  blockId?: string
  dayId?: string
  week?: number
  entries: LogEntry[]
  description?: string
  cardio?: { plan: string; done: boolean; notes?: string }
  cooldown?: { plan: string; done: boolean }
  warmup?: { plan: string; done: boolean }
  notes?: string
  completedAt?: number
}

export interface BodyWeight {
  id: string
  date: string
  weight: number
  source?: string
}

export type Pose = 'front' | 'side' | 'back'

export interface Photo {
  id: string
  date: string
  pose: Pose
  /** Path in the Supabase "photos" bucket once uploaded. */
  path?: string
  uploaded?: boolean
}

export interface Nutrition {
  id: string
  date: string
  calories: number
  protein: number
  carbs: number
  fat: number
  source?: string
}
