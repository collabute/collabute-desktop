import { useEffect, useState, useCallback } from "react";
import {
  SpinnerIcon,
  CalendarIcon,
  CaretDownIcon,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { MeetingCard } from "./meeting-card";
import type {
  MeetingListItem,
  MeetingListResponse,
  MeetingStatus,
} from "../../../shared/types";

interface MeetingsViewProps {
  onSelectMeeting: (meetingId: string) => void;
}

type StatusFilter = "all" | MeetingStatus;

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All Meetings" },
  { value: "COMPLETED", label: "Completed" },
  { value: "PROCESSING", label: "Processing" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "FAILED", label: "Failed" },
];

export function MeetingsView({ onSelectMeeting }: MeetingsViewProps) {
  const [meetings, setMeetings] = useState<MeetingListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const fetchMeetings = useCallback(async () => {
    setIsLoading(true);
    try {
      const query = {
        page,
        limit: 20,
        ...(statusFilter !== "all" && { status: statusFilter }),
      };
      const response: MeetingListResponse =
        await window.collabute.meetings.list(query);
      setMeetings(response.meetings);
      setTotalPages(response.totalPages);
      setTotal(response.total);
    } catch (error) {
      console.error("[MeetingsView] Error fetching meetings:", error);
    } finally {
      setIsLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    fetchMeetings();
  }, [fetchMeetings]);

  // Reset page when filter changes
  useEffect(() => {
    setPage(1);
  }, [statusFilter]);

  const selectedFilterLabel =
    STATUS_OPTIONS.find((o) => o.value === statusFilter)?.label ?? "All";

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-border">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-semibold text-foreground">Meetings</h1>
          {!isLoading && (
            <span className="text-sm text-muted-foreground">
              {total} {total === 1 ? "meeting" : "meetings"}
            </span>
          )}
        </div>

        {/* Filter dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowFilterMenu(!showFilterMenu)}
            className={cn(
              "flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm",
              "border border-border bg-card hover:bg-muted transition-colors"
            )}
          >
            {selectedFilterLabel}
            <CaretDownIcon weight="fill" className="w-4 h-4" />
          </button>

          {showFilterMenu && (
            <div className="absolute right-0 top-full mt-1 w-40 rounded-lg border border-border bg-card shadow-lg z-50">
              {STATUS_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setStatusFilter(option.value);
                    setShowFilterMenu(false);
                  }}
                  className={cn(
                    "w-full px-3 py-2 text-left text-sm hover:bg-muted transition-colors",
                    "first:rounded-t-lg last:rounded-b-lg",
                    statusFilter === option.value &&
                      "text-primary font-medium bg-primary/5"
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16">
            <SpinnerIcon className="w-8 h-8 animate-spin text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">
              Loading meetings...
            </p>
          </div>
        ) : meetings.length === 0 ? (
          <EmptyState statusFilter={statusFilter} />
        ) : (
          <div className="space-y-3 max-w-3xl mx-auto">
            {meetings.map((meeting) => (
              <MeetingCard
                key={meeting.id}
                meeting={meeting}
                onClick={() => onSelectMeeting(meeting.id)}
              />
            ))}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className={cn(
                    "px-3 py-1.5 text-sm rounded-lg border border-border",
                    "hover:bg-muted transition-colors",
                    page === 1 && "opacity-50 cursor-not-allowed"
                  )}
                >
                  Previous
                </button>
                <span className="text-sm text-muted-foreground">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className={cn(
                    "px-3 py-1.5 text-sm rounded-lg border border-border",
                    "hover:bg-muted transition-colors",
                    page === totalPages && "opacity-50 cursor-not-allowed"
                  )}
                >
                  Next
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyState({ statusFilter }: { statusFilter: StatusFilter }) {
  const message =
    statusFilter === "all"
      ? "No meetings yet. Start a recording to create your first meeting."
      : `No ${statusFilter.toLowerCase().replace("_", " ")} meetings.`;

  return (
    <div className="flex flex-col items-center justify-center py-16">
      <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
        <CalendarIcon weight="fill" className="w-8 h-8 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-medium text-foreground mb-1">No meetings</h3>
      <p className="text-sm text-muted-foreground text-center max-w-sm">
        {message}
      </p>
    </div>
  );
}
