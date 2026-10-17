import { describe, expect, it } from "bun:test";
import {
  ALWAYS_VISIBLE_RESULT_TYPES,
  ALWAYS_VISIBLE_TOOLS,
  ARTIFACT_TYPE_REGISTRY,
  INLINE_ARTIFACT_TYPES_WITH_TRACE,
  RENDERABLE_ARTIFACT_TYPES,
  getArtifactRole,
  isEvidenceArtifactType,
} from "./artifact-registry";
import {
  TOOL_TO_ARTIFACT_TYPE,
  getArtifactType,
} from "@renderer/features/chat/components/artifacts/types";
import type { ArtifactType } from "@renderer/features/chat/components/types";
import { shouldCreateArtifactForTool } from "./artifact-filter";

const sorted = (values: Iterable<string>) => [...values].sort();

const ARTIFACT_TYPES = Object.keys(ARTIFACT_TYPE_REGISTRY) as ArtifactType[];

const EXPECTED_HITL_TOOLS = [
  "prepareCreateTask",
  "prepareBulkCreateTasks",
  "prepareBulkUpdateTasks",
  "prepareUpdateTask",
  "prepareAssignTask",
  "prepareCreateCalendarEvent",
  "prepareUpdateCalendarEvent",
  "prepareDeleteCalendarEvent",
  "prepareCreateSchedulingLink",
  "prepareBookMeeting",
  "prepareCancelBooking",
  "prepareRescheduleBooking",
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
  "getTaskSuggestions",
  "getMeetingTaskSuggestions",
  "listVercelTeams",
  "listVercelProjects",
  "getVercelProject",
];

const EXPECTED_ANSWER_TOOLS = [
  "getMeetingSummary",
  "listVercelDeployments",
  "getVercelDeployment",
  "getVercelDeploymentBuildLogs",
  "getVercelRuntimeLogs",
  "getVercelBillingCharges",
  "summarizeVercelBilling",
  "findVercelBillingOptimizationGaps",
  "createArtifact",
];

describe("artifact-registry roles", () => {
  it("assigns every ArtifactType a role", () => {
    for (const type of ARTIFACT_TYPES) {
      expect(["evidence", "answer", "hitl"]).toContain(getArtifactRole(type));
    }
  });

  it("snapshots hitl tools", () => {
    expect(sorted(ALWAYS_VISIBLE_TOOLS)).toEqual(sorted(EXPECTED_HITL_TOOLS));
  });

  it("snapshots answer + hitl tools", () => {
    const mappedTools = Object.keys(TOOL_TO_ARTIFACT_TYPE);
    expect(sorted(mappedTools)).toEqual(
      sorted([...EXPECTED_HITL_TOOLS, ...EXPECTED_ANSWER_TOOLS])
    );
  });

  it("treats unknown tools as evidence and does not create", () => {
    expect(getArtifactType("someBrandNewTool")).toBe("provider_result");
    expect(isEvidenceArtifactType(getArtifactType("someBrandNewTool"))).toBe(
      true
    );
    expect(shouldCreateArtifactForTool("someBrandNewTool")).toBe(false);
    expect(shouldCreateArtifactForTool("confirmAction")).toBe(false);
    expect(shouldCreateArtifactForTool("prepareSendTeamsMessage")).toBe(false);
  });

  it("derives always-visible result types from hitl roles", () => {
    expect(ALWAYS_VISIBLE_RESULT_TYPES.has("connect_prompt")).toBe(true);
    expect(ALWAYS_VISIBLE_RESULT_TYPES.has("task_suggestions")).toBe(true);
    expect(ALWAYS_VISIBLE_RESULT_TYPES.has("vercel_project_selection")).toBe(
      true
    );
    expect(ALWAYS_VISIBLE_RESULT_TYPES.has("meetings")).toBe(false);
    expect(ALWAYS_VISIBLE_RESULT_TYPES.has("provider_result")).toBe(false);
  });

  it("inlines only answer and hitl types", () => {
    expect(INLINE_ARTIFACT_TYPES_WITH_TRACE.has("meeting_summary")).toBe(true);
    expect(INLINE_ARTIFACT_TYPES_WITH_TRACE.has("task_preview")).toBe(true);
    expect(INLINE_ARTIFACT_TYPES_WITH_TRACE.has("meetings")).toBe(false);
    expect(INLINE_ARTIFACT_TYPES_WITH_TRACE.has("calendar_events")).toBe(false);
    expect(INLINE_ARTIFACT_TYPES_WITH_TRACE.has("provider_result")).toBe(false);
  });

  it("marks only answer and hitl as renderable", () => {
    expect(RENDERABLE_ARTIFACT_TYPES.has("meeting_summary")).toBe(true);
    expect(RENDERABLE_ARTIFACT_TYPES.has("connect_prompt")).toBe(true);
    expect(RENDERABLE_ARTIFACT_TYPES.has("meetings")).toBe(false);
    expect(RENDERABLE_ARTIFACT_TYPES.has("calendar_events")).toBe(false);
    expect(RENDERABLE_ARTIFACT_TYPES.has("provider_result")).toBe(false);
  });
});

describe("registry tools stay in sync with TOOL_TO_ARTIFACT_TYPE", () => {
  it("every registry tool maps to its declared artifact type", () => {
    for (const [type, meta] of Object.entries(ARTIFACT_TYPE_REGISTRY) as Array<
      [ArtifactType, (typeof ARTIFACT_TYPE_REGISTRY)[ArtifactType]]
    >) {
      for (const tool of meta.tools ?? []) {
        expect(getArtifactType(tool)).toBe(type);
      }
    }
  });

  it("every mapped tool is listed on an answer or hitl registry entry", () => {
    for (const [tool, type] of Object.entries(TOOL_TO_ARTIFACT_TYPE)) {
      const meta = ARTIFACT_TYPE_REGISTRY[type];
      expect(meta.role === "answer" || meta.role === "hitl").toBe(true);
      expect(meta.tools ?? []).toContain(tool);
    }
  });
});
