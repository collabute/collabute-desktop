/**
 * Analytics event name constants
 * Following naming convention: Category_Action_Object
 */

// Session & App Lifecycle
export const APP_EVENTS = {
  LAUNCHED: "App_Launched",
  LAUNCHED_FIRST_TIME: "App_Launched_FirstTime",
  LAUNCHED_FROM_DOCK: "App_Launched_FromDock",
  LAUNCHED_FROM_SPOTLIGHT: "App_Launched_FromSpotlight",
  LAUNCHED_AUTO_START: "App_Launched_AutoStart",
  LAUNCHED_AFTER_UPDATE: "App_Launched_AfterUpdate",
  ACTIVATED_FROM_BACKGROUND: "App_Activated_FromBackground",
  MINIMIZED: "App_Minimized",
  RESTORED_FROM_MINIMIZED: "App_Restored_FromMinimized",
  CLOSED: "App_Closed",
  FORCE_QUIT: "App_ForceQuit",
  CRASHED: "App_Crashed",
  VIEWED_WELCOME_SCREEN: "App_Viewed_WelcomeScreen",
  CLICKED_GET_STARTED: "App_Clicked_GetStarted",
  SKIPPED_TUTORIAL: "App_Skipped_Tutorial",
} as const;

export const SESSION_EVENTS = {
  STARTED: "Session_Started",
  ENDED: "Session_Ended",
  RESUMED_FROM_SLEEP: "Session_Resumed_FromSleep",
  PAUSED_DEVICE_SLEEP: "Session_Paused_DeviceSleep",
  IDLE_5_MINUTES: "Session_Idle_5Minutes",
  IDLE_15_MINUTES: "Session_Idle_15Minutes",
  IDLE_30_MINUTES: "Session_Idle_30Minutes",
  RETURNED_ACTIVE: "Session_Returned_Active",
} as const;

export const AUTH_EVENTS = {
  LOGGED_IN: "Auth_Logged_In",
  LOGGED_OUT: "Auth_Logged_Out",
  SESSION_EXPIRED: "Auth_Session_Expired",
  REFRESHED_TOKEN: "Auth_Refreshed_Token",
  FAILED_INVALID_CREDENTIALS: "Auth_Failed_InvalidCredentials",
  FAILED_NETWORK_ERROR: "Auth_Failed_NetworkError",
  BRIDGE_UNAVAILABLE: "Auth_Bridge_Unavailable",
} as const;

// Onboarding
export const ONBOARDING_EVENTS = {
  STARTED_FLOW: "Onboarding_Started_Flow",
  VIEWED_STEP: "Onboarding_Viewed_Step",
  COMPLETED_STEP: "Onboarding_Completed_Step",
  SKIPPED_STEP: "Onboarding_Skipped_Step",
  CLICKED_NEXT: "Onboarding_Clicked_Next",
  CLICKED_BACK: "Onboarding_Clicked_Back",
  ABANDONED_FLOW: "Onboarding_Abandoned_Flow",
  COMPLETED_FLOW: "Onboarding_Completed_Flow",
  RATED_EXPERIENCE: "Onboarding_Rated_Experience",
  CLICKED_UPGRADE: "Onboarding_Clicked_Upgrade",
} as const;

export const PERMISSION_EVENTS = {
  REQUESTED_MICROPHONE: "Permission_Requested_Microphone",
  GRANTED_MICROPHONE: "Permission_Granted_Microphone",
  DENIED_MICROPHONE: "Permission_Denied_Microphone",
  REQUESTED_SCREEN_RECORDING: "Permission_Requested_ScreenRecording",
  GRANTED_SCREEN_RECORDING: "Permission_Granted_ScreenRecording",
  DENIED_SCREEN_RECORDING: "Permission_Denied_ScreenRecording",
  REQUESTED_CALENDAR: "Permission_Requested_Calendar",
  GRANTED_CALENDAR: "Permission_Granted_Calendar",
  DENIED_CALENDAR: "Permission_Denied_Calendar",
  REQUESTED_NOTIFICATIONS: "Permission_Requested_Notifications",
  GRANTED_NOTIFICATIONS: "Permission_Granted_Notifications",
  DENIED_NOTIFICATIONS: "Permission_Denied_Notifications",
} as const;

// Meeting Detection & Recording
export const MEETING_EVENTS = {
  DETECTED_GOOGLE_MEET: "Meeting_Detected_GoogleMeet",
  DETECTED_ZOOM: "Meeting_Detected_Zoom",
  DETECTED_TEAMS: "Meeting_Detected_Teams",
  DETECTED_CALENDAR_EVENT: "Meeting_Detected_CalendarEvent",
  DETECTION_FAILED: "Meeting_Detection_Failed",
  STARTED_AUTO_DETECTED: "Meeting_Started_AutoDetected",
  STARTED_MANUAL: "Meeting_Started_Manual",
  JOINED_AS_PARTICIPANT: "Meeting_Joined_AsParticipant",
  JOINED_AS_HOST: "Meeting_Joined_AsHost",
} as const;

export const RECORDING_EVENTS = {
  STARTED_AUTO: "Recording_Started_Auto",
  STARTED_MANUAL: "Recording_Started_Manual",
  STARTED_FROM_FLOAT_BUTTON: "Recording_Started_FromFloatButton",
  STARTED_FROM_SIDEBAR: "Recording_Started_FromSidebar",
  STARTED_FROM_MENU_BAR: "Recording_Started_FromMenuBar",
  STARTED_FROM_HOTKEY: "Recording_Started_FromHotkey",
  PAUSED: "Recording_Paused",
  PAUSED_MANUAL: "Recording_Paused_Manual",
  PAUSED_AUTO_PRIVACY: "Recording_Paused_AutoPrivacy",
  RESUMED: "Recording_Resumed",
  STOPPED_MANUAL: "Recording_Stopped_Manual",
  STOPPED_MEETING_ENDED: "Recording_Stopped_MeetingEnded",
  STOPPED_ERROR: "Recording_Stopped_Error",
  CANCELLED_BEFORE_START: "Recording_Cancelled_BeforeStart",
  CONFIRMED_START: "Recording_Confirmed_Start",
  SELECTED_AUDIO_SOURCE: "Recording_Selected_AudioSource",
  CHANGED_AUDIO_SOURCE: "Recording_Changed_AudioSource",
} as const;

