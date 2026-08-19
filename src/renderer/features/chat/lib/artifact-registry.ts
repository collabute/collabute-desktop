import type {
  Artifact,
  ArtifactType,
} from "@renderer/features/chat/components/types";

/**
 * Single source of truth for per-artifact-type chat behavior.
 *
 * This metadata used to be hand-duplicated across several files: the
 * always-visible tool/result-type sets and the shouldHideArtifact switch in
 * artifact-filter.ts, the renderable-type set in artifact-type-resolver.ts,
 * plus the renderer's component switch and the tool→type map in
 * artifacts/types.ts. Adding a new artifact type (e.g. Notion) meant
 * touching every one of them, with no compile-time signal on a miss — the
 * miss just rendered the new type's card wrong.
 *
 * `ARTIFACT_TYPE_REGISTRY` is typed as `Record<ArtifactType, ArtifactTypeMeta>`,
 * so adding a member to the `ArtifactType` union without adding an entry here
 * is a TypeScript error. The derived constants below (`ALWAYS_VISIBLE_TOOLS`,
 * `ALWAYS_VISIBLE_RESULT_TYPES`, `INLINE_ARTIFACT_TYPES_WITH_TRACE`,
 * `RENDERABLE_ARTIFACT_TYPES`) keep their original names so call sites don't
 * need to change — only their source moved here.
 *
 * Intentionally NOT folded into this table:
 *  - The renderer's per-type card + prop-shaping switch
 *    (components/artifacts/artifact-renderer.tsx) — that's real per-type
 *    rendering logic, not set membership.
 *  - The full tool→type map (components/artifacts/types.ts#TOOL_TO_ARTIFACT_TYPE)
 *    — most of its ~70 entries just restate the "provider_result" default
 *    fallback for read-only tools. `tools` below only lists the tools tied
 *    to always-visible "prepare" types, used to derive ALWAYS_VISIBLE_TOOLS.
 *    artifact-registry.test.ts cross-checks these against
 *    TOOL_TO_ARTIFACT_TYPE so the two can't silently drift apart.
 */
export interface ArtifactTypeMeta {
  /**
   * A result whose `type` equals this artifact type is always shown to the
   * user (they must confirm, cancel, or connect), even over an error.
   * Feeds `ALWAYS_VISIBLE_RESULT_TYPES`.
   */
  alwaysVisible?: boolean;
  /**
   * Tool names whose "prepare"/action call should itself count as
   * always-visible, so an error surfaces the artifact before any result
   * carrying this type has arrived. Only meaningful alongside
   * `alwaysVisible: true`. Feeds `ALWAYS_VISIBLE_TOOLS`.
   */
  tools?: readonly string[];
  /** Renders inline (not collapsed under a trace row) when trace rows are visible. */
  inlineWithTrace?: boolean;
  /** May be adopted by resolveArtifactTypeForResult() from a raw result.type string. */
  renderable?: boolean;
  /**
   * Tools that map to this artifact type have no dedicated answer card —
   * their result is evidence for the model. Set on `provider_result` and
   * list dumps (meetings, calendar) so the assistant writes the reply.
   */
  hideAsProviderResult?: boolean;
}

