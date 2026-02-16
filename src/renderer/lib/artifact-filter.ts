import type { ToolResultInfo } from "../../shared/types";

/**
 * Determines if an artifact should be hidden from the user based on its result.
 * Hides artifacts that return empty results, errors, or irrelevant connection status.
 *
 * @param toolName - The name of the tool that was called
 * @param result - The tool result data
 * @returns true if the artifact should be hidden, false otherwise
 */
export function shouldHideArtifact(
  toolName: string,
  result: ToolResultInfo["result"]
): boolean {
  // Always show artifacts with errors if they're user-facing actions
  // But hide background tool calls that failed

  // Check for error states
  if (result.error) {
    // Hide errors from background tool calls
    // Keep errors for explicitly requested tools (user will see them in the response)
    return true;
  }

  // Check result type and content
  switch (result.type) {
    case "meetings": {
      // Hide if meetings array is empty
      const meetings = result.meetings;
      if (Array.isArray(meetings) && meetings.length === 0) {
        return true;
      }
      return false;
    }

    case "product_insights": {
      // Hide if insights array is empty
      const insights = result.insights;
      if (Array.isArray(insights) && insights.length === 0) {
        return true;
      }
      // Also check if it's an array directly
      if (Array.isArray(result) && result.length === 0) {
        return true;
      }
      return false;
    }

    case "build_recommendations": {
      // Hide if recommendations array is empty
      const recommendations = result.recommendations;
      if (Array.isArray(recommendations) && recommendations.length === 0) {
        return true;
      }
      return false;
    }

    case "feedback_search": {
      // Hide if results array is empty
      const results = result.results;
      if (Array.isArray(results) && results.length === 0) {
        return true;
      }
      return false;
    }

    case "project_status": {
      // Hide if not connected (unless user explicitly asked about connection)
      // For now, hide all notConnected statuses as they're usually background checks
      if (result.notConnected === true) {
        return true;
      }
      return false;
    }

    case "calendar_events": {
      // Hide if events array is empty
      const events = result.events;
      if (Array.isArray(events) && events.length === 0) {
        return true;
      }
      return false;
    }

    case "task_suggestions": {
      // Always show task suggestions - they're user-facing actions
      return false;
    }

    case "task_preview":
    case "bulk_task_preview":
    case "calendar_event_preview":
    case "email_preview": {
      // Always show - user must confirm or cancel
      return false;
    }

    default:
      // For unknown types, be conservative and show them
      // Unless there's an explicit error
      return false;
  }
}