// Live Meeting Experience
export const TRANSCRIPT_EVENTS = {
  STARTED_STREAMING: "Transcript_Started_Streaming",
  UPDATED_REAL_TIME: "Transcript_Updated_RealTime",
  PAUSED: "Transcript_Paused",
  RESUMED: "Transcript_Resumed",
  COMPLETED: "Transcript_Completed",
  VIEWED_LIVE: "Transcript_Viewed_Live",
  SCROLLED_AUTO: "Transcript_Scrolled_Auto",
  SCROLLED_MANUAL: "Transcript_Scrolled_Manual",
  SEARCH_QUERY: "Transcript_Search_Query",
  TIMESTAMP_CLICKED: "Transcript_Timestamp_Clicked",
  SPEAKER_IDENTIFIED: "Transcript_Speaker_Identified",
  SPEAKER_CORRECTED_MANUAL: "Transcript_Speaker_Corrected_Manual",
  EDITED_MANUAL: "Transcript_Edited_Manual",
  SELECTED_TEXT: "Transcript_Selected_Text",
  COPIED_SELECTION: "Transcript_Copied_Selection",
} as const;

export const SIDEBAR_EVENTS = {
  OPENED_AUTO: "Sidebar_Opened_Auto",
  OPENED_MANUAL: "Sidebar_Opened_Manual",
  OPENED_FROM_FLOAT: "Sidebar_Opened_FromFloat",
  OPENED_FROM_HOTKEY: "Sidebar_Opened_FromHotkey",
  CLOSED_MANUAL: "Sidebar_Closed_Manual",
  CLOSED_AUTO: "Sidebar_Closed_Auto",
  MINIMIZED: "Sidebar_Minimized",
  EXPANDED: "Sidebar_Expanded",
  TAB_SWITCHED_TRANSCRIPT: "Sidebar_Tab_Switched_Transcript",
  TAB_SWITCHED_SUMMARY: "Sidebar_Tab_Switched_Summary",
  TAB_SWITCHED_NOTES: "Sidebar_Tab_Switched_Notes",
  TAB_SWITCHED_ACTIONS: "Sidebar_Tab_Switched_Actions",
  TAB_SWITCHED_CONTEXT: "Sidebar_Tab_Switched_Context",
  SEARCHED_TRANSCRIPT: "Sidebar_Searched_Transcript",
} as const;

export const FLOAT_EVENTS = {
  DISPLAYED: "Float_Displayed",
  HIDDEN_SCREEN_SHARE: "Float_Hidden_ScreenShare",
  HIDDEN_MANUAL: "Float_Hidden_Manual",
  SHOWN_MANUAL: "Float_Shown_Manual",
  CLICKED: "Float_Clicked",
  RIGHT_CLICKED: "Float_RightClicked",
  HOVERED: "Float_Hovered",
  DRAGGED_NEW_POSITION: "Float_Dragged_NewPosition",
  STATE_CHANGED_IDLE: "Float_State_Changed_Idle",
  STATE_CHANGED_RECORDING: "Float_State_Changed_Recording",
  STATE_CHANGED_PROCESSING: "Float_State_Changed_Processing",
  STATE_CHANGED_READY: "Float_State_Changed_Ready",
  CLICKED_PAUSE_RECORDING: "Float_Clicked_PauseRecording",
  CLICKED_RESUME_RECORDING: "Float_Clicked_ResumeRecording",
  CLICKED_STOP_RECORDING: "Float_Clicked_StopRecording",
  CLICKED_VIEW_SIDEBAR: "Float_Clicked_ViewSidebar",
  CLICKED_SEARCH_CONTEXT: "Float_Clicked_SearchContext",
} as const;

// Post-Meeting Processing
export const AI_PROCESSING_EVENTS = {
  PROCESSING_STARTED: "AI_Processing_Started",
  PROCESSING_COMPLETED: "AI_Processing_Completed",
  PROCESSING_FAILED: "AI_Processing_Failed",
  PROCESSING_RETRY: "AI_Processing_Retry",
  EXTRACTED_DECISIONS: "AI_Extracted_Decisions",
  EXTRACTED_ACTION_ITEMS: "AI_Extracted_ActionItems",
  EXTRACTED_KEY_MOMENTS: "AI_Extracted_KeyMoments",
  EXTRACTED_TOPICS: "AI_Extracted_Topics",
  EXTRACTED_PARTICIPANTS: "AI_Extracted_Participants",
  GENERATED_SUMMARY: "AI_Generated_Summary",
  GENERATED_EXECUTIVE_OVERVIEW: "AI_Generated_ExecutiveOverview",
  GENERATED_INSIGHTS: "AI_Generated_Insights",
  SUGGESTED_TICKETS: "AI_Suggested_Tickets",
  SUGGESTED_NEXT_STEPS: "AI_Suggested_NextSteps",
  LINKED_RELATED_MEETINGS: "AI_Linked_RelatedMeetings",
  LINKED_RELATED_TICKETS: "AI_Linked_RelatedTickets",
} as const;

