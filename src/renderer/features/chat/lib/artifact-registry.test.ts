import { describe, expect, it } from "bun:test";
import {
  ALWAYS_VISIBLE_RESULT_TYPES,
  ALWAYS_VISIBLE_TOOLS,
  ARTIFACT_TYPE_REGISTRY,
  INLINE_ARTIFACT_TYPES_WITH_TRACE,
  RENDERABLE_ARTIFACT_TYPES,
  isHiddenAsProviderResult,
} from "./artifact-registry";
import {
  TOOL_TO_ARTIFACT_TYPE,
  getArtifactType,
} from "@renderer/features/chat/components/artifacts/types";
import type { ArtifactType } from "@renderer/features/chat/components/types";

const sorted = (values: Iterable<string>) => [...values].sort();

// Frozen snapshots of the membership these sets had before the registry
// existed (artifact-filter.ts / artifact-type-resolver.ts, pre-refactor).
// If one of these fails, either the refactor introduced a behavior change,
// or the registry was intentionally updated and this snapshot needs a
// matching, deliberate edit — never the other way around.

const EXPECTED_ALWAYS_VISIBLE_TOOLS = [
  "prepareCreateTask",
  "prepareBulkCreateTasks",
  "prepareBulkUpdateTasks",
  "prepareUpdateTask",
  "prepareAssignTask",
  "prepareCreateCalendarEvent",
  "prepareUpdateCalendarEvent",
  "prepareCreateSchedule",
  "prepareCreateEmail",
  "prepareCreateNotionPage",
  "prepareUpdateNotionPage",
  "prepareCompanyBrainIngestion",
  "prepareCompanyBrainCorrection",
  "prepareCompanyBrainRemoval",
  "prepareImplementTask",
  "requestDisambiguation",
  "resolveDisambiguationSelection",
];

const EXPECTED_ALWAYS_VISIBLE_RESULT_TYPES = [
  "task_preview",
  "bulk_task_preview",
  "calendar_event_preview",
  "schedule_preview",
  "email_preview",
  "notion_page_preview",
  "company_brain_preview",
  "implementation_preview",
  "disambiguation_prompt",
  "connect_prompt",
];

const EXPECTED_INLINE_ARTIFACT_TYPES_WITH_TRACE = [
  "meeting_summary",
  "task_suggestions",
  "task_preview",
  "bulk_task_preview",
  "calendar_event_preview",
  "schedule_preview",
  "email_preview",
  "notion_page_preview",
  "company_brain_preview",
  "implementation_preview",
  "connect_prompt",
  "disambiguation_prompt",
  "vercel_deployment_status",
  "vercel_build_log_summary",
  "vercel_runtime_incident_summary",
  "vercel_billing_summary",
];

const EXPECTED_RENDERABLE_ARTIFACT_TYPES = [
  "calendar_events",
  "meetings",
  "meeting_summary",
  "task_suggestions",
  "task_preview",
  "bulk_task_preview",
  "calendar_event_preview",
  "schedule_preview",
  "email_preview",
  "notion_page_preview",
  "company_brain_preview",
  "implementation_preview",
  "connect_prompt",
  "vercel_project_selection",
  "vercel_deployment_status",
  "vercel_build_log_summary",
  "vercel_runtime_incident_summary",
  "vercel_billing_summary",
  "provider_result",
  "disambiguation_prompt",
];

describe("artifact-registry derived sets match pre-refactor membership", () => {
  it("ALWAYS_VISIBLE_TOOLS", () => {
    expect(sorted(ALWAYS_VISIBLE_TOOLS)).toEqual(
      sorted(EXPECTED_ALWAYS_VISIBLE_TOOLS)
    );
  });

  it("ALWAYS_VISIBLE_RESULT_TYPES", () => {
    expect(sorted(ALWAYS_VISIBLE_RESULT_TYPES)).toEqual(
      sorted(EXPECTED_ALWAYS_VISIBLE_RESULT_TYPES)
    );
  });

  it("INLINE_ARTIFACT_TYPES_WITH_TRACE", () => {
    expect(sorted(INLINE_ARTIFACT_TYPES_WITH_TRACE)).toEqual(
      sorted(EXPECTED_INLINE_ARTIFACT_TYPES_WITH_TRACE)
    );
  });

  it("RENDERABLE_ARTIFACT_TYPES", () => {
    expect(sorted(RENDERABLE_ARTIFACT_TYPES)).toEqual(
      sorted(EXPECTED_RENDERABLE_ARTIFACT_TYPES)
    );
  });

  it("hides list-dump types as background evidence", () => {
    expect(isHiddenAsProviderResult("provider_result")).toBe(true);
    expect(isHiddenAsProviderResult("meetings")).toBe(true);
    expect(isHiddenAsProviderResult("calendar_events")).toBe(true);
    expect(isHiddenAsProviderResult("meeting_summary")).toBe(false);
    expect(isHiddenAsProviderResult("connect_prompt")).toBe(false);
  });
});

describe("registry `tools` fields stay in sync with TOOL_TO_ARTIFACT_TYPE", () => {
  it("every registry tool maps to its declared artifact type in TOOL_TO_ARTIFACT_TYPE", () => {
    for (const [type, meta] of Object.entries(ARTIFACT_TYPE_REGISTRY) as Array<
      [ArtifactType, (typeof ARTIFACT_TYPE_REGISTRY)[ArtifactType]]
    >) {
      for (const tool of meta.tools ?? []) {
        expect(getArtifactType(tool)).toBe(type);
      }
    }
  });

  it("every tool mapped to an always-visible type in TOOL_TO_ARTIFACT_TYPE is listed in that type's registry entry", () => {
    for (const [tool, type] of Object.entries(TOOL_TO_ARTIFACT_TYPE)) {
      const meta = ARTIFACT_TYPE_REGISTRY[type];
      if (!meta?.alwaysVisible) continue;
      expect(meta.tools ?? []).toContain(tool);
    }
  });
});
