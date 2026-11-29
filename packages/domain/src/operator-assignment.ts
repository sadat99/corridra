import { z } from 'zod';

// ADR-094 (Option D rows 8, 9, 10 and 12). The inputs of team assignment, service targets and next actions. The database
// repeats every rule here and decides who may act; these schemas only refuse what cannot be right before a call is made.
const plainLine = /^[^\u0000-\u001f\u007f-\u009f\u2028\u2029]*$/;
const line = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .regex(plainLine, 'Write it on one line, with no line breaks or tabs');

/** One bulk assignment: 1 to 50 different missions, each with the version the person was looking at. */
export const bulkAssignCommand = z
  .object({
    commandId: z.uuid(),
    ownerId: z.uuid(),
    reason: line(10, 500),
    items: z
      .array(
        z
          .object({ missionId: z.uuid(), expectedVersion: z.int().positive().max(999999999) })
          .strict(),
      )
      .min(1)
      .max(50)
      .refine(
        (items) => new Set(items.map((item) => item.missionId)).size === items.length,
        'Each mission can be listed once',
      ),
  })
  .strict();

/** A service target (commitment time) and the target version the person was looking at (0 when none is set). */
export const serviceTargetCommand = z
  .object({
    commandId: z.uuid(),
    missionId: z.uuid(),
    expectedTargetVersion: z.int().min(0).max(999999999),
    targetAt: z.iso.datetime({ offset: true }),
    reason: line(10, 500),
  })
  .strict();

/** The next action and its due date on their own, with the mission version the person was looking at. */
export const nextActionCommand = z
  .object({
    commandId: z.uuid(),
    missionId: z.uuid(),
    expectedVersion: z.int().positive().max(999999999),
    nextAction: line(3, 300),
    dueAt: z.iso.datetime({ offset: true }),
    reason: line(3, 500),
  })
  .strict();

export const assignmentOutcomes = [
  'ASSIGNED',
  'STALE',
  'CLOSED',
  'UNCHANGED',
  'REFUSED',
  'NOT_FOUND',
] as const;
export type AssignmentOutcome = (typeof assignmentOutcomes)[number];
export type BulkAssignResult = {
  batchId: string;
  replayed: boolean;
  results: { missionId: string; outcome: AssignmentOutcome; version: number | null }[];
};