export const SUMMARY_EVENTS = {
  VIEWED: "Summary_Viewed",
  EXPANDED_SECTION: "Summary_Expanded_Section",
  COLLAPSED_SECTION: "Summary_Collapsed_Section",
  REGENERATED: "Summary_Regenerated",
  EDITED_MANUAL: "Summary_Edited_Manual",
  COPIED: "Summary_Copied",
  SHARED_TEAM: "Summary_Shared_Team",
  SHARED_EMAIL: "Summary_Shared_Email",
  SHARED_SLACK: "Summary_Shared_Slack",
  EXPORTED_PDF: "Summary_Exported_PDF",
  EXPORTED_MARKDOWN: "Summary_Exported_Markdown",
  SECTION_EXECUTIVE_OVERVIEW_VIEWED: "Summary_Section_ExecutiveOverview_Viewed",
  SECTION_DECISIONS_VIEWED: "Summary_Section_Decisions_Viewed",
  SECTION_ACTIONS_VIEWED: "Summary_Section_Actions_Viewed",
} as const;

// Ticket Management
export const TICKET_EVENTS = {
  SUGGESTED_BY_AI: "Ticket_Suggested_ByAI",
  SUGGESTION_VIEWED: "Ticket_Suggestion_Viewed",
  SUGGESTION_EXPANDED: "Ticket_Suggestion_Expanded",
  SUGGESTION_ACCEPTED: "Ticket_Suggestion_Accepted",
  SUGGESTION_REJECTED: "Ticket_Suggestion_Rejected",
  SUGGESTION_MODIFIED: "Ticket_Suggestion_Modified",
  DRAFT_VIEWED: "Ticket_Draft_Viewed",
  DRAFT_APPROVED_ALL: "Ticket_Draft_ApprovedAll",
  CREATED_LINEAR: "Ticket_Created_Linear",
  CREATED_JIRA: "Ticket_Created_Jira",
  CREATED_ASANA: "Ticket_Created_Asana",
  CREATED_MONDAY: "Ticket_Created_Monday",
  CREATED_TASK: "Ticket_Created_Task",
  CREATED_FROM_MEETING: "Ticket_Created_FromMeeting",
  CREATED_FROM_DECISION: "Ticket_Created_FromDecision",
  CREATED_MANUAL: "Ticket_Created_Manual",
  CREATION_STARTED: "Ticket_Creation_Started",
  CREATION_COMPLETED: "Ticket_Creation_Completed",
  CREATION_FAILED: "Ticket_Creation_Failed",
  EDITED_TITLE: "Ticket_Edited_Title",
  EDITED_DESCRIPTION: "Ticket_Edited_Description",
  EDITED_ASSIGNEE: "Ticket_Edited_Assignee",
  EDITED_PRIORITY: "Ticket_Edited_Priority",
  CONTEXT_ADDED_AUTO: "Ticket_Context_Added_Auto",
  CONTEXT_ADDED_MANUAL: "Ticket_Context_Added_Manual",
  QUALITY_SCORED: "Ticket_Quality_Scored",
} as const;

// Context Search
export const SEARCH_EVENTS = {
  OPENED: "Search_Opened",
  OPENED_FROM_MENU_BAR: "Search_Opened_FromMenuBar",
  OPENED_FROM_SIDEBAR: "Search_Opened_FromSidebar",
  OPENED_FROM_DASHBOARD: "Search_Opened_FromDashboard",
  OPENED_FROM_HOTKEY: "Search_Opened_FromHotkey",
  STARTED_QUERY: "Search_Started_Query",
  QUERY_ENTERED: "Search_Query_Entered",
  QUERY_MODIFIED: "Search_Query_Modified",
  QUERY_CLEARED: "Search_Query_Cleared",
  RESULTS_RETURNED: "Search_Results_Returned",
  RESULTS_DISPLAYED: "Search_Results_Displayed",
  RESULTS_EMPTY: "Search_Results_Empty",
  RESULT_CLICKED: "Search_Result_Clicked",
  RESULT_OPENED: "Search_Result_Opened",
  RESULT_PREVIEWED: "Search_Result_Previewed",
  FILTER_APPLIED_DATE_RANGE: "Search_Filter_Applied_DateRange",
  FILTER_APPLIED_PARTICIPANT: "Search_Filter_Applied_Participant",
  FILTER_APPLIED_PROJECT: "Search_Filter_Applied_Project",
  FILTER_REMOVED: "Search_Filter_Removed",
  SORT_CHANGED: "Search_Sort_Changed",
  TIME_MEASURED: "Search_Time_Measured",
  ABANDONED_NO_CLICK: "Search_Abandoned_NoClick",
  COMPLETED_WITH_RESULT: "Search_Completed_WithResult",
} as const;

// AI Chat & Assistant
export const CHAT_EVENTS = {
  OPENED: "Chat_Opened",
  CLOSED: "Chat_Closed",
  MINIMIZED: "Chat_Minimized",
  EXPANDED: "Chat_Expanded",
  MESSAGE_SENT: "Chat_Message_Sent",
  MESSAGE_RECEIVED: "Chat_Message_Received",
  MESSAGE_EDITED: "Chat_Message_Edited",
  MESSAGE_DELETED: "Chat_Message_Deleted",
  MESSAGE_COPIED: "Chat_Message_Copied",
  ATTACHMENT_ADDED: "Chat_Attachment_Added",
  SCREENSHOT_ADDED: "Chat_Screenshot_Added",
} as const;

export const AI_CHAT_EVENTS = {
  QUERY_ASKED: "AI_Query_Asked",
  RESPONSE_RECEIVED: "AI_Response_Received",
  RESPONSE_STREAMING: "AI_Response_Streaming",
  RESPONSE_COMPLETED: "AI_Response_Completed",
  RESPONSE_FAILED: "AI_Response_Failed",
  RESPONSE_REGENERATED: "AI_Response_Regenerated",
  RESPONSE_RATED_THUMBSUP: "AI_Response_Rated_Thumbsup",
  RESPONSE_RATED_THUMBSDOWN: "AI_Response_Rated_Thumbsdown",
  RESPONSE_COPIED: "AI_Response_Copied",
  RESPONSE_APPLIED: "AI_Response_Applied",
  SUGGESTED_QUESTION: "AI_Suggested_Question",
  SUGGESTED_ACTION: "AI_Suggested_Action",
  CONTEXT_PROVIDED: "AI_Context_Provided",
  CONVERSATION_STARTED_NEW: "AI_Conversation_Started_New",
  CONVERSATION_CLEARED: "AI_Conversation_Cleared",
} as const;

