import { AnimatePresence } from 'framer-motion';
import type { Artifact, CalendarEventArtifactData, MeetingArtifactData, MeetingSummaryArtifactData } from '../types';
import { LoadingArtifact } from './loading-artifact';
import { CalendarEventsCard } from './calendar-events-card';
import { MeetingsCard } from './meetings-card';
import { MeetingSummaryCard } from './meeting-summary-card';

interface ArtifactRendererProps {
  artifact: Artifact;
  onViewMeeting?: (meetingId: string) => void;
}

export function ArtifactRenderer({ artifact, onViewMeeting }: ArtifactRendererProps) {
  // Loading state
  if (artifact.status === 'loading') {
    return (
      <AnimatePresence mode="wait">
        <LoadingArtifact toolName={artifact.toolName} />
      </AnimatePresence>
    );
  }

  // Error state
  if (artifact.status === 'error') {
    return (
      <div className="text-xs text-red-400 bg-red-900/20 rounded-lg px-3 py-2">
        Failed to load: {artifact.error || 'Unknown error'}
      </div>
    );
  }

  // Complete state - render based on type
  switch (artifact.type) {
    case 'calendar_events': {
      // Extract events from the result data
      const resultData = artifact.data as { type?: string; events?: CalendarEventArtifactData[] } | CalendarEventArtifactData[];
      const events = Array.isArray(resultData) 
        ? resultData 
        : (resultData?.events || []);
      return <CalendarEventsCard events={events} />;
    }

    case 'meetings': {
      // Extract meetings from the result data
      const resultData = artifact.data as { type?: string; meetings?: MeetingArtifactData[] } | MeetingArtifactData[];
      const meetings = Array.isArray(resultData)
        ? resultData
        : (resultData?.meetings || []);
      return <MeetingsCard meetings={meetings} onViewMeeting={onViewMeeting} />;
    }

    case 'meeting_summary': {
      // Extract meeting data from the result
      const resultData = artifact.data as { type?: string; meeting?: MeetingSummaryArtifactData } | MeetingSummaryArtifactData;
      const meeting = 'meeting' in resultData && resultData.meeting 
        ? resultData.meeting 
        : (resultData as MeetingSummaryArtifactData);
      
      if (!meeting || !meeting.id) {
        return (
          <div className="text-xs text-neutral-400 bg-neutral-800/50 rounded-lg px-3 py-2">
            No meeting found.
          </div>
        );
      }
      
      return <MeetingSummaryCard meeting={meeting} onViewMeeting={onViewMeeting} />;
    }

    default:
      return null;
  }
}
