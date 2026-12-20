import type { Exercise, ExerciseKind } from './types'

const C: ExerciseKind = 'compound'
const A: ExerciseKind = 'accessory'

const list: [string, string, string, ExerciseKind][] = [
  // id, name, muscle, kind
  ['bb-bench', 'Barbell Bench Press', 'Chest', C],
  ['db-bench', 'Dumbbell Bench Press', 'Chest', C],
  ['incline-db-press', 'Incline Dumbbell Press', 'Chest', C],
  ['incline-bb-bench', 'Incline Barbell Bench Press', 'Chest', C],
  ['machine-chest-press', 'Machine Chest Press', 'Chest', C],
  ['dips', 'Dips', 'Chest', C],
  ['cable-fly', 'Cable Fly', 'Chest', A],
  ['pec-deck', 'Pec Deck', 'Chest', A],
  ['pull-up', 'Pull-Up', 'Back', C],
  ['lat-pulldown', 'Lat Pulldown', 'Back', C],
  ['barbell-row', 'Barbell Row', 'Back', C],
  ['cs-db-row', 'Chest-Supported Dumbbell Row', 'Back', C],
  ['seated-cable-row', 'Seated Cable Row', 'Back', C],
  ['single-arm-db-row', 'Single-Arm Dumbbell Row', 'Back', C],
  ['straight-arm-pulldown', 'Straight-Arm Pulldown', 'Back', A],
  ['face-pull', 'Face Pull', 'Shoulders', A],
  ['ohp', 'Overhead Press', 'Shoulders', C],
  ['seated-db-press', 'Seated Dumbbell Shoulder Press', 'Shoulders', C],
  ['lateral-raise', 'Dumbbell Lateral Raise', 'Shoulders', A],
  ['cable-lateral-raise', 'Cable Lateral Raise', 'Shoulders', A],
  ['rear-delt-fly', 'Rear Delt Fly', 'Shoulders', A],
  ['back-squat', 'Back Squat', 'Quads', C],
  ['front-squat', 'Front Squat', 'Quads', C],
  ['hack-squat', 'Hack Squat', 'Quads', C],
  ['leg-press', 'Leg Press', 'Quads', C],
  ['bulgarian-split-squat', 'Bulgarian Split Squat', 'Quads', C],
  ['walking-lunge', 'Walking Lunge', 'Quads', C],
  ['leg-extension', 'Leg Extension', 'Quads', A],
  ['rdl', 'Romanian Deadlift', 'Hamstrings', C],
  ['deadlift', 'Deadlift', 'Hamstrings', C],
  ['seated-leg-curl', 'Seated Leg Curl', 'Hamstrings', A],
  ['lying-leg-curl', 'Lying Leg Curl', 'Hamstrings', A],
  ['hip-thrust', 'Barbell Hip Thrust', 'Glutes', C],
  ['cable-kickback', 'Cable Glute Kickback', 'Glutes', A],
  ['hip-abduction', 'Hip Abduction Machine', 'Glutes', A],
  ['barbell-curl', 'Barbell Curl', 'Biceps', A],
  ['incline-db-curl', 'Incline Dumbbell Curl', 'Biceps', A],
  ['hammer-curl', 'Hammer Curl', 'Biceps', A],
  ['cable-curl', 'Cable Curl', 'Biceps', A],
  ['triceps-pushdown', 'Cable Triceps Pushdown', 'Triceps', A],
  ['overhead-triceps-ext', 'Overhead Cable Triceps Extension', 'Triceps', A],
  ['skull-crusher', 'Skull Crusher', 'Triceps', A],
  ['standing-calf', 'Standing Calf Raise', 'Calves', A],
  ['seated-calf', 'Seated Calf Raise', 'Calves', A],
  ['hanging-leg-raise', 'Hanging Leg Raise', 'Core', A],
  ['cable-crunch', 'Cable Crunch', 'Core', A],
  ['plank', 'Plank', 'Core', A],
]

export const SEED_EXERCISES: Exercise[] = list.map(([id, name, muscle, kind]) => ({
  id: `ex-${id}`,
  name,
  muscle,
  kind,
}))

export const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Quads', 'Hamstrings', 'Glutes', 'Biceps', 'Triceps', 'Calves', 'Core', 'Full Body', 'Cardio']

/** Phase 2 swaps the generator applies so the second 4 weeks feel fresh. */
export const PHASE2_VARIATIONS: Record<string, string> = {
  'ex-bb-bench': 'ex-db-bench',
  'ex-incline-db-press': 'ex-incline-bb-bench',
  'ex-back-squat': 'ex-hack-squat',
  'ex-barbell-row': 'ex-cs-db-row',
  'ex-ohp': 'ex-seated-db-press',
  'ex-leg-press': 'ex-bulgarian-split-squat',
  'ex-seated-leg-curl': 'ex-lying-leg-curl',
  'ex-lateral-raise': 'ex-cable-lateral-raise',
  'ex-barbell-curl': 'ex-incline-db-curl',
  'ex-triceps-pushdown': 'ex-overhead-triceps-ext',
  'ex-cable-fly': 'ex-pec-deck',
  'ex-seated-cable-row': 'ex-single-arm-db-row',
  'ex-standing-calf': 'ex-seated-calf',
}