// Chat dictation (speech-to-text input)
export const DICTATION_EVENTS = {
  STARTED: "Dictation_Started",
  START_SUCCEEDED: "Dictation_Start_Succeeded",
  START_FAILED: "Dictation_Start_Failed",
  /** Flow dictation pasted: latency and AI vs local clean-up counts, no text. */
  COMMITTED: "Dictation_Committed",
  /** A transform ran (Rewrite selection or after a dictation): counts only, no text. */
  TRANSFORMED: "Dictation_Transformed",
  /** Settings › Dictation › Microphone reordered: counts only, no device names. */
  MIC_RANKING_CHANGED: "Dictation_Mic_Ranking_Changed",
} as const;

// Flow insights and team leaderboard (Dictation page): counts only
export const FLOW_INSIGHTS_EVENTS = {
  INSIGHTS_VIEWED: "Flow_Insights_Viewed",
  LEADERBOARD_VIEWED: "Flow_Leaderboard_Viewed",
  LEADERBOARD_VISIBILITY_CHANGED: "Flow_Leaderboard_Visibility_Changed",
  SHARED: "Flow_Insights_Shared",
  TEAM_USAGE_VIEWED: "Flow_Team_Usage_Viewed",
  TEAM_USAGE_EXPORTED: "Flow_Team_Usage_Exported",
} as const;

// Year in review ("Your 2026 in Collabute"): counts only, never names or titles
export const YEAR_IN_REVIEW_EVENTS = {
  OPENED: "YearInReview_Opened",
  COMPLETED: "YearInReview_Completed",
  SHARED: "YearInReview_Shared",
} as const;

export const QUICK_ACTION_EVENTS = {
  MENU_OPENED: "QuickAction_Menu_Opened",
  MENU_CLOSED: "QuickAction_Menu_Closed",
  SELECTED: "QuickAction_Selected",
  EXECUTED: "QuickAction_Executed",
  CREATE_TICKET: "QuickAction_CreateTicket",
  SCHEDULE_MEETING: "QuickAction_ScheduleMeeting",
  GENERATE_REPORT: "QuickAction_GenerateReport",
  SEARCH_MEETINGS: "QuickAction_SearchMeetings",
} as const;

// Dashboard & Navigation
export const DASHBOARD_EVENTS = {
  VIEWED: "Dashboard_Viewed",
  REFRESHED: "Dashboard_Refreshed",
  TAB_SWITCHED: "Dashboard_Tab_Switched",
  CARD_VIEWED: "Dashboard_Card_Viewed",
  CARD_EXPANDED: "Dashboard_Card_Expanded",
  CARD_CLICKED: "Dashboard_Card_Clicked",
  VIEWED_UPCOMING_MEETINGS: "Dashboard_Viewed_UpcomingMeetings",
  VIEWED_RECENT_MEETINGS: "Dashboard_Viewed_RecentMeetings",
  VIEWED_PENDING_ACTIONS: "Dashboard_Viewed_PendingActions",
  VIEWED_PENDING_TICKETS: "Dashboard_Viewed_PendingTickets",
  CLICKED_MEETING: "Dashboard_Clicked_Meeting",
  CLICKED_TICKET: "Dashboard_Clicked_Ticket",
} as const;

export const MEETING_LIBRARY_EVENTS = {
  VIEWED: "MeetingLibrary_Viewed",
  FILTERED_DATE: "MeetingLibrary_Filtered_Date",
  FILTERED_PARTICIPANT: "MeetingLibrary_Filtered_Participant",
  FILTERED_PROJECT: "MeetingLibrary_Filtered_Project",
  SORTED: "MeetingLibrary_Sorted",
  SEARCHED: "MeetingLibrary_Searched",
  MEETING_CLICKED: "MeetingLibrary_Meeting_Clicked",
  MEETING_OPENED: "MeetingLibrary_Meeting_Opened",
  MEETING_ARCHIVED: "MeetingLibrary_Meeting_Archived",
  MEETING_SHARED: "MeetingLibrary_Meeting_Shared",
  START_NOTE_TAKER_CLICKED: "MeetingLibrary_Start_Note_Taker_Clicked",
} as const;

export const SCHEDULE_EVENTS = {
  VIEWED: "Schedules_Viewed",
  CREATED: "Schedule_Created",
  UPDATED: "Schedule_Updated",
  DELETED: "Schedule_Deleted",
  PAUSED: "Schedule_Paused",
  RESUMED: "Schedule_Resumed",
  RUN_NOW: "Schedule_RunNow",
  DETAIL_VIEWED: "Schedule_Detail_Viewed",
} as const;

export const MEETING_DETAIL_EVENTS = {
  NOTES_VIEWED: "MeetingNotes_Viewed",
  NOTES_EDITED: "MeetingNotes_Edited",
  SPLIT_TOGGLED_ON: "MeetingSplit_Toggled_On",
  SPLIT_TOGGLED_OFF: "MeetingSplit_Toggled_Off",
  PREP_NOT_USEFUL: "MeetingPrep_NotUseful",
} as const;

// Integrations
export const INTEGRATION_EVENTS = {
  VIEWED_LIST: "Integration_Viewed_List",
  CLICKED_CONNECT: "Integration_Clicked_Connect",
  STARTED_AUTH: "Integration_Started_Auth",
  COMPLETED_AUTH: "Integration_Completed_Auth",
  FAILED_AUTH: "Integration_Failed_Auth",
  CONNECTED_LINEAR: "Integration_Connected_Linear",
  CONNECTED_SLACK: "Integration_Connected_Slack",
  CONNECTED_GOOGLE_CALENDAR: "Integration_Connected_GoogleCalendar",
  SELECTED_WORKSPACE: "Integration_Selected_Workspace",
  SELECTED_TEAM: "Integration_Selected_Team",
  CONFIGURED_SETTINGS: "Integration_Configured_Settings",
  COMPLETED_SETUP: "Integration_Completed_Setup",
  SKIPPED_SETUP: "Integration_Skipped_Setup",
} as const;

