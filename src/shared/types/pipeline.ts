import { z } from 'zod'
import { IdSchema } from './client'

/** Names usable as env vars, secret names and job ids. */
const KEY = /^[A-Za-z_][A-Za-z0-9_-]*$/

export const PipelineConditionSchema = z.enum(['success', 'failure', 'always'])
export type PipelineCondition = z.infer<typeof PipelineConditionSchema>

export const PipelineStepDefSchema = z.object({
  name: z.string().min(1),
  run: z.string().min(1),
  env: z.record(z.string(), z.string()),
  if: PipelineConditionSchema,
  timeoutMinutes: z.number().positive().nullable(),
  continueOnError: z.boolean(),
  /**
   * Credentials of the `runs-on` connection this step uses: `sudo` (its sudo
   * password, or passwordless sudo) and `git` (its Git key or user/password).
   */
  auth: z.array(z.enum(['sudo', 'git']))
})
export type PipelineStepDef = z.infer<typeof PipelineStepDefSchema>

export const PipelineJobDefSchema = z.object({
  id: z.string().regex(KEY),
  name: z.string().min(1),
  /** Connection names or ids, resolved by the main process at run time. */
  runsOn: z.array(z.string().min(1)).min(1),
  needs: z.array(z.string()),
  env: z.record(z.string(), z.string()),
  if: PipelineConditionSchema,
  timeoutMinutes: z.number().positive().nullable(),
  /** Pause before the job until someone approves; texts may use ${{ }} expressions. */
  approval: z
    .object({
      message: z.string(),
      /** A value the approver may change; becomes `${{ approval.<name> }}` and a job output. */
      edit: z
        .object({
          name: z.string().regex(KEY),
          label: z.string(),
          value: z.string(),
          pattern: z.string().nullable()
        })
        .nullable()
    })
    .nullable(),
  steps: z.array(PipelineStepDefSchema).min(1)
})
export type PipelineJobDef = z.infer<typeof PipelineJobDefSchema>

export const PipelinePollSchema = z.object({
  runsOn: z.string().min(1),
  path: z.string().min(1),
  branch: z.string().min(1),
  intervalMinutes: z.number().int().min(1)
})
export type PipelinePoll = z.infer<typeof PipelinePollSchema>

export const PipelineInputDefSchema = z.object({
  id: z.string().regex(KEY),
  description: z.string(),
  options: z.array(z.string()),
  default: z.string().nullable(),
  required: z.boolean()
})
export type PipelineInputDef = z.infer<typeof PipelineInputDefSchema>

export const PipelineDefinitionSchema = z.object({
  name: z.string().min(1),
  inputs: z.array(PipelineInputDefSchema),
  env: z.record(z.string(), z.string()),
  schedule: z.array(z.string()),
  poll: PipelinePollSchema.nullable(),
  jobs: z.array(PipelineJobDefSchema).min(1),
  /** Secret names the YAML references via ${{ secrets.X }}. */
  secrets: z.array(z.string().regex(KEY))
})
export type PipelineDefinition = z.infer<typeof PipelineDefinitionSchema>

export type PipelineIssueCode =
  | 'syntax'
  | 'root'
  | 'itemText'
  | 'textOrList'
  | 'envMap'
  | 'envName'
  | 'value'
  | 'condition'
  | 'positive'
  | 'triggerForm'
  | 'triggers'
  | 'unknownTrigger'
  | 'scheduleList'
  | 'cron'
  | 'poll'
  | 'required'
  | 'step'
  | 'unknownKey'
  | 'job'
  | 'steps'
  | 'jobs'
  | 'jobId'
  | 'unknownJob'
  | 'cycle'
  | 'input'
  | 'unknownInput'
  | 'needsRef'
  | 'approvalEdit'
  | 'auth'
  | 'pattern'

export const PipelineIssueSchema = z.object({
  /** English, for logs and the main process. */
  message: z.string(),
  /** Where in the YAML (e.g. `jobs.deploy.needs`); empty for syntax errors. */
  path: z.string(),
  code: z.custom<PipelineIssueCode>((v) => typeof v === 'string'),
  value: z.string().nullable(),
  line: z.number().int().nullable()
})
export type PipelineIssue = z.infer<typeof PipelineIssueSchema>

export type PipelineParseResult =
  | { ok: true; definition: PipelineDefinition }
  | { ok: false; issues: PipelineIssue[] }

export const PipelineSchema = z.object({
  id: IdSchema,
  name: z.string(),
  yaml: z.string(),
  /** Schedule/poll triggers fire only when enabled (off by default). */
  triggersEnabled: z.boolean(),
  /** Secret names that have a value in the vault — never the values. */
  secretNames: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string()
})
export type Pipeline = z.infer<typeof PipelineSchema>

export const SavePipelineInputSchema = z.object({
  id: IdSchema.optional(),
  yaml: z.string().min(1).max(200_000),
  triggersEnabled: z.boolean()
})
export type SavePipelineInput = z.infer<typeof SavePipelineInputSchema>

export const SetPipelineSecretInputSchema = z.object({
  pipelineId: IdSchema,
  name: z.string().regex(KEY).max(100),
  /** Empty string deletes the secret. */
  value: z.string().max(20_000)
})
export type SetPipelineSecretInput = z.infer<typeof SetPipelineSecretInputSchema>

