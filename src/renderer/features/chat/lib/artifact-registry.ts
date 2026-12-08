import type {
  Artifact,
  ArtifactType,
} from "@renderer/features/chat/components/types";
import { MAC_AGENT_JOB_TOOLS } from "@renderer/features/chat/lib/mac-agent-job";

/**
 * Text is the reply. A card exists only if:
 *  - hitl — user must confirm, pick, or connect to finish an action they started
 *  - answer — the card is the reply (summary, Vercel status)
 *
 * Everything else is model evidence. Unknown tool = evidence.
 * Do not create-then-filter.
 *
 * `ARTIFACT_TYPE_REGISTRY` is `Record<ArtifactType, ArtifactTypeMeta>`, so a
 * new union member without an entry here is a TypeScript error.
 */
export type ArtifactRole = "evidence" | "answer" | "hitl";

export interface ArtifactTypeMeta {
  role: ArtifactRole;
  /** Tools that create this type. Required for answer + hitl (except connect_prompt). */
  tools?: readonly string[];
  /** For tool families named at runtime (one per connector tool). */
  toolPattern?: RegExp;
}

/**
 * Flow's connector write tools: `prepare_<provider>_<tool>`, e.g.
 * prepare_linear_create_issue. Native tools are camelCase, so they never match.
 */
export const CONNECTOR_WRITE_TOOL_PATTERN = /^prepare_[a-z0-9]+_[a-z0-9_]+$/;

/** Flow's tools on the user's Mac (mac_click, mac_paste, …): a held one is a card. */
export const MAC_TOOL_PATTERN = /^mac_[a-z]+$/;

export const ARTIFACT_TYPE_REGISTRY: Record<ArtifactType, ArtifactTypeMeta> = {
  calendar_events: { role: "evidence" },
  meetings: { role: "evidence" },
  provider_result: { role: "evidence" },
  meeting_summary: { role: "answer", tools: ["getMeetingSummary"] },
  vercel_deployment_status: {
    role: "answer",
    tools: ["listVercelDeployments", "getVercelDeployment"],
  },
  vercel_build_log_summary: {
    role: "answer",
    tools: ["getVercelDeploymentBuildLogs"],
  },
  vercel_runtime_incident_summary: {
    role: "answer",
    tools: ["getVercelRuntimeLogs"],
  },
  generated_file: { role: "answer", tools: ["createArtifact"] },
  // A job the turn started on the user's Mac, followed live until it ends.
  // Results without a jobId are hidden (artifact-filter).
  mac_agent_job: {
    role: "answer",
    tools: MAC_AGENT_JOB_TOOLS,
  },
  vercel_billing_summary: {
    role: "answer",
    tools: [
      "getVercelBillingCharges",
      "summarizeVercelBilling",
      "findVercelBillingOptimizationGaps",
    ],
  },
  task_suggestions: {
    role: "hitl",
    tools: ["getTaskSuggestions", "getMeetingTaskSuggestions"],
  },
  task_preview: {
    role: "hitl",
    tools: ["prepareCreateTask", "prepareUpdateTask", "prepareAssignTask"],
  },
  bulk_task_preview: {
    role: "hitl",
    tools: ["prepareBulkCreateTasks", "prepareBulkUpdateTasks"],
  },
  calendar_event_preview: {
    role: "hitl",
    tools: [
      "prepareCreateCalendarEvent",
      "prepareUpdateCalendarEvent",
      "prepareDeleteCalendarEvent",
    ],
  },
  booking_action_preview: {
    role: "hitl",
    tools: [
      "prepareCreateSchedulingLink",
      "prepareBookMeeting",
      "prepareCancelBooking",
      "prepareRescheduleBooking",
    ],
  },
  booking_reschedule_link: {
    role: "hitl",
    // Result override only: prepareRescheduleBooking returns it for Calendly.
  },
  schedule_preview: {
    role: "hitl",
    tools: ["prepareCreateSchedule"],
  },
  email_preview: {
    role: "hitl",
    tools: ["prepareCreateEmail"],
  },
  notion_page_preview: {
    role: "hitl",
    tools: ["prepareCreateNotionPage", "prepareUpdateNotionPage"],
  },
  connector_action_preview: {
    role: "hitl",
    toolPattern: CONNECTOR_WRITE_TOOL_PATTERN,
  },
  // Only results held for the user's OK show (artifact-filter hides the rest).
  mac_action: {
    role: "hitl",
    toolPattern: MAC_TOOL_PATTERN,
  },
  company_brain_preview: {
    role: "hitl",
    tools: [
      "prepareCompanyBrainIngestion",
      "prepareCompanyBrainCorrection",
      "prepareCompanyBrainRemoval",
    ],
  },
  implementation_preview: {
    role: "hitl",
    tools: ["prepareImplementTask"],
  },
  connect_prompt: {
    role: "hitl",
    // Result override only. Shown when the originating tool is hitl.
  },
  vercel_project_selection: {
    role: "hitl",
    tools: ["listVercelTeams", "listVercelProjects", "getVercelProject"],
  },
  disambiguation_prompt: {
    role: "hitl",
    tools: ["requestDisambiguation", "resolveDisambiguationSelection"],
  },
};

const REGISTRY_ENTRIES = Object.entries(ARTIFACT_TYPE_REGISTRY) as Array<
  [ArtifactType, ArtifactTypeMeta]
>;

export function getArtifactRole(type: ArtifactType): ArtifactRole {
  return ARTIFACT_TYPE_REGISTRY[type]?.role ?? "evidence";
}

function typesWhere(role: ArtifactRole): ArtifactType[] {
  return REGISTRY_ENTRIES.filter(([, meta]) => meta.role === role).map(
    ([type]) => type
  );
}

/** Result types that always show (hitl). */
export const ALWAYS_VISIBLE_RESULT_TYPES: ReadonlySet<string> = new Set(
  typesWhere("hitl")
);

/** Tools listed on hitl registry entries. */
export const ALWAYS_VISIBLE_TOOLS: ReadonlySet<string> = new Set(
  REGISTRY_ENTRIES.filter(([, meta]) => meta.role === "hitl").flatMap(
    ([, meta]) => meta.tools ?? []
  )
);

/** The type a tool family creates, for tools matched by a registry toolPattern. */
export function artifactTypeForToolPattern(
  toolName: string
): ArtifactType | undefined {
  return REGISTRY_ENTRIES.find(([, meta]) => meta.toolPattern?.test(toolName))?.[0];
}

/** Hitl tools by name or by a hitl entry's toolPattern. */
export function isAlwaysVisibleTool(toolName: string): boolean {
  if (ALWAYS_VISIBLE_TOOLS.has(toolName)) return true;
  const type = artifactTypeForToolPattern(toolName);
  return type !== undefined && getArtifactRole(type) === "hitl";
}

/** Answer + hitl types render inline. */
export const INLINE_ARTIFACT_TYPES_WITH_TRACE: ReadonlySet<Artifact["type"]> =
  new Set([...typesWhere("answer"), ...typesWhere("hitl")]);

/** Result.type may be adopted only for answer/hitl. */
export const RENDERABLE_ARTIFACT_TYPES: ReadonlySet<ArtifactType> = new Set(
  [...typesWhere("answer"), ...typesWhere("hitl")]
);

export function isEvidenceArtifactType(type: ArtifactType): boolean {
  return getArtifactRole(type) === "evidence";
}