export const BLOCKER_ESCALATION_EVENTS = {
  STARTED: "Blocker_Escalation_Started",
  TICKET_CONFIRMED: "Blocker_Escalation_Ticket_Confirmed",
  SLACK_SENT: "Blocker_Escalation_Slack_Sent",
  SLACK_SKIPPED: "Blocker_Escalation_Slack_Skipped",
  FAILED: "Blocker_Escalation_Failed",
} as const;

export const SLACK_EVENTS = {
  CONNECTED: "Slack_Connected",
  DISCONNECTED: "Slack_Disconnected",
  WORKSPACE_SELECTED: "Slack_Workspace_Selected",
  MESSAGE_POSTED: "Slack_Message_Posted",
  NOTIFICATION_SENT: "Slack_Notification_Sent",
  SUMMARY_POSTED: "Slack_Summary_Posted",
} as const;

// Notifications
export const NOTIFICATION_EVENTS = {
  DISPLAYED: "Notification_Displayed",
  DISPLAYED_BANNER: "Notification_Displayed_Banner",
  DISPLAYED_MENU_BAR: "Notification_Displayed_MenuBar",
  DISPLAYED_BADGE: "Notification_Displayed_Badge",
  DISPLAYED_SOUND: "Notification_Displayed_Sound",
  CLICKED: "Notification_Clicked",
  DISMISSED: "Notification_Dismissed",
  SNOOZED: "Notification_Snoozed",
  ACTION_CLICKED: "Notification_Action_Clicked",
  EXPANDED: "Notification_Expanded",
  COLLAPSED: "Notification_Collapsed",
  MEETING_STARTING: "Notification_Meeting_Starting",
  MEETING_ENDED: "Notification_Meeting_Ended",
  PROCESSING_COMPLETE: "Notification_Processing_Complete",
  TICKETS_READY: "Notification_Tickets_Ready",
  ACTION_DUE_SOON: "Notification_Action_DueSoon",
  ASSIGNMENT_RECEIVED: "Notification_Assignment_Received",
  ERROR_OCCURRED: "Notification_Error_Occurred",
} as const;

export const ANALYTICS_INSIGHT_EVENTS = {
  VIEWED_PERSONAL: "Analytics_Viewed_Personal",
  VIEWED_TEAM: "Analytics_Viewed_Team",
  FILTER_APPLIED: "Analytics_Filter_Applied",
  DATE_RANGE_CHANGED: "Analytics_DateRange_Changed",
  EXPORTED: "Analytics_Exported",
  SHARED: "Analytics_Shared",
  INSIGHT_DISPLAYED: "Insight_Displayed",
  INSIGHT_CLICKED: "Insight_Clicked",
  INSIGHT_DISMISSED: "Insight_Dismissed",
  INSIGHT_ACTED_UPON: "Insight_Acted_Upon",
  RECOMMENDATION_DISPLAYED: "Recommendation_Displayed",
  RECOMMENDATION_ACCEPTED: "Recommendation_Accepted",
  RECOMMENDATION_REJECTED: "Recommendation_Rejected",
  RECOMMENDATION_SNOOZED: "Recommendation_Snoozed",
  PATTERN_DETECTED_MEETING_OVERLOAD: "Pattern_Detected_MeetingOverload",
  PATTERN_DETECTED_LOW_ENGAGEMENT: "Pattern_Detected_LowEngagement",
  PATTERN_DETECTED_HIGH_EFFICIENCY: "Pattern_Detected_HighEfficiency",
  PATTERN_DETECTED_BLOCKER: "Pattern_Detected_Blocker",
} as const;

export const BEHAVIORAL_EVENTS = {
  PATTERN_IDENTIFIED_POWER_USER: "Pattern_Identified_PowerUser",
  PATTERN_IDENTIFIED_CASUAL_USER: "Pattern_Identified_CasualUser",
  PATTERN_IDENTIFIED_FREQUENT_SEARCHER: "Pattern_Identified_FrequentSearcher",
  PATTERN_IDENTIFIED_MEETING_HEAVY: "Pattern_Identified_MeetingHeavy",
  PATTERN_IDENTIFIED_MORNING_USER: "Pattern_Identified_MorningUser",
  PATTERN_IDENTIFIED_EVENING_USER: "Pattern_Identified_EveningUser",
  PATTERN_IDENTIFIED_WEEKEND_USER: "Pattern_Identified_WeekendUser",
  PATTERN_IDENTIFIED_KEYBOARD_SHORTCUT_USER:
    "Pattern_Identified_KeyboardShortcutUser",
  PATTERN_IDENTIFIED_MOUSE_USER: "Pattern_Identified_MouseUser",
  FEATURE_DISCOVERED_FIRST: "Feature_Discovered_First",
  FEATURE_USED_REPEATEDLY: "Feature_Used_Repeatedly",
  FEATURE_MASTERED: "Feature_Mastered",
  FEATURE_ABANDONED: "Feature_Abandoned",
  FEATURE_REDISCOVERED: "Feature_Rediscovered",
  MILESTONE_ACHIEVED_FIRST_MEETING: "Milestone_Achieved_FirstMeeting",
  MILESTONE_ACHIEVED_10_MEETINGS: "Milestone_Achieved_10Meetings",
  MILESTONE_ACHIEVED_100_MEETINGS: "Milestone_Achieved_100Meetings",
  MILESTONE_ACHIEVED_FIRST_TICKET: "Milestone_Achieved_FirstTicket",
  MILESTONE_ACHIEVED_10_TICKETS: "Milestone_Achieved_10Tickets",
  MILESTONE_ACHIEVED_100_TICKETS: "Milestone_Achieved_100Tickets",
  MILESTONE_ACHIEVED_7_DAYS_ACTIVE: "Milestone_Achieved_7DaysActive",
  MILESTONE_ACHIEVED_30_DAYS_ACTIVE: "Milestone_Achieved_30DaysActive",
  MILESTONE_ACHIEVED_90_DAYS_ACTIVE: "Milestone_Achieved_90DaysActive",
  STREAK_STARTED: "Streak_Started",
  STREAK_CONTINUED: "Streak_Continued",
  STREAK_BROKEN: "Streak_Broken",
  ENGAGEMENT_HIGH_ACTIVITY: "Engagement_High_Activity",
  ENGAGEMENT_LOW_ACTIVITY: "Engagement_Low_Activity",
  ENGAGEMENT_INCREASED: "Engagement_Increased",
  ENGAGEMENT_DECREASED: "Engagement_Decreased",
  ENGAGEMENT_RETURNING_AFTER_ABSENCE: "Engagement_Returning_AfterAbsence",
  ENGAGEMENT_CHURNING_SIGNALS_DETECTED: "Engagement_Churning_SignalsDetected",
  ENGAGEMENT_REACTIVATED: "Engagement_Reactivated",
} as const;