export const PipelineTriggerSchema = z.enum(['manual', 'schedule', 'poll'])
export type PipelineTrigger = z.infer<typeof PipelineTriggerSchema>

export const PipelineRunStatusSchema = z.enum([
  'queued',
  'running',
  'success',
  'failed',
  'cancelled',
  'skipped'
])
export type PipelineRunStatus = z.infer<typeof PipelineRunStatusSchema>

export const PipelineRunStepSchema = z.object({
  /** `${jobId}:${target}:${index}` — unique within a run. */
  key: z.string(),
  jobId: z.string(),
  target: z.string(),
  index: z.number().int(),
  name: z.string(),
  status: PipelineRunStatusSchema,
  exitCode: z.number().int().nullable(),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  log: z.string()
})
export type PipelineRunStep = z.infer<typeof PipelineRunStepSchema>

export const PipelineRunSchema = z.object({
  id: IdSchema,
  pipelineId: IdSchema,
  trigger: PipelineTriggerSchema,
  status: PipelineRunStatusSchema,
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  error: z.string().nullable(),
  inputs: z.record(z.string(), z.string()),
  /** Set while the run waits for someone to approve a job (memory only). */
  pendingApproval: z
    .object({
      jobId: z.string(),
      message: z.string(),
      edit: z
        .object({
          name: z.string(),
          label: z.string(),
          value: z.string(),
          pattern: z.string().nullable()
        })
        .nullable()
    })
    .nullable(),
  /** Who started it: the person (manual) or the commit author (poll); null for schedules. */
  actor: z.string().nullable()
})
export type PipelineRun = z.infer<typeof PipelineRunSchema>

export const RunPipelineInputSchema = z.object({
  id: IdSchema,
  inputs: z.record(z.string().max(100), z.string().max(1000)).default({})
})
export type RunPipelineInput = z.infer<typeof RunPipelineInputSchema>

export const ApprovePipelineRunInputSchema = z.object({
  runId: IdSchema,
  approved: z.boolean(),
  /** The edited value, when the approval has `edit`. */
  value: z.string().max(200).optional()
})
export type ApprovePipelineRunInput = z.infer<typeof ApprovePipelineRunInputSchema>

export type PipelineRunDetail = PipelineRun & {
  definition: PipelineDefinition
  steps: PipelineRunStep[]
}

export type PipelineRunEvent =
  | { type: 'run'; run: PipelineRun }
  | { type: 'step'; step: Omit<PipelineRunStep, 'log'> }
  | { type: 'log'; key: string; chunk: string }

export type PipelineRunEventPayload = { runId: string; pipelineId: string; event: PipelineRunEvent }

/** What the close-warning needs to know. */
export type PipelineActivity = { running: number; activeTriggers: number }

export type PipelineApprovalEdit = NonNullable<NonNullable<PipelineJobDef['approval']>['edit']>

// --- North Server API (organization workspaces) ---

export const SavePipelineBodySchema = z.object({
  name: z.string().min(1).max(200),
  yaml: z.string().max(200_000),
  triggersEnabled: z.boolean()
})
export type SavePipelineBody = z.infer<typeof SavePipelineBodySchema>

export const CreatePipelineRunBodySchema = z.object({
  pipelineId: IdSchema,
  trigger: PipelineTriggerSchema,
  definition: z.record(z.string(), z.unknown()),
  inputs: z.record(z.string().max(100), z.string().max(1000)).default({}),
  steps: z.array(PipelineRunStepSchema).max(2000),
  /** Commit author of a poll run; manual runs are signed by the server with the user's name. */
  actor: z.string().max(200).nullable().default(null)
})
export type CreatePipelineRunBody = z.infer<typeof CreatePipelineRunBodySchema>

export const PipelineRunStepsBodySchema = z.object({
  steps: z.array(PipelineRunStepSchema).max(2000)
})

export const FinishPipelineRunBodySchema = z.object({
  status: PipelineRunStatusSchema,
  error: z.string().max(2000).nullable()
})

/**
 * Which tag/commit a git checkout on a server is on (e.g. /var/www/html/wms-api).
 * Kept per connection in the workspace, so the whole team sees the last read.
 */
export const AppVersionSchema = z.object({
  id: IdSchema,
  connectionId: IdSchema,
  label: z.string(),
  path: z.string(),
  /** Tag on HEAD, or null when HEAD has no tag. */
  ref: z.string().nullable(),
  /** Short commit of HEAD. */
  sha: z.string().nullable(),
  /** Branch, when HEAD is on one. */
  branch: z.string().nullable(),
  /** Why the last read failed (not a git checkout, no access…). */
  error: z.string().nullable(),
  checkedAt: z.string().nullable(),
  checkedBy: z.string().nullable()
})
export type AppVersion = z.infer<typeof AppVersionSchema>

export const CreateAppVersionInputSchema = z.object({
  connectionId: IdSchema,
  label: z.string().trim().min(1).max(60),
  path: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .refine((p) => p.startsWith('/') || p.startsWith('~'), 'Use an absolute path')
})
export type CreateAppVersionInput = z.infer<typeof CreateAppVersionInputSchema>

export const AppVersionReadingSchema = z.object({
  ref: z.string().max(200).nullable(),
  sha: z.string().max(64).nullable(),
  branch: z.string().max(200).nullable(),
  error: z.string().max(500).nullable()
})
export type AppVersionReading = z.infer<typeof AppVersionReadingSchema>