export const ARTIFACT_TYPE_REGISTRY: Record<ArtifactType, ArtifactTypeMeta> = {
  calendar_events: { renderable: true, hideAsProviderResult: true },
  meetings: { renderable: true, hideAsProviderResult: true },
  meeting_summary: { renderable: true, inlineWithTrace: true },
  task_suggestions: { renderable: true, inlineWithTrace: true },
  task_preview: {
    renderable: true,
    inlineWithTrace: true,
    alwaysVisible: true,
    tools: ["prepareCreateTask", "prepareUpdateTask", "prepareAssignTask"],
  },
  bulk_task_preview: {
    renderable: true,
    inlineWithTrace: true,
    alwaysVisible: true,
    tools: ["prepareBulkCreateTasks", "prepareBulkUpdateTasks"],
  },
  calendar_event_preview: {
    renderable: true,
    inlineWithTrace: true,
    alwaysVisible: true,
    tools: ["prepareCreateCalendarEvent", "prepareUpdateCalendarEvent"],
  },
  schedule_preview: {
    renderable: true,
    inlineWithTrace: true,
    alwaysVisible: true,
    tools: ["prepareCreateSchedule"],
  },
  email_preview: {
    renderable: true,
    inlineWithTrace: true,
    alwaysVisible: true,
    tools: ["prepareCreateEmail"],
  },
  notion_page_preview: {
    renderable: true,
    inlineWithTrace: true,
    alwaysVisible: true,
    tools: ["prepareCreateNotionPage", "prepareUpdateNotionPage"],
  },
  company_brain_preview: {
    renderable: true,
    inlineWithTrace: true,
    alwaysVisible: true,
    tools: [
      "prepareCompanyBrainIngestion",
      "prepareCompanyBrainCorrection",
      "prepareCompanyBrainRemoval",
    ],
  },
  implementation_preview: {
    renderable: true,
    inlineWithTrace: true,
    alwaysVisible: true,
    tools: ["prepareImplementTask"],
  },
  connect_prompt: {
    renderable: true,
    inlineWithTrace: true,
    alwaysVisible: true,
    // No dedicated tool: this type is inferred dynamically from any
    // read/action tool's result carrying `notConnected: true`.
  },
  vercel_project_selection: { renderable: true },
  vercel_deployment_status: { renderable: true, inlineWithTrace: true },
  vercel_build_log_summary: { renderable: true, inlineWithTrace: true },
  vercel_runtime_incident_summary: { renderable: true, inlineWithTrace: true },
  vercel_billing_summary: { renderable: true, inlineWithTrace: true },
  provider_result: { renderable: true, hideAsProviderResult: true },
  disambiguation_prompt: {
    renderable: true,
    inlineWithTrace: true,
    alwaysVisible: true,
    tools: ["requestDisambiguation", "resolveDisambiguationSelection"],
  },
};

const REGISTRY_ENTRIES = Object.entries(ARTIFACT_TYPE_REGISTRY) as Array<
  [ArtifactType, ArtifactTypeMeta]
>;

function typesWhere(
  predicate: (meta: ArtifactTypeMeta) => boolean | undefined
): ArtifactType[] {
  return REGISTRY_ENTRIES.filter(([, meta]) => predicate(meta)).map(
    ([type]) => type
  );
}

/** Result types that always show their artifact. Derived from `alwaysVisible`. */
export const ALWAYS_VISIBLE_RESULT_TYPES: ReadonlySet<string> = new Set(
  typesWhere((meta) => meta.alwaysVisible)
);

/** Tool names tied to an always-visible artifact type. Derived from `tools`. */
export const ALWAYS_VISIBLE_TOOLS: ReadonlySet<string> = new Set(
  REGISTRY_ENTRIES.filter(([, meta]) => meta.alwaysVisible).flatMap(
    ([, meta]) => meta.tools ?? []
  )
);

/** Artifact types that render inline instead of collapsing under a trace row. */
export const INLINE_ARTIFACT_TYPES_WITH_TRACE: ReadonlySet<Artifact["type"]> =
  new Set(typesWhere((meta) => meta.inlineWithTrace));

/** Artifact types resolveArtifactTypeForResult() may adopt from a raw result. */
export const RENDERABLE_ARTIFACT_TYPES: ReadonlySet<ArtifactType> = new Set(
  typesWhere((meta) => meta.renderable)
);

/** Whether artifacts of this type should hide as generic background noise by default. */
export function isHiddenAsProviderResult(type: ArtifactType): boolean {
  return ARTIFACT_TYPE_REGISTRY[type]?.hideAsProviderResult === true;
}