export const HELP_EVENTS = {
  HELP_OPENED: "Help_Opened",
  HELP_SEARCHED: "Help_Searched",
  HELP_ARTICLE_VIEWED: "Help_Article_Viewed",
  HELP_VIDEO_WATCHED: "Help_Video_Watched",
  HELP_TUTORIAL_STARTED: "Help_Tutorial_Started",
  HELP_TUTORIAL_COMPLETED: "Help_Tutorial_Completed",
  HELP_FEEDBACK_SUBMITTED: "Help_Feedback_Submitted",
  HELP_CONTACT_SUPPORT: "Help_Contact_Support",
  HELP_REQUESTED_FEATURE: "Help_Requested_Feature",
  HELP_REPORTED_BUG: "Help_Reported_Bug",
  FEEDBACK_PROMPT_SHOWN: "Feedback_Prompt_Shown",
  FEEDBACK_SUBMITTED: "Feedback_Submitted",
  FEEDBACK_DISMISSED: "Feedback_Dismissed",
  SURVEY_STARTED: "Survey_Started",
  SURVEY_COMPLETED: "Survey_Completed",
  SURVEY_ABANDONED: "Survey_Abandoned",
} as const;

export const MENU_BAR_EVENTS = {
  CLICKED: "MenuBar_Clicked",
  OPENED: "MenuBar_Opened",
  CLOSED: "MenuBar_Closed",
  HOVERED: "MenuBar_Hovered",
  ICON_CHANGED: "MenuBar_Icon_Changed",
  STATUS_UPDATED: "MenuBar_Status_Updated",
  BADGE_DISPLAYED: "MenuBar_Badge_Displayed",
  BADGE_CLICKED: "MenuBar_Badge_Clicked",
  SELECTED_START_RECORDING: "MenuBar_Selected_StartRecording",
  SELECTED_QUIT: "MenuBar_Selected_Quit",
} as const;

export const SHORTCUT_EVENTS = {
  USED: "Shortcut_Used",
  USED_OPEN_SEARCH: "Shortcut_Used_OpenSearch",
  USED_START_RECORDING: "Shortcut_Used_StartRecording",
  USED_STOP_RECORDING: "Shortcut_Used_StopRecording",
  USED_PAUSE_RECORDING: "Shortcut_Used_PauseRecording",
  USED_OPEN_SETTINGS: "Shortcut_Used_OpenSettings",
} as const;

export const MOUSE_EVENTS = {
  CLICKED: "Mouse_Clicked",
  DOUBLE_CLICKED: "Mouse_DoubleClicked",
  RIGHT_CLICKED: "Mouse_RightClicked",
  DRAGGED: "Mouse_Dragged",
  HOVERED: "Mouse_Hovered",
  SCROLLED: "Mouse_Scrolled",
} as const;

export const CONTEXT_EVENTS = {
  SWITCHED_TO_MEETING: "Context_Switched_ToMeeting",
  SWITCHED_TO_TICKET: "Context_Switched_ToTicket",
  SWITCHED_TO_PROJECT: "Context_Switched_ToProject",
  DETECTED_WORK_START: "Context_Detected_WorkStart",
  DETECTED_WORK_END: "Context_Detected_WorkEnd",
  DETECTED_BREAK: "Context_Detected_Break",
} as const;

export const PERSONALIZATION_EVENTS = {
  ROLE_DETECTED: "Personalization_RoleDetected",
  BEHAVIOR_LEARNED: "Personalization_BehaviorLearned",
  PREFERENCE_APPLIED: "Personalization_PreferenceApplied",
  RECOMMENDATION_SHOWN: "Personalization_RecommendationShown",
  LAYOUT_ADAPTED: "Personalization_LayoutAdapted",
  CONTENT_FILTERED: "Personalization_ContentFiltered",
  TIMING_OPTIMIZED: "Personalization_TimingOptimized",
  FEATURE_UNLOCKED: "Feature_Unlocked",
  FEATURE_HIDDEN_FOR_USER: "Feature_HiddenForUser",
  FEATURE_SUGGESTED_BASED_ON_BEHAVIOR: "Feature_SuggestedBasedOnBehavior",
  ACHIEVEMENT_UNLOCKED: "Achievement_Unlocked",
  TIP_DISPLAYED_CONTEXTUAL: "Tip_Displayed_Contextual",
  TIP_APPLIED: "Tip_Applied",
} as const;

