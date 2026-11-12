import { describe, expect, it } from "bun:test";
import {
  ALWAYS_VISIBLE_RESULT_TYPES,
  ALWAYS_VISIBLE_TOOLS,
  ARTIFACT_TYPE_REGISTRY,
  INLINE_ARTIFACT_TYPES_WITH_TRACE,
  RENDERABLE_ARTIFACT_TYPES,
  getArtifactRole,
  isAlwaysVisibleTool,
  isEvidenceArtifactType,
} from "./artifact-registry";
import {
  TOOL_TO_ARTIFACT_TYPE,
  getArtifactType,
} from "@renderer/features/chat/components/artifacts/types";
import type { ArtifactType } from "@renderer/features/chat/components/types";
import { shouldCreateArtifactForTool, shouldHideArtifact } from "./artifact-filter";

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
  "delegateToAgent",
  "followUpAgentJob",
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

describe("connector write tools", () => {
  it("map prepare_<provider>_<tool> to the connector action preview", () => {
    for (const tool of [
      "prepare_linear_create_issue",
      "prepare_linear_update_issue",
      "prepare_slack_send_message",
    ]) {
      expect(getArtifactType(tool)).toBe("connector_action_preview");
      expect(shouldCreateArtifactForTool(tool)).toBe(true);
      expect(isAlwaysVisibleTool(tool)).toBe(true);
    }
  });

  it("leave camelCase native tools and odd names alone", () => {
    for (const tool of [
      "prepareCreateTask",
      "prepare_",
      "prepare_linear",
      "prepare_Linear_create_issue",
      "linear.create_issue",
    ]) {
      expect(getArtifactType(tool)).not.toBe("connector_action_preview");
    }
  });

  it("keeps a not-connected prompt from a connector write visible", () => {
    expect(
      shouldHideArtifact("prepare_linear_create_issue", {
        type: "connect_prompt",
        integrationType: "linear",
      })
    ).toBe(false);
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

describe("Mac job tools", () => {
  it("map to the live job card as an answer", () => {
    for (const tool of ["delegateToAgent", "followUpAgentJob"]) {
      expect(getArtifactType(tool)).toBe("mac_agent_job");
      expect(shouldCreateArtifactForTool(tool)).toBe(true);
    }
    expect(getArtifactRole("mac_agent_job")).toBe("answer");
  });

  it("keep their other tools as evidence", () => {
    for (const tool of [
      "steerAgentJob",
      "answerAgentJob",
      "stopAgentJob",
      "checkAgentJob",
    ]) {
      expect(shouldCreateArtifactForTool(tool)).toBe(false);
    }
  });

  it("show a card only for a result with a jobId", () => {
    expect(
      shouldHideArtifact("delegateToAgent", {
        started: true,
        jobId: "job-1",
      } as never)
    ).toBe(false);
    expect(
      shouldHideArtifact("followUpAgentJob", {
        started: false,
        steered: true,
      } as never)
    ).toBe(true);
  });
});