export const ADVANCED_FEATURE_EVENTS = {
  AI_RESPONSE_RATED: "AI_Response_Rated",
  AI_MODEL_FEEDBACK_PROVIDED: "AI_Model_FeedbackProvided",
  AUTOMATION_CREATED: "Automation_Created",
  AUTOMATION_TRIGGERED: "Automation_Triggered",
  AUTOMATION_EXECUTED: "Automation_Executed",
  AUTOMATION_FAILED: "Automation_Failed",
  WORKFLOW_CREATED: "Workflow_Created",
  WORKFLOW_STARTED: "Workflow_Started",
  WORKFLOW_STEP_COMPLETED: "Workflow_Step_Completed",
  WORKFLOW_COMPLETED: "Workflow_Completed",
  WORKFLOW_FAILED: "Workflow_Failed",
  API_KEY_GENERATED: "API_Key_Generated",
  API_KEY_REVOKED: "API_Key_Revoked",
  API_REQUEST_MADE: "API_Request_Made",
  API_REQUEST_FAILED: "API_Request_Failed",
  WEBHOOK_TRIGGERED: "Webhook_Triggered",
  WEBHOOK_FAILED: "Webhook_Failed",
} as const;

// Settings
export const SETTINGS_EVENTS = {
  OPENED: "Settings_Opened",
  CLOSED: "Settings_Closed",
  TAB_VIEWED_GENERAL: "Settings_Tab_Viewed_General",
  TAB_VIEWED_DICTATION: "Settings_Tab_Viewed_Dictation",
  TAB_VIEWED_AI_BEHAVIOR: "Settings_Tab_Viewed_AI_Behavior",
  TAB_VIEWED_ACCOUNT: "Settings_Tab_Viewed_Account",
  TAB_VIEWED_INTEGRATIONS: "Settings_Tab_Viewed_Integrations",
  TAB_VIEWED_NOTIFICATIONS: "Settings_Tab_Viewed_Notifications",
  TAB_VIEWED_APPEARANCE: "Settings_Tab_Viewed_Appearance",
  TAB_VIEWED_RECORDING: "Settings_Tab_Viewed_Recording",
  TAB_VIEWED_PRIVACY: "Settings_Tab_Viewed_Privacy",
  TAB_VIEWED_TEAM: "Settings_Tab_Viewed_Team",
  TAB_VIEWED_BILLING: "Settings_Tab_Viewed_Billing",
  TAB_VIEWED_BILLING_USAGE: "Settings_Tab_Viewed_Billing_Usage",
  SIDEBAR_BILLING_CARD_VIEWED: "Settings_Sidebar_BillingCard_Viewed",
  SIDEBAR_BILLING_CTA_CLICKED: "Settings_Sidebar_BillingCard_CTA_Clicked",
  CHANGED_THEME_LIGHT: "Settings_Changed_Theme_Light",
  CHANGED_THEME_DARK: "Settings_Changed_Theme_Dark",
  CHANGED_AUDIO_SOURCE: "Settings_Changed_AudioSource",
  CHANGED_AUDIO_QUALITY: "Settings_Changed_AudioQuality",
  ENABLED_AUTO_DETECTION: "Settings_Enabled_AutoDetection",
  DISABLED_AUTO_DETECTION: "Settings_Disabled_AutoDetection",
  UPGRADED_PLAN: "Settings_Upgraded_Plan",
  DOWNGRADED_PLAN: "Settings_Downgraded_Plan",
  CANCELLED_SUBSCRIPTION: "Settings_Cancelled_Subscription",
} as const;

// Pricing paywall (subscription gates)
export const PAYWALL_EVENTS = {
  SHOWN: "Paywall_Shown",
  DISMISSED: "Paywall_Dismissed",
  CHECKOUT_CLICKED: "Paywall_Checkout_Clicked",
  PORTAL_CLICKED: "Paywall_Portal_Clicked",
  UPGRADE_REQUESTED: "Paywall_Upgrade_Requested",
} as const;

export const FEATURE_INTRO_EVENTS = {
  SHOWN: "FeatureIntro_Shown",
  SLIDE_CHANGED: "FeatureIntro_Slide_Changed",
  DISMISSED: "FeatureIntro_Dismissed",
  COMPLETED: "FeatureIntro_Completed",
} as const;

// Flow in Chrome: the Connect Chrome prompts in onboarding, the sidebar and
// Settings. Every event carries `surface` ("onboarding" | "sidebar" | "settings").
export const FLOW_CHROME_EVENTS = {
  PROMPT_SHOWN: "FlowChrome_Prompt_Shown",
  CONNECT_CLICKED: "FlowChrome_Connect_Clicked",
  CONNECTED: "FlowChrome_Connected",
  CONNECT_FAILED: "FlowChrome_Connect_Failed",
  SKIPPED: "FlowChrome_Prompt_Skipped",
  DISMISSED: "FlowChrome_Prompt_Dismissed",
} as const;

// Referral
export const REFERRAL_EVENTS = {
  TAB_VIEWED: "Referral_Tab_Viewed",
  LINK_COPIED: "Referral_Link_Copied",
  HISTORY_VIEWED: "Referral_History_Viewed",
  CREDITS_VIEWED: "Referral_Credits_Viewed",
} as const;

// Error & Performance
export const ERROR_EVENTS = {
  OCCURRED: "Error_Occurred",
  DISPLAYED_USER: "Error_Displayed_User",
  LOGGED_SYSTEM: "Error_Logged_System",
  NETWORK_CONNECTION: "Error_Network_Connection",
  NETWORK_TIMEOUT: "Error_Network_Timeout",
  API_FAILED: "Error_API_Failed",
  API_RATE_LIMIT: "Error_API_RateLimit",
  AUTH_FAILED: "Error_Auth_Failed",
  PERMISSION_DENIED: "Error_Permission_Denied",
  STORAGE_FULL: "Error_Storage_Full",
  PROCESSING_FAILED: "Error_Processing_Failed",
  SYNC_FAILED: "Error_Sync_Failed",
  INTEGRATION_FAILED: "Error_Integration_Failed",
  CRASH_DETECTED: "Error_Crash_Detected",
  RECOVERY_ATTEMPTED: "Error_Recovery_Attempted",
  RECOVERY_SUCCEEDED: "Error_Recovery_Succeeded",
  RECOVERY_FAILED: "Error_Recovery_Failed",
  REPORTED_USER: "Error_Reported_User",
} as const;

// Connectivity & Offline Overlay
export const CONNECTIVITY_EVENTS = {
  OVERLAY_SHOWN: "Connectivity_Overlay_Shown",
  OVERLAY_CLEARED: "Connectivity_Overlay_Cleared",
  API_UNREACHABLE: "Connectivity_Api_Unreachable",
  API_RESTORED: "Connectivity_Api_Restored",
  RETRY_CLICKED: "Connectivity_Retry_Clicked",
} as const;

export const PERFORMANCE_EVENTS = {
  SLOW_LOAD: "Performance_Slow_Load",
  SLOW_SEARCH: "Performance_Slow_Search",
  SLOW_PROCESSING: "Performance_Slow_Processing",
  MEASURED_TTI: "Performance_Measured_TTI",
  MEASURED_FCP: "Performance_Measured_FCP",
  MEASURED_LCP: "Performance_Measured_LCP",
  MEASURED_API_LATENCY: "Performance_Measured_API_Latency",
  DEGRADED_DETECTED: "Performance_Degraded_Detected",
} as const;

// All event names as a union type for type safety
export type AnalyticsEventName =
  | (typeof APP_EVENTS)[keyof typeof APP_EVENTS]
  | (typeof SESSION_EVENTS)[keyof typeof SESSION_EVENTS]
  | (typeof AUTH_EVENTS)[keyof typeof AUTH_EVENTS]
  | (typeof ONBOARDING_EVENTS)[keyof typeof ONBOARDING_EVENTS]
  | (typeof PERMISSION_EVENTS)[keyof typeof PERMISSION_EVENTS]
  | (typeof MEETING_EVENTS)[keyof typeof MEETING_EVENTS]
  | (typeof RECORDING_EVENTS)[keyof typeof RECORDING_EVENTS]
  | (typeof TRANSCRIPT_EVENTS)[keyof typeof TRANSCRIPT_EVENTS]
  | (typeof SIDEBAR_EVENTS)[keyof typeof SIDEBAR_EVENTS]
  | (typeof FLOAT_EVENTS)[keyof typeof FLOAT_EVENTS]
  | (typeof AI_PROCESSING_EVENTS)[keyof typeof AI_PROCESSING_EVENTS]
  | (typeof SUMMARY_EVENTS)[keyof typeof SUMMARY_EVENTS]
  | (typeof TICKET_EVENTS)[keyof typeof TICKET_EVENTS]
  | (typeof SEARCH_EVENTS)[keyof typeof SEARCH_EVENTS]
  | (typeof CHAT_EVENTS)[keyof typeof CHAT_EVENTS]
  | (typeof AI_CHAT_EVENTS)[keyof typeof AI_CHAT_EVENTS]
  | (typeof DICTATION_EVENTS)[keyof typeof DICTATION_EVENTS]
  | (typeof FLOW_INSIGHTS_EVENTS)[keyof typeof FLOW_INSIGHTS_EVENTS]
  | (typeof YEAR_IN_REVIEW_EVENTS)[keyof typeof YEAR_IN_REVIEW_EVENTS]
  | (typeof QUICK_ACTION_EVENTS)[keyof typeof QUICK_ACTION_EVENTS]
  | (typeof DASHBOARD_EVENTS)[keyof typeof DASHBOARD_EVENTS]
  | (typeof MEETING_LIBRARY_EVENTS)[keyof typeof MEETING_LIBRARY_EVENTS]
  | (typeof MEETING_DETAIL_EVENTS)[keyof typeof MEETING_DETAIL_EVENTS]
  | (typeof INTEGRATION_EVENTS)[keyof typeof INTEGRATION_EVENTS]
  | (typeof BLOCKER_ESCALATION_EVENTS)[keyof typeof BLOCKER_ESCALATION_EVENTS]
  | (typeof SLACK_EVENTS)[keyof typeof SLACK_EVENTS]
  | (typeof NOTIFICATION_EVENTS)[keyof typeof NOTIFICATION_EVENTS]
  | (typeof ANALYTICS_INSIGHT_EVENTS)[keyof typeof ANALYTICS_INSIGHT_EVENTS]
  | (typeof BEHAVIORAL_EVENTS)[keyof typeof BEHAVIORAL_EVENTS]
  | (typeof HELP_EVENTS)[keyof typeof HELP_EVENTS]
  | (typeof MENU_BAR_EVENTS)[keyof typeof MENU_BAR_EVENTS]
  | (typeof SHORTCUT_EVENTS)[keyof typeof SHORTCUT_EVENTS]
  | (typeof MOUSE_EVENTS)[keyof typeof MOUSE_EVENTS]
  | (typeof CONTEXT_EVENTS)[keyof typeof CONTEXT_EVENTS]
  | (typeof PERSONALIZATION_EVENTS)[keyof typeof PERSONALIZATION_EVENTS]
  | (typeof ADVANCED_FEATURE_EVENTS)[keyof typeof ADVANCED_FEATURE_EVENTS]
  | (typeof SETTINGS_EVENTS)[keyof typeof SETTINGS_EVENTS]
  | (typeof PAYWALL_EVENTS)[keyof typeof PAYWALL_EVENTS]
  | (typeof FEATURE_INTRO_EVENTS)[keyof typeof FEATURE_INTRO_EVENTS]
  | (typeof FLOW_CHROME_EVENTS)[keyof typeof FLOW_CHROME_EVENTS]
  | (typeof REFERRAL_EVENTS)[keyof typeof REFERRAL_EVENTS]
  | (typeof ERROR_EVENTS)[keyof typeof ERROR_EVENTS]
  | (typeof CONNECTIVITY_EVENTS)[keyof typeof CONNECTIVITY_EVENTS]
  | (typeof PERFORMANCE_EVENTS)[keyof typeof PERFORMANCE_EVENTS];
