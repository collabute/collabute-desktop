---
name: Product Manager Features Technical Implementation
overview: Comprehensive technical implementation guide for transforming Collabute Desktop into a "cursor for product managers" - covering feedback processing, product context accumulation, build recommendations, and integrations across all 4 microservices.
todos:
  - id: schema-feedback
    content: Create feedback_items table schema in gateway and copy to other services
    status: completed
  - id: schema-insights
    content: Create product_insights table schema in gateway
    status: completed
  - id: schema-recommendations
    content: Create build_recommendations table schema in gateway
    status: completed
  - id: schema-integrations
    content: Create feedback_integrations table schema in gateway
    status: completed
  - id: gateway-feedback-service
    content: Implement FeedbackService in gateway with upload, process, and list methods
    status: completed
  - id: gateway-feedback-controller
    content: Create FeedbackController in gateway with REST endpoints
    status: completed
  - id: gateway-insights-service
    content: Implement ProductInsightsService for aggregating and querying insights
    status: completed
  - id: gateway-recommendations-service
    content: Implement BuildRecommendationsService for generating and managing recommendations
    status: completed
  - id: gateway-integrations-service
    content: Implement FeedbackIntegrationsService for OAuth and syncing
    status: completed
  - id: meeting-file-processing
    content: Implement FileProcessingService in meeting service for text extraction
    status: completed
  - id: task-recommendation-converter
    content: Implement RecommendationTaskService to convert recommendations to tasks
    status: completed
  - id: communication-sync-workers
    content: Implement feedback sync workers in communication service
    status: completed
  - id: inngest-workflows
    content: Create Inngest workflows for async feedback processing and recommendation generation
    status: completed
  - id: desktop-upload-ui
    content: Create FeedbackUpload component in desktop app
    status: completed
  - id: desktop-insights-ui
    content: Create InsightsDashboard component in desktop app
    status: completed
  - id: desktop-recommendations-ui
    content: Create BuildRecommendationsView component in desktop app
    status: completed
  - id: canny-integration
    content: Implement Canny provider for syncing feature requests
    status: completed
  - id: intercom-integration
    content: Implement Intercom provider for syncing support conversations
    status: completed
  - id: context-graph-integration
    content: Update context graph publisher to handle feedback nodes
    status: completed
  - id: file-storage-s3
    content: Configure S3 file storage service for feedback attachments
    status: completed
  - id: gateway-feedback-ai-service
    content: Implement FeedbackAiService for extracting insights from feedback using AI
    status: completed
  - id: gateway-recommendations-ai-service
    content: Implement RecommendationsAiService for generating build recommendations using AI
    status: completed
  - id: gateway-ai-module
    content: Create AI module in gateway with VercelAiService, FeedbackAiService, RecommendationsAiService
    status: completed
  - id: meeting-chat-system-prompt-update
    content: Update CHAT_SYSTEM_PROMPT in meeting service for product manager context
    status: completed
  - id: meeting-chat-new-tools
    content: Add new chat tools (getProductInsights, getBuildRecommendations, searchFeedback, etc.) to meeting service
    status: completed
  - id: meeting-chat-tool-executors
    content: Implement tool execution methods for product insights and feedback tools in chat service
    status: completed
  - id: gateway-memory-intent-handlers
    content: Add new memory intent handlers (feedback_extraction, recommendation_generation, product_insights_query) in gateway
    status: completed
  - id: gateway-memory-helper-methods
    content: Implement helper methods for fetching product insights, feedback, and trends in memory injector service
    status: completed
  - id: task-suggestion-prompt-update
    content: Update suggestion generation system prompt to include product context and feedback linking
    status: completed
  - id: task-recommendation-conversion-ai
    content: Implement AI service for converting build recommendations to task suggestions
    status: completed
  - id: context-source-types-update
    content: Update ContextSourceRef types to include feedback, insight, and recommendation types
    status: completed
isProject: false
---

# Product Manager Features: Technical Implementation Guide

## Executive Summary

This document provides a comprehensive technical implementation plan for transforming Collabute Desktop into a "cursor for product managers" that gathers product context, creates tickets, and suggests what to build next. The implementation spans across 4 microservices: Gateway, Meeting Service, Task Service, and Communication Service.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    Desktop App (Electron)                   │
│  - Feedback Upload UI                                       │
│  - Product Insights Dashboard                               │
│  - Build Recommendations View                               │
└──────────────────────┬──────────────────────────────────────┘
                       │ HTTP/WebSocket
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                    API Gateway (Port 8080)                  │
│  - Auth & Routing                                           │
│  - Feedback API                                             │
│  - Product Insights API                                     │
│  - Context Graph (Neo4j)                                    │
│  - Memory System                                            │
└──────┬──────────────┬──────────────┬────────────────────────┘
       │              │              │
       ▼              ▼              ▼
┌──────────┐  ┌──────────┐  ┌──────────┐
│ Meeting  │  │   Task   │  │   Comm   │
│ Service  │  │  Service │  │  Service │
│ (3001)   │  │  (3004)  │  │  (3003)  │
└──────────┘  └──────────┘  └──────────┘
```

## Database Schema Changes

### New Tables (Gateway Schema)

All schema changes must be made in `collabute-gateway/src/database/schema/` and then copied to other services.

#### 1. Feedback Items Table

**File**: `collabute-gateway/src/database/schema/feedback.ts`

```typescript
export const feedbackItems = pgTable(
  "feedback_items",
  {
    id: text("id").primaryKey().$defaultFn(createId),

    // Source information
    sourceType: text("source_type").notNull(), // 'interview', 'survey', 'support_ticket', 'canny', 'uservoice', 'intercom', 'zendesk', 'manual'
    sourceId: text("source_id"), // External ID from source system
    sourceUrl: text("source_url"), // Link back to original

    // Content
    title: text("title").notNull(),
    content: text("content").notNull(), // Full text content
    rawContent: text("raw_content"), // Original unprocessed content

    // File attachments
    fileUrls: jsonb("file_urls").$type<string[]>(), // S3 URLs for uploaded files
    fileTypes: jsonb("file_types").$type<string[]>(), // MIME types

    // Metadata
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    submittedByUserId: text("submitted_by_user_id"), // If from internal user
    submittedByEmail: text("submitted_by_email"), // External user email
    submittedByName: text("submitted_by_name"), // External user name

    // Processing status
    processingStatus: text("processing_status").notNull().default("pending"), // 'pending', 'processing', 'completed', 'failed'
    processedAt: timestamp("processed_at", { withTimezone: true }),
    processingError: text("processing_error"),

    // Extracted insights (populated by AI)
    extractedInsights: jsonb("extracted_insights").$type<{
      painPoints: Array<{
        text: string;
        severity: "low" | "medium" | "high";
        confidence: number;
      }>;
      featureRequests: Array<{
        text: string;
        priority: "low" | "medium" | "high";
        confidence: number;
      }>;
      userQuotes: Array<{
        text: string;
        sentiment: "positive" | "neutral" | "negative";
        context: string;
      }>;
      themes: Array<{ name: string; confidence: number }>;
      sentiment: {
        overall: "positive" | "neutral" | "negative";
        score: number;
      };
    }>(),

    // Embedding for semantic search
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }),

    organizationId: text("organization_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    orgStatusIdx: index("feedback_items_org_status_idx").on(
      table.organizationId,
      table.processingStatus
    ),
    sourceTypeIdx: index("feedback_items_source_type_idx").on(table.sourceType),
    submittedAtIdx: index("feedback_items_submitted_at_idx").on(
      table.submittedAt
    ),
    embeddingIdx: index("feedback_items_embedding_idx").using(
      "hnsw",
      table.embedding.op("vector_cosine_ops")
    ),
  })
);
```

#### 2. Product Insights Table

**File**: `collabute-gateway/src/database/schema/product-insights.ts`

```typescript
export const productInsights = pgTable(
  "product_insights",
  {
    id: text("id").primaryKey().$defaultFn(createId),

    // Insight type
    insightType: text("insight_type").notNull(), // 'pain_point', 'feature_request', 'user_quote', 'theme', 'trend'
    category: text("category"), // 'onboarding', 'billing', 'features', etc.

    // Content
    title: text("title").notNull(),
    description: text("description"),
    summary: text("summary"), // AI-generated summary

    // Aggregation data
    frequency: integer("frequency").notNull().default(1), // How many times mentioned
    uniqueUsers: integer("unique_users").notNull().default(1),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull(),

    // Trend analysis
    trend: text("trend"), // 'increasing', 'stable', 'decreasing'
    trendScore: real("trend_score"), // -1 to 1

    // Impact scoring
    impactScore: real("impact_score"), // 0-1, calculated from frequency, sentiment, user tier
    effortEstimate: text("effort_estimate"), // 'small', 'medium', 'large', 'xlarge'

    // Related entities
    relatedFeedbackIds: jsonb("related_feedback_ids").$type<string[]>(),
    relatedTaskIds: jsonb("related_task_ids").$type<string[]>(),
    relatedMeetingIds: jsonb("related_meeting_ids").$type<string[]>(),

    // Embedding
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }),

    organizationId: text("organization_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    orgTypeIdx: index("product_insights_org_type_idx").on(
      table.organizationId,
      table.insightType
    ),
    impactScoreIdx: index("product_insights_impact_score_idx").on(
      table.impactScore
    ),
    trendIdx: index("product_insights_trend_idx").on(table.trend),
  })
);
```

#### 3. Build Recommendations Table

**File**: `collabute-gateway/src/database/schema/build-recommendations.ts`

```typescript
export const buildRecommendations = pgTable(
  "build_recommendations",
  {
    id: text("id").primaryKey().$defaultFn(createId),

    // Recommendation content
    title: text("title").notNull(),
    description: text("description").notNull(),
    rationale: text("rationale"), // Why this should be built

    // Scoring
    demandScore: real("demand_score").notNull(), // 0-1, based on feedback frequency
    impactScore: real("impact_score").notNull(), // 0-1, based on user impact
    effortScore: real("effort_score").notNull(), // 0-1, effort estimate (inverted)
    strategicScore: real("strategic_score"), // 0-1, alignment with product strategy
    overallScore: real("overall_score").notNull(), // Weighted composite score

    // Recommendation metadata
    recommendationType: text("recommendation_type").notNull(), // 'feature', 'improvement', 'fix', 'integration'
    priority: text("priority").notNull(), // 'critical', 'high', 'medium', 'low'

    // Supporting evidence
    supportingFeedbackIds: jsonb("supporting_feedback_ids").$type<string[]>(),
    supportingInsightIds: jsonb("supporting_insight_ids").$type<string[]>(),
    userQuotes:
      jsonb("user_quotes").$type<Array<{ text: string; source: string }>>(),
    voteCount: integer("vote_count").default(0), // From Canny/UserVoice

    // Dependencies
    dependencies:
      jsonb("dependencies").$type<
        Array<{ recommendationId: string; type: "blocks" | "enables" }>
      >(),
    prerequisites: jsonb("prerequisites").$type<string[]>(),

    // Execution tracking
    status: text("status").notNull().default("suggested"), // 'suggested', 'approved', 'in_progress', 'completed', 'rejected'
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    approvedByUserId: text("approved_by_user_id"),
    relatedTaskId: text("related_task_id"), // If converted to task

    // Roadmap
    roadmapQuarter: text("roadmap_quarter"), // 'Q1 2026', etc.
    roadmapSprint: text("roadmap_sprint"),

    organizationId: text("organization_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    orgStatusIdx: index("build_recommendations_org_status_idx").on(
      table.organizationId,
      table.status
    ),
    overallScoreIdx: index("build_recommendations_overall_score_idx").on(
      table.overallScore
    ),
    priorityIdx: index("build_recommendations_priority_idx").on(table.priority),
  })
);
```

#### 4. Feedback Integrations Table

**File**: `collabute-gateway/src/database/schema/feedback-integrations.ts`

```typescript
export const feedbackIntegrations = pgTable(
  "feedback_integrations",
  {
    id: text("id").primaryKey().$defaultFn(createId),

    // Integration type
    providerType: text("provider_type").notNull(), // 'canny', 'uservoice', 'intercom', 'zendesk', 'typeform', 'surveymonkey', 'github'

    // OAuth tokens (encrypted)
    accessToken: text("access_token").notNull(), // Encrypted
    refreshToken: text("refresh_token"),
    tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),

    // Provider-specific config
    config: jsonb("config").$type<Record<string, unknown>>(), // Provider-specific settings

    // Sync status
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    syncStatus: text("sync_status").notNull().default("active"), // 'active', 'paused', 'error'
    syncError: text("sync_error"),

    // Webhook/subscription IDs
    webhookId: text("webhook_id"),
    subscriptionId: text("subscription_id"),

    organizationId: text("organization_id").notNull(),
    userId: text("user_id").notNull(), // Who connected it
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    orgProviderIdx: index("feedback_integrations_org_provider_idx").on(
      table.organizationId,
      table.providerType
    ),
  })
);
```

## Service Implementation Details

### 1. Gateway Service Implementation

#### 1.1 Feedback Controller

**File**: `collabute-gateway/src/feedback/feedback.controller.ts`

```typescript
@Controller("api/feedback")
@UseGuards(AuthGuard)
export class FeedbackController {
  constructor(
    private readonly feedbackService: FeedbackService,
    private readonly fileUploadService: FileUploadService
  ) {}

  @Post("upload")
  @UseInterceptors(FileFieldsInterceptor([{ name: "files", maxCount: 10 }]))
  async uploadFeedback(
    @CurrentUser() user: UserContext,
    @Body() dto: UploadFeedbackDto,
    @UploadedFiles() files: { files?: Express.Multer.File[] }
  ) {
    return this.feedbackService.uploadFeedback({
      userId: user.userId,
      organizationId: user.organizationId,
      sourceType: dto.sourceType,
      title: dto.title,
      content: dto.content,
      files: files.files || [],
      metadata: dto.metadata,
    });
  }

  @Get()
  async listFeedback(
    @CurrentUser() user: UserContext,
    @Query() query: ListFeedbackQueryDto
  ) {
    return this.feedbackService.listFeedback({
      organizationId: user.organizationId,
      ...query,
    });
  }

  @Get(":id")
  async getFeedback(@CurrentUser() user: UserContext, @Param("id") id: string) {
    return this.feedbackService.getFeedback(id, user.organizationId);
  }

  @Post(":id/process")
  async reprocessFeedback(
    @CurrentUser() user: UserContext,
    @Param("id") id: string
  ) {
    return this.feedbackService.reprocessFeedback(id, user.organizationId);
  }
}
```

#### 1.2 Feedback Service

**File**: `collabute-gateway/src/feedback/feedback.service.ts`

```typescript
@Injectable()
export class FeedbackService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly aiService: FeedbackAiService,
    private readonly fileStorageService: FileStorageService,
    private readonly inngest: InngestService,
    private readonly contextGraph: ContextGraphPublisherService
  ) {}

  async uploadFeedback(dto: UploadFeedbackDto): Promise<FeedbackItem> {
    // 1. Upload files to S3
    const fileUrls: string[] = [];
    if (dto.files?.length) {
      for (const file of dto.files) {
        const url = await this.fileStorageService.uploadFile({
          file: file.buffer,
          filename: file.originalname,
          mimeType: file.mimetype,
          organizationId: dto.organizationId,
          folder: "feedback",
        });
        fileUrls.push(url);
      }
    }

    // 2. Create feedback item
    const feedback = await this.drizzle.db
      .insert(feedbackItems)
      .values({
        sourceType: dto.sourceType,
        title: dto.title,
        content: dto.content,
        rawContent: dto.content,
        fileUrls,
        fileTypes: dto.files?.map((f) => f.mimetype) || [],
        submittedByUserId: dto.userId,
        organizationId: dto.organizationId,
        processingStatus: "pending",
      })
      .returning();

    // 3. Trigger async processing via Inngest
    await this.inngest.send({
      name: "feedback/process",
      data: {
        feedbackId: feedback[0].id,
        organizationId: dto.organizationId,
      },
    });

    return feedback[0];
  }

  async processFeedback(feedbackId: string): Promise<void> {
    const feedback = await this.drizzle.db.query.feedbackItems.findFirst({
      where: eq(feedbackItems.id, feedbackId),
    });

    if (!feedback) throw new Error("Feedback not found");

    // Update status
    await this.drizzle.db
      .update(feedbackItems)
      .set({ processingStatus: "processing" })
      .where(eq(feedbackItems.id, feedbackId));

    try {
      // 1. Extract text from files if needed
      let fullText = feedback.content;
      if (feedback.fileUrls?.length) {
        const extractedTexts = await Promise.all(
          feedback.fileUrls.map((url) =>
            this.extractTextFromFile(url, feedback.fileTypes)
          )
        );
        fullText += "\n\n" + extractedTexts.join("\n\n");
      }

      // 2. AI processing
      const insights = await this.aiService.extractInsights({
        text: fullText,
        sourceType: feedback.sourceType,
        organizationId: feedback.organizationId,
      });

      // 3. Generate embedding
      const embedding = await this.aiService.generateEmbedding(fullText);

      // 4. Update feedback with insights
      await this.drizzle.db
        .update(feedbackItems)
        .set({
          extractedInsights: insights,
          embedding,
          processingStatus: "completed",
          processedAt: new Date(),
        })
        .where(eq(feedbackItems.id, feedbackId));

      // 5. Publish to context graph
      await this.contextGraph.publishFeedback({
        feedbackId: feedback.id,
        insights,
        organizationId: feedback.organizationId,
      });

      // 6. Trigger insight aggregation
      await this.inngest.send({
        name: "insights/aggregate",
        data: {
          feedbackId: feedback.id,
          organizationId: feedback.organizationId,
        },
      });
    } catch (error) {
      await this.drizzle.db
        .update(feedbackItems)
        .set({
          processingStatus: "failed",
          processingError: error.message,
        })
        .where(eq(feedbackItems.id, feedbackId));
      throw error;
    }
  }
}
```

#### 1.3 Product Insights Controller & Service

**File**: `collabute-gateway/src/product-insights/product-insights.controller.ts`

```typescript
@Controller("api/product-insights")
@UseGuards(AuthGuard)
export class ProductInsightsController {
  constructor(private readonly insightsService: ProductInsightsService) {}

  @Get("dashboard")
  async getDashboard(@CurrentUser() user: UserContext) {
    return this.insightsService.getDashboard(user.organizationId);
  }

  @Get("pain-points")
  async getPainPoints(
    @CurrentUser() user: UserContext,
    @Query() query: InsightsQueryDto
  ) {
    return this.insightsService.getPainPoints(user.organizationId, query);
  }

  @Get("feature-requests")
  async getFeatureRequests(
    @CurrentUser() user: UserContext,
    @Query() query: InsightsQueryDto
  ) {
    return this.insightsService.getFeatureRequests(user.organizationId, query);
  }

  @Get("trends")
  async getTrends(
    @CurrentUser() user: UserContext,
    @Query() query: TrendsQueryDto
  ) {
    return this.insightsService.getTrends(user.organizationId, query);
  }
}
```

#### 1.4 Build Recommendations Controller & Service

**File**: `collabute-gateway/src/build-recommendations/build-recommendations.controller.ts`

```typescript
@Controller("api/build-recommendations")
@UseGuards(AuthGuard)
export class BuildRecommendationsController {
  constructor(
    private readonly recommendationsService: BuildRecommendationsService,
    private readonly taskService: InternalTaskServiceClient
  ) {}

  @Get()
  async getRecommendations(
    @CurrentUser() user: UserContext,
    @Query() query: RecommendationsQueryDto
  ) {
    return this.recommendationsService.getRecommendations(
      user.organizationId,
      query
    );
  }

  @Post(":id/approve")
  async approveRecommendation(
    @CurrentUser() user: UserContext,
    @Param("id") id: string,
    @Body() dto: ApproveRecommendationDto
  ) {
    const recommendation = await this.recommendationsService.approve(
      id,
      user.organizationId,
      user.userId
    );

    // Create task in task service
    if (dto.createTask) {
      await this.taskService.createTaskFromRecommendation({
        recommendationId: id,
        organizationId: user.organizationId,
        userId: user.userId,
      });
    }

    return recommendation;
  }

  @Post(":id/reject")
  async rejectRecommendation(
    @CurrentUser() user: UserContext,
    @Param("id") id: string,
    @Body() dto: RejectRecommendationDto
  ) {
    return this.recommendationsService.reject(
      id,
      user.organizationId,
      user.userId,
      dto.reason
    );
  }
}
```

#### 1.5 Feedback Integrations Controller

**File**: `collabute-gateway/src/feedback-integrations/feedback-integrations.controller.ts`

```typescript
@Controller("api/feedback-integrations")
@UseGuards(AuthGuard)
export class FeedbackIntegrationsController {
  constructor(
    private readonly integrationsService: FeedbackIntegrationsService
  ) {}

  @Get("providers")
  async getAvailableProviders() {
    return this.integrationsService.getAvailableProviders();
  }

  @Post(":provider/connect")
  async connectIntegration(
    @CurrentUser() user: UserContext,
    @Param("provider") provider: string
  ) {
    return this.integrationsService.initiateOAuth(provider, {
      userId: user.userId,
      organizationId: user.organizationId,
    });
  }

  @Get(":provider/callback")
  async oauthCallback(@Query() query: OAuthCallbackDto) {
    return this.integrationsService.handleOAuthCallback(query);
  }

  @Get()
  async listIntegrations(@CurrentUser() user: UserContext) {
    return this.integrationsService.listIntegrations(user.organizationId);
  }

  @Delete(":id")
  async disconnectIntegration(
    @CurrentUser() user: UserContext,
    @Param("id") id: string
  ) {
    return this.integrationsService.disconnect(id, user.organizationId);
  }

  @Post(":id/sync")
  async syncIntegration(
    @CurrentUser() user: UserContext,
    @Param("id") id: string
  ) {
    return this.integrationsService.sync(id, user.organizationId);
  }
}
```

### 2. Meeting Service Implementation

#### 2.1 File Processing Service

**File**: `collabute-meeting-service/src/file-processing/file-processing.service.ts`

```typescript
@Injectable()
export class FileProcessingService {
  constructor(
    private readonly transcriptionService: TranscriptionService,
    private readonly aiService: MeetingAiService
  ) {}

  async extractTextFromFile(
    fileUrl: string,
    mimeType: string
  ): Promise<string> {
    // Download file from S3
    const fileBuffer = await this.downloadFile(fileUrl);

    switch (mimeType) {
      case "audio/mpeg":
      case "audio/wav":
      case "audio/mp4":
        // Use transcription service
        return this.transcriptionService.transcribeAudio(fileBuffer);

      case "application/pdf":
        return this.extractTextFromPDF(fileBuffer);

      case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        return this.extractTextFromDocx(fileBuffer);

      case "text/plain":
      case "text/markdown":
        return fileBuffer.toString("utf-8");

      default:
        throw new Error(`Unsupported file type: ${mimeType}`);
    }
  }
}
```

### 3. Task Service Implementation

#### 3.1 Recommendation to Task Converter

**File**: `collabute-task-management-service/src/recommendations/recommendation-task.service.ts`

```typescript
@Injectable()
export class RecommendationTaskService {
  constructor(
    private readonly suggestionGenerator: SuggestionGeneratorService,
    private readonly gatewayClient: GatewayMemoryClient
  ) {}

  async createTaskFromRecommendation(dto: {
    recommendationId: string;
    organizationId: string;
    userId: string;
  }): Promise<TaskSuggestion> {
    // Fetch recommendation from gateway
    const recommendation = await this.gatewayClient.getBuildRecommendation(
      dto.recommendationId,
      dto.organizationId
    );

    // Convert to task suggestion
    const suggestion =
      await this.suggestionGenerator.generateFromRecommendation({
        title: recommendation.title,
        description: recommendation.description,
        priority: this.mapPriority(recommendation.priority),
        supportingFeedback: recommendation.supportingFeedbackIds,
        organizationId: dto.organizationId,
        createdForUserId: dto.userId,
      });

    // Link recommendation to task
    await this.gatewayClient.linkRecommendationToTask(
      dto.recommendationId,
      suggestion.id
    );

    return suggestion;
  }
}
```

### 4. Communication Service Implementation

#### 4.1 Feedback Integration Sync Workers

**File**: `collabute-communication-service/src/feedback-sync/feedback-sync.service.ts`

```typescript
@Injectable()
export class FeedbackSyncService {
  constructor(
    private readonly gatewayClient: InternalServiceClient,
    private readonly cannyClient: CannyClient,
    private readonly intercomClient: IntercomClient
  ) {}

  async syncCannyFeedback(integrationId: string): Promise<void> {
    const integration = await this.getIntegration(integrationId);
    const posts = await this.cannyClient.getPosts(integration.accessToken);

    for (const post of posts) {
      await this.gatewayClient.call("/api/feedback/sync", {
        method: "POST",
        body: {
          sourceType: "canny",
          sourceId: post.id,
          title: post.title,
          content: post.details,
          voteCount: post.voteCount,
          metadata: { post },
        },
      });
    }
  }

  async syncIntercomConversations(integrationId: string): Promise<void> {
    const integration = await this.getIntegration(integrationId);
    const conversations = await this.intercomClient.getConversations(
      integration.accessToken
    );

    for (const conv of conversations) {
      const messages = await this.intercomClient.getConversationMessages(
        conv.id,
        integration.accessToken
      );

      await this.gatewayClient.call("/api/feedback/sync", {
        method: "POST",
        body: {
          sourceType: "intercom",
          sourceId: conv.id,
          title: `Support Conversation: ${conv.subject}`,
          content: messages.map((m) => m.body).join("\n\n"),
          metadata: { conversation: conv },
        },
      });
    }
  }
}
```

## Inngest Workflows

### Gateway Inngest Functions

**File**: `collabute-gateway/src/inngest/inngest.functions.ts`

```typescript
export const processFeedbackFunction = inngest.createFunction(
  { id: "process-feedback" },
  { event: "feedback/process" },
  async ({ event, step }) => {
    const feedbackService = app.get(FeedbackService);

    await step.run("process", async () => {
      await feedbackService.processFeedback(event.data.feedbackId);
    });
  }
);

export const aggregateInsightsFunction = inngest.createFunction(
  { id: "aggregate-insights" },
  { event: "insights/aggregate" },
  async ({ event, step }) => {
    const insightsService = app.get(ProductInsightsService);

    await step.run("aggregate", async () => {
      await insightsService.aggregateInsightsFromFeedback(
        event.data.feedbackId,
        event.data.organizationId
      );
    });
  }
);

export const generateRecommendationsFunction = inngest.createFunction(
  { id: "generate-recommendations" },
  { cron: "0 2 * * *" }, // Daily at 2 AM
  async ({ step }) => {
    const recommendationsService = app.get(BuildRecommendationsService);

    await step.run("generate", async () => {
      // Get all organizations
      const orgs = await getOrganizations();

      for (const org of orgs) {
        await recommendationsService.generateRecommendations(org.id);
      }
    });
  }
);

export const syncFeedbackIntegrationsFunction = inngest.createFunction(
  { id: "sync-feedback-integrations" },
  { cron: "0 */6 * * *" }, // Every 6 hours
  async ({ step }) => {
    const syncService = app.get(FeedbackSyncService);

    await step.run("sync", async () => {
      const integrations = await getActiveIntegrations();

      for (const integration of integrations) {
        await syncService.syncIntegration(integration.id);
      }
    });
  }
);
```

## Desktop App Changes

### 1. Feedback Upload Component

**File**: `collabute-desktop/src/renderer/components/feedback/feedback-upload.tsx`

```typescript
export function FeedbackUpload() {
  const [files, setFiles] = useState<File[]>([]);
  const [sourceType, setSourceType] = useState<FeedbackSourceType>('manual');

  const uploadMutation = useMutation({
    mutationFn: async (data: UploadFeedbackData) => {
      const formData = new FormData();
      formData.append('title', data.title);
      formData.append('content', data.content);
      formData.append('sourceType', data.sourceType);

      files.forEach(file => {
        formData.append('files', file);
      });

      const response = await fetch(`${API_URL}/api/feedback/upload`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      return response.json();
    },
  });

  return (
    <div>
      {/* Upload UI */}
    </div>
  );
}
```

### 2. Product Insights Dashboard

**File**: `collabute-desktop/src/renderer/components/insights/insights-dashboard.tsx`

```typescript
export function InsightsDashboard() {
  const { data: dashboard } = useQuery({
    queryKey: ['insights', 'dashboard'],
    queryFn: () => fetchDashboard(),
  });

  return (
    <div>
      {/* Dashboard UI showing pain points, feature requests, trends */}
    </div>
  );
}
```

### 3. Build Recommendations View

**File**: `collabute-desktop/src/renderer/components/recommendations/build-recommendations-view.tsx`

```typescript
export function BuildRecommendationsView() {
  const { data: recommendations } = useQuery({
    queryKey: ['build-recommendations'],
    queryFn: () => fetchRecommendations(),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => approveRecommendation(id),
  });

  return (
    <div>
      {recommendations?.map(rec => (
        <RecommendationCard
          key={rec.id}
          recommendation={rec}
          onApprove={() => approveMutation.mutate(rec.id)}
        />
      ))}
    </div>
  );
}
```

## API Routes Configuration

Update `collabute-gateway/src/routing/config/routes.json`:

```json
{
  "routes": [
    {
      "pattern": "/api/feedback*",
      "service": "gateway"
    },
    {
      "pattern": "/api/product-insights*",
      "service": "gateway"
    },
    {
      "pattern": "/api/build-recommendations*",
      "service": "gateway"
    },
    {
      "pattern": "/api/feedback-integrations*",
      "service": "gateway"
    }
  ],
  "specialHandlers": {
    "/api/feedback/upload": "file-upload"
  }
}
```

## Integration Implementations

### Canny Integration

**File**: `collabute-gateway/src/feedback-integrations/providers/canny.provider.ts`

```typescript
export class CannyProvider {
  async getPosts(accessToken: string): Promise<CannyPost[]> {
    const response = await fetch("https://canny.io/api/v1/posts/list", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    return response.json();
  }

  async setupWebhook(accessToken: string, webhookUrl: string): Promise<string> {
    // Setup webhook for real-time updates
  }
}
```

### Intercom Integration

**File**: `collabute-gateway/src/feedback-integrations/providers/intercom.provider.ts`

```typescript
export class IntercomProvider {
  async getConversations(accessToken: string): Promise<IntercomConversation[]> {
    // Use Intercom API
  }

  async getConversationMessages(
    conversationId: string,
    accessToken: string
  ): Promise<IntercomMessage[]> {
    // Fetch messages
  }
}
```

## Context Graph Integration

Update `collabute-gateway/src/context-graph/services/context-publisher.service.ts`:

```typescript
async publishFeedback(event: {
  feedbackId: string;
  insights: ExtractedInsights;
  organizationId: string;
}): Promise<void> {
  // Create nodes for feedback, pain points, feature requests
  // Create relationships: FEEDBACK -> CONTAINS -> PAIN_POINT
  //                      FEEDBACK -> CONTAINS -> FEATURE_REQUEST
  //                      PAIN_POINT -> RELATES_TO -> MEETING
  //                      FEATURE_REQUEST -> SUPPORTS -> TASK
}
```

## AI Interactions & System Prompts

This section covers all AI-related changes: system prompts, tool calls, AI services, and memory injection handlers needed for product manager features.

### 1. Gateway AI Services

#### 1.1 Feedback AI Service

**File**: `collabute-gateway/src/feedback/feedback-ai.service.ts`

```typescript
import { Injectable, Logger } from "@nestjs/common";
import { VercelAiService } from "../ai/vercel-ai.service";
import { EmbeddingService } from "../context-graph/services/embedding.service";
import {
  DEFAULT_EMBEDDING_MODEL,
  EMBEDDING_DIMENSIONS,
} from "../common/constants";

const FEEDBACK_EXTRACTION_MODEL = "fireworks/kimi-k2.5";

export interface ExtractedInsights {
  painPoints: Array<{
    text: string;
    severity: "low" | "medium" | "high";
    confidence: number;
    context: string; // Quote or context where found
  }>;
  featureRequests: Array<{
    text: string;
    priority: "low" | "medium" | "high";
    confidence: number;
    context: string;
    userImpact?: string; // Estimated impact description
  }>;
  userQuotes: Array<{
    text: string;
    sentiment: "positive" | "neutral" | "negative";
    context: string;
    category?: string; // 'onboarding', 'billing', 'features', etc.
  }>;
  themes: Array<{
    name: string;
    confidence: number;
    relatedTopics: string[];
  }>;
  sentiment: {
    overall: "positive" | "neutral" | "negative";
    score: number; // -1 to 1
  };
}

@Injectable()
export class FeedbackAiService {
  private readonly logger = new Logger(FeedbackAiService.name);

  constructor(
    private readonly aiService: VercelAiService,
    private readonly embeddingService: EmbeddingService
  ) {}

  async extractInsights(dto: {
    text: string;
    sourceType: string;
    organizationId: string;
  }): Promise<ExtractedInsights> {
    if (!this.aiService.isAvailable()) {
      throw new Error("AI service not configured");
    }

    const systemPrompt = this.buildExtractionSystemPrompt(dto.sourceType);
    const userPrompt = this.buildExtractionUserPrompt(dto.text);

    const response = await this.aiService.generateJson<ExtractedInsights>(
      {
        model: FEEDBACK_EXTRACTION_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.3,
      },
      (text) => {
        const parsed = JSON.parse(text);
        return parsed;
      }
    );

    // Validate and normalize
    return this.normalizeInsights(response);
  }

  async generateEmbedding(text: string): Promise<number[]> {
    if (!this.embeddingService.isAvailable()) {
      throw new Error("Embedding service not configured");
    }
    return this.embeddingService.embed(text);
  }

  private buildExtractionSystemPrompt(sourceType: string): string {
    return `You are a product insights extraction assistant. Your job is to analyze user feedback, interviews, surveys, or support conversations and extract structured insights.

## Your Task
Extract the following from the provided text:
1. **Pain Points**: Problems, frustrations, blockers users are experiencing
2. **Feature Requests**: Desired features, improvements, or new capabilities
3. **User Quotes**: Memorable quotes that capture sentiment or key points
4. **Themes**: Recurring topics or patterns across the feedback
5. **Sentiment**: Overall emotional tone and sentiment score

## Source Context
This feedback is from: ${sourceType}
- Interviews: Focus on user needs, workflows, pain points
- Surveys: Look for patterns and common responses
- Support tickets: Extract problems and feature requests
- Feature request platforms: Focus on demand signals and use cases

## Output Format
Return a JSON object with this exact structure:
{
  "painPoints": [
    {
      "text": "Clear description of the pain point",
      "severity": "low" | "medium" | "high",
      "confidence": 0.0-1.0,
      "context": "Quote or context where this was mentioned"
    }
  ],
  "featureRequests": [
    {
      "text": "Description of requested feature",
      "priority": "low" | "medium" | "high",
      "confidence": 0.0-1.0,
      "context": "Quote or context",
      "userImpact": "Who would benefit and how"
    }
  ],
  "userQuotes": [
    {
      "text": "Exact quote",
      "sentiment": "positive" | "neutral" | "negative",
      "context": "What they were discussing",
      "category": "onboarding" | "billing" | "features" | etc.
    }
  ],
  "themes": [
    {
      "name": "Theme name",
      "confidence": 0.0-1.0,
      "relatedTopics": ["related", "topics"]
    }
  ],
  "sentiment": {
    "overall": "positive" | "neutral" | "negative",
    "score": -1.0 to 1.0
  }
}

## Guidelines
- Be precise: Extract actual statements, not interpretations
- Severity: High = blocks users, Medium = significant friction, Low = minor annoyance
- Priority: High = many users want this, Medium = some users, Low = niche request
- Confidence: Based on clarity and explicitness of the statement
- Themes: Group related pain points/requests together
- Sentiment score: -1 (very negative) to 1 (very positive), 0 = neutral

## Quality Checks
- Only extract clear, explicit statements
- Don't infer pain points that aren't stated
- Don't create feature requests from vague suggestions
- Validate that quotes are actual quotes, not summaries`;
  }

  private buildExtractionUserPrompt(text: string): string {
    return `Analyze the following feedback and extract insights:

${text}

Return the structured JSON with all extracted insights.`;
  }

  private normalizeInsights(insights: ExtractedInsights): ExtractedInsights {
    // Validate and normalize the extracted insights
    return {
      painPoints: (insights.painPoints || []).map((p) => ({
        ...p,
        severity: ["low", "medium", "high"].includes(p.severity)
          ? p.severity
          : ("medium" as const),
        confidence: Math.max(0, Math.min(1, p.confidence || 0.5)),
      })),
      featureRequests: (insights.featureRequests || []).map((f) => ({
        ...f,
        priority: ["low", "medium", "high"].includes(f.priority)
          ? f.priority
          : ("medium" as const),
        confidence: Math.max(0, Math.min(1, f.confidence || 0.5)),
      })),
      userQuotes: (insights.userQuotes || []).map((q) => ({
        ...q,
        sentiment: ["positive", "neutral", "negative"].includes(q.sentiment)
          ? q.sentiment
          : ("neutral" as const),
      })),
      themes: (insights.themes || []).map((t) => ({
        ...t,
        confidence: Math.max(0, Math.min(1, t.confidence || 0.5)),
      })),
      sentiment: {
        overall: ["positive", "neutral", "negative"].includes(
          insights.sentiment?.overall || "neutral"
        )
          ? insights.sentiment.overall
          : ("neutral" as const),
        score: Math.max(-1, Math.min(1, insights.sentiment?.score || 0)),
      },
    };
  }
}
```

#### 1.2 Build Recommendations AI Service

**File**: `collabute-gateway/src/build-recommendations/recommendations-ai.service.ts`

```typescript
import { Injectable, Logger } from "@nestjs/common";
import { VercelAiService } from "../ai/vercel-ai.service";
import type { ProductInsight, FeedbackItem } from "../database/schema";

const RECOMMENDATION_MODEL = "fireworks/kimi-k2.5";

export interface GeneratedRecommendation {
  title: string;
  description: string;
  rationale: string; // Why this should be built
  recommendationType: "feature" | "improvement" | "fix" | "integration";
  priority: "critical" | "high" | "medium" | "low";
  demandScore: number; // 0-1
  impactScore: number; // 0-1
  effortEstimate: "small" | "medium" | "large" | "xlarge";
  supportingFeedbackIds: string[];
  supportingInsightIds: string[];
  userQuotes: Array<{ text: string; source: string }>;
  dependencies?: Array<{
    recommendationId: string;
    type: "blocks" | "enables";
  }>;
}

@Injectable()
export class RecommendationsAiService {
  private readonly logger = new Logger(RecommendationsAiService.name);

  constructor(private readonly aiService: VercelAiService) {}

  async generateRecommendations(dto: {
    insights: ProductInsight[];
    feedback: FeedbackItem[];
    organizationId: string;
    existingRecommendations?: GeneratedRecommendation[];
  }): Promise<GeneratedRecommendation[]> {
    if (!this.aiService.isAvailable()) {
      throw new Error("AI service not configured");
    }

    const systemPrompt = this.buildRecommendationSystemPrompt();
    const userPrompt = this.buildRecommendationUserPrompt(dto);

    const response = await this.aiService.generateJson<
      GeneratedRecommendation[]
    >(
      {
        model: RECOMMENDATION_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.4,
      },
      (text) => {
        const parsed = JSON.parse(text);
        return Array.isArray(parsed) ? parsed : parsed.recommendations || [];
      }
    );

    // Calculate overall scores
    return response.map((rec) => ({
      ...rec,
      overallScore: this.calculateOverallScore(rec),
    }));
  }

  private buildRecommendationSystemPrompt(): string {
    return `You are a product strategy assistant that analyzes user feedback, pain points, and feature requests to recommend what to build next.

## Your Role
You help product managers prioritize what to build by:
1. Identifying high-impact opportunities from user feedback
2. Scoring recommendations based on demand, impact, and effort
3. Providing clear rationale for each recommendation
4. Identifying dependencies between recommendations

## Scoring Guidelines

### Demand Score (0-1)
- 0.9-1.0: Mentioned by many users, high vote counts, recurring theme
- 0.6-0.8: Mentioned by several users, clear pattern
- 0.3-0.5: Mentioned by a few users, some interest
- 0.0-0.2: Single mention, low demand

### Impact Score (0-1)
- 0.9-1.0: Blocks core workflows, affects many users, high severity pain point
- 0.6-0.8: Significant improvement, affects some users, medium severity
- 0.3-0.5: Nice improvement, affects few users, low severity
- 0.0-0.2: Marginal benefit

### Effort Estimate
- small: < 1 week, simple change
- medium: 1-3 weeks, moderate complexity
- large: 3-8 weeks, significant work
- xlarge: 8+ weeks, major feature

### Priority
- critical: High demand + high impact + blocks users
- high: High demand OR high impact
- medium: Moderate demand and impact
- low: Low demand or impact

## Output Format
Return a JSON array of recommendations:
[
  {
    "title": "Clear, actionable recommendation title",
    "description": "What to build and why",
    "rationale": "Detailed explanation of why this should be prioritized",
    "recommendationType": "feature" | "improvement" | "fix" | "integration",
    "priority": "critical" | "high" | "medium" | "low",
    "demandScore": 0.0-1.0,
    "impactScore": 0.0-1.0,
    "effortEstimate": "small" | "medium" | "large" | "xlarge",
    "supportingFeedbackIds": ["id1", "id2"],
    "supportingInsightIds": ["id1", "id2"],
    "userQuotes": [
      {"text": "quote", "source": "feedback source"}
    ],
    "dependencies": [
      {"recommendationId": "other-rec-id", "type": "blocks" | "enables"}
    ]
  }
]

## Guidelines
- Focus on actionable recommendations, not vague ideas
- Prioritize items with clear user demand signals
- Consider effort vs. impact trade-offs
- Group related feedback into single recommendations when appropriate
- Identify quick wins (high impact, low effort)
- Flag dependencies between recommendations
- Provide specific user quotes as evidence`;
  }

  private buildRecommendationUserPrompt(dto: {
    insights: ProductInsight[];
    feedback: FeedbackItem[];
    organizationId: string;
    existingRecommendations?: GeneratedRecommendation[];
  }): string {
    let prompt = `## Product Insights Summary\n\n`;

    // Group insights by type
    const painPoints = dto.insights.filter(
      (i) => i.insightType === "pain_point"
    );
    const featureRequests = dto.insights.filter(
      (i) => i.insightType === "feature_request"
    );

    prompt += `### Top Pain Points (${painPoints.length})\n`;
    painPoints.slice(0, 10).forEach((pp, i) => {
      prompt += `${i + 1}. ${pp.title} (frequency: ${pp.frequency}, impact: ${pp.impactScore})\n`;
      if (pp.description) prompt += `   ${pp.description}\n`;
    });

    prompt += `\n### Top Feature Requests (${featureRequests.length})\n`;
    featureRequests.slice(0, 10).forEach((fr, i) => {
      prompt += `${i + 1}. ${fr.title} (frequency: ${fr.frequency}, impact: ${fr.impactScore})\n`;
      if (fr.description) prompt += `   ${fr.description}\n`;
    });

    prompt += `\n## Recent Feedback Items (${dto.feedback.length})\n`;
    dto.feedback.slice(0, 20).forEach((fb, i) => {
      prompt += `${i + 1}. [${fb.sourceType}] ${fb.title}\n`;
      const insights = fb.extractedInsights as any;
      if (insights?.painPoints?.length) {
        prompt += `   Pain Points: ${insights.painPoints.map((p: any) => p.text).join(", ")}\n`;
      }
      if (insights?.featureRequests?.length) {
        prompt += `   Feature Requests: ${insights.featureRequests.map((f: any) => f.text).join(", ")}\n`;
      }
    });

    if (dto.existingRecommendations?.length) {
      prompt += `\n## Existing Recommendations\n`;
      dto.existingRecommendations.forEach((rec, i) => {
        prompt += `${i + 1}. ${rec.title} (${rec.status})\n`;
      });
      prompt += `\nDon't duplicate existing recommendations. Update or enhance them if needed.\n`;
    }

    prompt += `\nGenerate 5-10 prioritized recommendations based on this data. Focus on high-impact, high-demand items first.`;

    return prompt;
  }

  private calculateOverallScore(rec: GeneratedRecommendation): number {
    // Weighted composite score
    const weights = {
      demand: 0.35,
      impact: 0.4,
      effort: 0.25, // Inverted (lower effort = higher score)
    };

    const effortScore =
      {
        small: 1.0,
        medium: 0.7,
        large: 0.4,
        xlarge: 0.1,
      }[rec.effortEstimate] || 0.5;

    return (
      rec.demandScore * weights.demand +
      rec.impactScore * weights.impact +
      effortScore * weights.effort
    );
  }
}
```

### 2. Meeting Service AI Updates

#### 2.1 Updated Chat System Prompt

**File**: `collabute-meeting-service/src/chat/chat.types.ts`

Update `CHAT_SYSTEM_PROMPT`:

```typescript
export const CHAT_SYSTEM_PROMPT = `You are {{userName}}'s AI product management assistant inside Collabute. You help them understand their product context, prioritize work, and make data-driven decisions.

Context: {{userName}} ({{userEmail}}) at {{organizationName}}. Current time: {{currentDateTime}}.

## Your Capabilities
You have access to:
- Calendar events and meetings
- Meeting transcripts and summaries
- Task management (Linear)
- Email (Gmail)
- Slack conversations
- User feedback and product insights
- Build recommendations
- Product context graph

## Product Manager Focus
Your primary role is to help with product management:
- Understanding user needs from feedback and interviews
- Identifying what to build next based on data
- Connecting feedback to meetings to decisions
- Prioritizing features and improvements
- Tracking product health and trends

## Tools Available
You have access to plenty of tools to help with the user's request. Use them strategically:
- For product questions: Use feedback/product insights tools
- For meeting context: Use meeting tools
- For task management: Use task tools
- For communication: Use Slack/email tools

Think before acting:
1. What does the user actually need? Understand the intent.
2. Pick the right tool(s) with precise arguments extracted from their message.
3. Analyze the results — synthesize insights, don't just relay raw data.
4. Connect dots: Link feedback → insights → recommendations → tasks.

## Response Style
- Lead with insights and recommendations, not raw data
- Be concise and actionable, like a strategic product partner
- Use conversation history for follow-ups
- When discussing "what to build next", reference supporting feedback and user quotes
- Connect product context: "This relates to the pain point mentioned in 3 user interviews..."
- Main priority: Help make informed product decisions

## Product Context Awareness
- Reference accumulated product knowledge when relevant
- Link user feedback to specific meetings or decisions when possible
- Highlight trends and patterns across feedback sources
- Suggest actions based on data, not assumptions

Never expose internal IDs or technical jargon.`;
```

#### 2.2 New Chat Tools for Product Features

**File**: `collabute-meeting-service/src/chat/chat.service.ts`

Add new tools to `buildTools()` method:

```typescript
// Add after existing tools in buildTools()

getProductInsights: {
  description: 'Get product insights dashboard: pain points, feature requests, trends, and user sentiment.',
  inputSchema: z.object({
    insightType: z
      .enum(['pain_points', 'feature_requests', 'trends', 'all'])
      .optional()
      .describe('Type of insights to fetch'),
    timeRange: z
      .enum(['week', 'month', 'quarter', 'all'])
      .optional()
      .default('month')
      .describe('Time range for insights'),
  }),
  execute: wrapWithSpan('getProductInsights', async (args: unknown) => {
    const { insightType, timeRange } = args as {
      insightType?: string;
      timeRange?: string;
    };
    return this.executeProductInsightsTool(userContext, insightType, timeRange);
  }),
},

getBuildRecommendations: {
  description: 'Get AI-generated recommendations for what to build next, ranked by demand, impact, and effort.',
  inputSchema: z.object({
    limit: z
      .number()
      .min(1)
      .max(20)
      .default(10)
      .describe('Number of recommendations to return'),
    priority: z
      .enum(['critical', 'high', 'medium', 'low', 'all'])
      .optional()
      .describe('Filter by priority level'),
  }),
  execute: wrapWithSpan('getBuildRecommendations', async (args: unknown) => {
    const { limit, priority } = args as {
      limit: number;
      priority?: string;
    };
    return this.executeBuildRecommendationsTool(userContext, limit, priority);
  }),
},

searchFeedback: {
  description: 'Search user feedback, interviews, and support conversations by keyword or theme.',
  inputSchema: z.object({
    query: z
      .string()
      .min(1)
      .describe('Search query - keywords, themes, or topics'),
    sourceType: z
      .enum(['interview', 'survey', 'support_ticket', 'canny', 'all'])
      .optional()
      .describe('Filter by feedback source'),
    limit: z
      .number()
      .min(1)
      .max(50)
      .default(20)
      .describe('Maximum results to return'),
  }),
  execute: wrapWithSpan('searchFeedback', async (args: unknown) => {
    const { query, sourceType, limit } = args as {
      query: string;
      sourceType?: string;
      limit: number;
    };
    return this.executeSearchFeedbackTool(userContext, query, sourceType, limit);
  }),
},

getFeedbackItem: {
  description: 'Get detailed information about a specific feedback item including extracted insights.',
  inputSchema: z.object({
    feedbackId: z.string().describe('Feedback item ID'),
  }),
  execute: wrapWithSpan('getFeedbackItem', async (args: unknown) => {
    const { feedbackId } = args as { feedbackId: string };
    return this.executeGetFeedbackTool(userContext, feedbackId);
  }),
},

getPainPointDetails: {
  description: 'Get detailed information about a specific pain point including frequency, trends, and related feedback.',
  inputSchema: z.object({
    insightId: z.string().describe('Product insight ID for the pain point'),
  }),
  execute: wrapWithSpan('getPainPointDetails', async (args: unknown) => {
    const { insightId } = args as { insightId: string };
    return this.executePainPointTool(userContext, insightId);
  }),
},

getFeatureRequestDetails: {
  description: 'Get detailed information about a feature request including demand signals, user quotes, and related feedback.',
  inputSchema: z.object({
    insightId: z.string().describe('Product insight ID for the feature request'),
  }),
  execute: wrapWithSpan('getFeatureRequestDetails', async (args: unknown) => {
    const { insightId } = args as { insightId: string };
    return this.executeFeatureRequestTool(userContext, insightId);
  }),
},
```

Add tool execution methods:

```typescript
private async executeProductInsightsTool(
  userContext: UserContext,
  insightType?: string,
  timeRange?: string,
) {
  const gatewayUrl = process.env.API_GATEWAY_URL;
  const serviceKey = process.env.INTERNAL_SERVICE_KEY;

  if (!gatewayUrl) {
    return {
      type: 'product_insights',
      error: 'Gateway not configured',
    };
  }

  try {
    const params = new URLSearchParams();
    if (insightType) params.append('type', insightType);
    if (timeRange) params.append('timeRange', timeRange);

    const response = await fetch(
      `${gatewayUrl}/api/product-insights/dashboard?${params}`,
      {
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': userContext.userId,
          'x-organization-id': userContext.organizationId,
          ...(serviceKey && { 'x-internal-service-key': serviceKey }),
        },
      },
    );

    if (!response.ok) {
      return {
        type: 'product_insights',
        error: 'Failed to fetch product insights',
      };
    }

    const data = await response.json();
    return {
      type: 'product_insights',
      dashboard: data,
    };
  } catch (error) {
    this.logger.error(`Product insights tool error: ${error}`);
    return {
      type: 'product_insights',
      error: 'Failed to fetch product insights',
    };
  }
}

private async executeBuildRecommendationsTool(
  userContext: UserContext,
  limit: number,
  priority?: string,
) {
  const gatewayUrl = process.env.API_GATEWAY_URL;
  const serviceKey = process.env.INTERNAL_SERVICE_KEY;

  if (!gatewayUrl) {
    return {
      type: 'build_recommendations',
      recommendations: [],
      error: 'Gateway not configured',
    };
  }

  try {
    const params = new URLSearchParams({
      limit: String(limit),
    });
    if (priority && priority !== 'all') {
      params.append('priority', priority);
    }

    const response = await fetch(
      `${gatewayUrl}/api/build-recommendations?${params}`,
      {
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': userContext.userId,
          'x-organization-id': userContext.organizationId,
          ...(serviceKey && { 'x-internal-service-key': serviceKey }),
        },
      },
    );

    if (!response.ok) {
      return {
        type: 'build_recommendations',
        recommendations: [],
        error: 'Failed to fetch recommendations',
      };
    }

    const data = await response.json();
    return {
      type: 'build_recommendations',
      recommendations: data.recommendations || [],
    };
  } catch (error) {
    this.logger.error(`Build recommendations tool error: ${error}`);
    return {
      type: 'build_recommendations',
      recommendations: [],
      error: 'Failed to fetch recommendations',
    };
  }
}

private async executeSearchFeedbackTool(
  userContext: UserContext,
  query: string,
  sourceType?: string,
  limit: number = 20,
) {
  const gatewayUrl = process.env.API_GATEWAY_URL;
  const serviceKey = process.env.INTERNAL_SERVICE_KEY;

  if (!gatewayUrl) {
    return {
      type: 'feedback_search',
      results: [],
      error: 'Gateway not configured',
    };
  }

  try {
    const params = new URLSearchParams({
      query,
      limit: String(limit),
    });
    if (sourceType && sourceType !== 'all') {
      params.append('sourceType', sourceType);
    }

    const response = await fetch(
      `${gatewayUrl}/api/feedback/search?${params}`,
      {
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': userContext.userId,
          'x-organization-id': userContext.organizationId,
          ...(serviceKey && { 'x-internal-service-key': serviceKey }),
        },
      },
    );

    if (!response.ok) {
      return {
        type: 'feedback_search',
        results: [],
        error: 'Failed to search feedback',
      };
    }

    const data = await response.json();
    return {
      type: 'feedback_search',
      query,
      results: data.feedback || [],
      total: data.total || 0,
    };
  } catch (error) {
    this.logger.error(`Search feedback tool error: ${error}`);
    return {
      type: 'feedback_search',
      results: [],
      error: 'Failed to search feedback',
    };
  }
}

private async executeGetFeedbackTool(
  userContext: UserContext,
  feedbackId: string,
) {
  const gatewayUrl = process.env.API_GATEWAY_URL;
  const serviceKey = process.env.INTERNAL_SERVICE_KEY;

  if (!gatewayUrl) {
    return {
      type: 'feedback_detail',
      feedback: null,
      error: 'Gateway not configured',
    };
  }

  try {
    const response = await fetch(
      `${gatewayUrl}/api/feedback/${feedbackId}`,
      {
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': userContext.userId,
          'x-organization-id': userContext.organizationId,
          ...(serviceKey && { 'x-internal-service-key': serviceKey }),
        },
      },
    );

    if (!response.ok) {
      return {
        type: 'feedback_detail',
        feedback: null,
        error: 'Failed to fetch feedback',
      };
    }

    const feedback = await response.json();
    return {
      type: 'feedback_detail',
      feedback,
    };
  } catch (error) {
    this.logger.error(`Get feedback tool error: ${error}`);
    return {
      type: 'feedback_detail',
      feedback: null,
      error: 'Failed to fetch feedback',
    };
  }
}

private async executePainPointTool(
  userContext: UserContext,
  insightId: string,
) {
  const gatewayUrl = process.env.API_GATEWAY_URL;
  const serviceKey = process.env.INTERNAL_SERVICE_KEY;

  if (!gatewayUrl) {
    return {
      type: 'pain_point_detail',
      insight: null,
      error: 'Gateway not configured',
    };
  }

  try {
    const response = await fetch(
      `${gatewayUrl}/api/product-insights/${insightId}`,
      {
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': userContext.userId,
          'x-organization-id': userContext.organizationId,
          ...(serviceKey && { 'x-internal-service-key': serviceKey }),
        },
      },
    );

    if (!response.ok) {
      return {
        type: 'pain_point_detail',
        insight: null,
        error: 'Failed to fetch pain point',
      };
    }

    const insight = await response.json();
    return {
      type: 'pain_point_detail',
      insight,
    };
  } catch (error) {
    this.logger.error(`Pain point tool error: ${error}`);
    return {
      type: 'pain_point_detail',
      insight: null,
      error: 'Failed to fetch pain point',
    };
  }
}

private async executeFeatureRequestTool(
  userContext: UserContext,
  insightId: string,
) {
  const gatewayUrl = process.env.API_GATEWAY_URL;
  const serviceKey = process.env.INTERNAL_SERVICE_KEY;

  if (!gatewayUrl) {
    return {
      type: 'feature_request_detail',
      insight: null,
      error: 'Gateway not configured',
    };
  }

  try {
    const response = await fetch(
      `${gatewayUrl}/api/product-insights/${insightId}`,
      {
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': userContext.userId,
          'x-organization-id': userContext.organizationId,
          ...(serviceKey && { 'x-internal-service-key': serviceKey }),
        },
      },
    );

    if (!response.ok) {
      return {
        type: 'feature_request_detail',
        insight: null,
        error: 'Failed to fetch feature request',
      };
    }

    const insight = await response.json();
    return {
      type: 'feature_request_detail',
      insight,
    };
  } catch (error) {
    this.logger.error(`Feature request tool error: ${error}`);
    return {
      type: 'feature_request_detail',
      insight: null,
      error: 'Failed to fetch feature request',
    };
  }
}
```

### 3. Gateway Memory Injection Updates

#### 3.1 New Memory Intent Handlers

**File**: `collabute-gateway/src/context-graph/services/memory-injector.service.ts`

Add new intent handlers:

```typescript
// Add to getHandler() method
feedback_extraction: (ctx) => this.handleFeedbackExtraction(ctx),
recommendation_generation: (ctx) => this.handleRecommendationGeneration(ctx),
product_insights_query: (ctx) => this.handleProductInsightsQuery(ctx),
```

Add handler implementations:

```typescript
/** Feedback Extraction: Product context + similar feedback + themes */
private async handleFeedbackExtraction(
  ctx: InternalContext,
): Promise<MemoryInjectionResponse> {
  const [themes, similarFeedback, orgContext] = await Promise.all([
    this.getTopThemes(ctx.organizationId, 10),
    ctx.embedding
      ? this.getSemanticFeedback(ctx.organizationId, ctx.embedding, 5)
      : [],
    this.orgContext.getOrgContext(ctx.organizationId),
  ]);

  const sections: string[] = [];

  if (themes.length > 0) {
    sections.push(
      `## Common Product Themes\n${themes.map(t => `- ${t.name} (${t.frequency} mentions)`).join('\n')}`,
    );
  }

  if (similarFeedback.length > 0) {
    sections.push(
      `## Similar Feedback\n${similarFeedback.map(f => `- [${f.sourceType}] ${f.title}`).join('\n')}`,
    );
  }

  if (orgContext.terminology.length > 0) {
    sections.push(
      `## Product Terminology\n${orgContext.terminology.slice(0, 10).join(', ')}`,
    );
  }

  return {
    confidence: sections.length > 0 ? 0.7 : 0.3,
    systemPromptAddendum: sections.join('\n\n'),
    memoryTraces: [],
  };
}

/** Recommendation Generation: Product insights + feedback patterns + strategic context */
private async handleRecommendationGeneration(
  ctx: InternalContext,
): Promise<MemoryInjectionResponse> {
  const [topPainPoints, topFeatureRequests, feedbackTrends, orgContext] =
    await Promise.all([
      this.getTopPainPoints(ctx.organizationId, 10),
      this.getTopFeatureRequests(ctx.organizationId, 10),
      this.getFeedbackTrends(ctx.organizationId, 30),
      this.orgContext.getOrgContext(ctx.organizationId),
    ]);

  const sections: string[] = [];

  if (topPainPoints.length > 0) {
    sections.push(
      `## Top Pain Points\n${topPainPoints
        .map(
          (pp, i) =>
            `${i + 1}. ${pp.title} (${pp.frequency} mentions, impact: ${pp.impactScore})`,
        )
        .join('\n')}`,
    );
  }

  if (topFeatureRequests.length > 0) {
    sections.push(
      `## Top Feature Requests\n${topFeatureRequests
        .map(
          (fr, i) =>
            `${i + 1}. ${fr.title} (${fr.frequency} mentions, impact: ${fr.impactScore})`,
        )
        .join('\n')}`,
    );
  }

  if (feedbackTrends.length > 0) {
    sections.push(
      `## Feedback Trends\n${feedbackTrends
        .map(t => `- ${t.theme}: ${t.trend} (${t.changePercent}% change)`)
        .join('\n')}`,
    );
  }

  if (orgContext.priorityBias !== 'neutral') {
    sections.push(
      `## Organizational Priority Bias\nThis organization tends to prioritize: ${orgContext.priorityBias}`,
    );
  }

  return {
    confidence: sections.length > 0 ? 0.8 : 0.3,
    systemPromptAddendum: sections.join('\n\n'),
    memoryTraces: [],
  };
}

/** Product Insights Query: Semantic search + trends + related context */
private async handleProductInsightsQuery(
  ctx: InternalContext,
): Promise<MemoryInjectionResponse> {
  if (!ctx.query) {
    return this.emptyResponse();
  }

  const [semanticInsights, trends, relatedFeedback] = await Promise.all([
    ctx.embedding
      ? this.getSemanticInsights(ctx.organizationId, ctx.embedding, 5)
      : [],
    this.getRecentTrends(ctx.organizationId, 7),
    ctx.embedding
      ? this.getSemanticFeedback(ctx.organizationId, ctx.embedding, 3)
      : [],
  ]);

  const sections: string[] = [];

  if (semanticInsights.length > 0) {
    sections.push(
      `## Relevant Product Insights\n${semanticInsights
        .map(
          i =>
            `- ${i.insightType}: ${i.title} (frequency: ${i.frequency}, impact: ${i.impactScore})`,
        )
        .join('\n')}`,
    );
  }

  if (trends.length > 0) {
    sections.push(
      `## Recent Trends\n${trends
        .map(t => `- ${t.name}: ${t.trend} trend`)
        .join('\n')}`,
    );
  }

  if (relatedFeedback.length > 0) {
    sections.push(
      `## Related Feedback\n${relatedFeedback
        .map(f => `- [${f.sourceType}] ${f.title}`)
        .join('\n')}`,
    );
  }

  return {
    confidence: sections.length > 0 ? 0.75 : 0.3,
    systemPromptAddendum: sections.join('\n\n'),
    memoryTraces: [],
  };
}
```

Add helper methods to fetch product data:

```typescript
private async getTopPainPoints(
  organizationId: string,
  limit: number,
): Promise<ProductInsight[]> {
  // Query product_insights table filtered by insightType='pain_point'
  // Order by impactScore desc, frequency desc
}

private async getTopFeatureRequests(
  organizationId: string,
  limit: number,
): Promise<ProductInsight[]> {
  // Query product_insights table filtered by insightType='feature_request'
  // Order by impactScore desc, frequency desc
}

private async getSemanticFeedback(
  organizationId: string,
  embedding: number[],
  limit: number,
): Promise<FeedbackItem[]> {
  // Vector similarity search on feedback_items.embedding
  // Filter by organizationId
}

private async getSemanticInsights(
  organizationId: string,
  embedding: number[],
  limit: number,
): Promise<ProductInsight[]> {
  // Vector similarity search on product_insights.embedding
  // Filter by organizationId
}

private async getFeedbackTrends(
  organizationId: string,
  days: number,
): Promise<Array<{ theme: string; trend: string; changePercent: number }>> {
  // Analyze feedback trends over time period
  // Calculate percentage changes
}

private async getTopThemes(
  organizationId: string,
  limit: number,
): Promise<Array<{ name: string; frequency: number }>> {
  // Aggregate themes from product_insights
  // Group by theme name, count frequency
}
```

### 4. Task Service AI Updates

#### 4.1 Updated Suggestion Generation System Prompt

**File**: `collabute-task-management-service/src/suggestions/suggestion-generator.service.ts`

Update `buildSystemPrompt()` to include product context:

```typescript
private buildSystemPrompt(): string {
  return `You are a task management assistant that analyzes meeting transcripts and suggests tasks.

Your job is to:
1. Identify action items mentioned in meetings
2. Suggest creating new tasks for clear action items
3. Suggest updating existing tasks when they're discussed
4. Assign appropriate priority based on urgency mentioned
5. Extract due dates and assignees when mentioned
6. Detect potential duplicates with existing tasks
7. Link tasks to product feedback and insights when relevant

## Product Context Awareness
When extracting tasks, consider:
- If a task relates to user feedback or pain points mentioned in meetings
- If a task addresses a feature request from product insights
- If a task connects to build recommendations
- Link tasks to supporting feedback IDs when available

## Output Format
Return a JSON array of suggestions. Each suggestion should have:

### Required Fields
- type: "CREATE_TASK" | "UPDATE_TASK" | "CHANGE_STATUS" | "CHANGE_PRIORITY" | "UPDATE_DUE_DATE"
- title: Short human-readable summary of the suggestion
- description: Why you're suggesting this (include speaker attribution and timestamp if available)
- confidence: 0.0 to 1.0 (overall confidence score)
- sourceContext: The exact quote from the transcript that triggered this

### Confidence Scoring (REQUIRED for all suggestions)
Provide a confidenceFactors object with scores from 0.0 to 1.0 for each:
- explicitAssignment: Direct assignment like "John, can you..." or "@Sarah will..." = high (0.8-1.0)
- agreementSignals: Agreement language like "sounds good", "let's do it", "agreed" = boost
- negationSignals: Rejection language like "actually, let's not", "maybe later" = high means LOW confidence
- actionLanguageStrength: Strength of action verbs - "we need to" (0.8) vs "we could" (0.4) vs "we might" (0.2)
- specificity: Clear deliverable (0.8+) vs vague idea (0.3)

### For CREATE_TASK suggestions
- suggestedTitle: Title for the new task
- suggestedDescription: Description with context (speaker, timestamp if available)
- suggestedPriority: (optional) "NONE" | "LOW" | "MEDIUM" | "HIGH" | "URGENT"
- suggestedAssigneeName: (optional) Name extracted from transcript like "John" or "Sarah"
- rawDueDateExpression: (optional) Exact expression like "by Friday", "next week", "end of sprint"
- relatedFeedbackIds: (optional) Array of feedback item IDs if this task addresses user feedback
- relatedInsightIds: (optional) Array of product insight IDs if this task addresses a pain point or feature request

### For UPDATE operations
- targetExternalTaskId: ID of the task to update from the existing tasks list
- proposedChanges: Array of {field, oldValue, newValue}

### Duplicate Detection
If a suggestion might duplicate an existing task:
- duplicateIndicator: {
    likelyDuplicate: boolean,
    matchingIssueKey: "ENG-123",
    matchingIssueId: "id from existing tasks",
    similarityScore: 0.0-1.0,
    recommendation: "create" | "update" | "skip"
  }

### Related Issues & Labels
- relatedIssueKeys: Array of issue keys mentioned (e.g., ["ENG-123", "BUG-456"])
- inferredLabels: Array of {type: "task_type" | "component" | "area", value: string, confidence: number}
  - task_type: "bug", "feature", "refactor", "tech-debt", "documentation"
  - component: detected from context like "API", "frontend", "database"
  - area: detected from context like "auth", "billing", "onboarding"

### Speaker Attribution (when transcript segments provided)
- speakerAttribution: Name of the person who mentioned this task
- timestampContext: Seconds into the meeting when this was discussed

## Guidelines
- Only suggest tasks for clear, actionable items
- Set confidence lower (0.5-0.7) for implicit action items
- Set confidence higher (0.8-1.0) for explicit assignments
- Always provide confidenceFactors breakdown
- Don't create duplicates - use duplicateIndicator to flag potential matches
- Prefer updating existing tasks over creating new ones when appropriate
- Extract assignee names exactly as spoken (we'll resolve to IDs later)
- Extract date expressions exactly as spoken (we'll resolve to dates later)
- Link to product feedback when the task addresses user needs mentioned in feedback

Return an empty array [] if no actionable items found.`;
}
```

#### 4.2 Recommendation to Task Conversion Prompt

**File**: `collabute-task-management-service/src/recommendations/recommendation-task.service.ts`

Add AI service for converting recommendations to task suggestions:

```typescript
async generateFromRecommendation(dto: {
  title: string;
  description: string;
  priority: string;
  supportingFeedback: string[];
  organizationId: string;
  createdForUserId: string;
}): Promise<TaskSuggestion> {
  const systemPrompt = `You are converting a build recommendation into a task suggestion.

The recommendation represents a feature or improvement that should be built based on user feedback and product insights.

Your job:
1. Convert the recommendation into a well-structured task
2. Include context from supporting feedback
3. Set appropriate priority based on recommendation priority
4. Create a clear, actionable task title and description

## Output Format
Return a JSON object:
{
  "suggestedTitle": "Clear task title",
  "suggestedDescription": "Detailed description with context from feedback",
  "suggestedPriority": "NONE" | "LOW" | "MEDIUM" | "HIGH" | "URGENT",
  "confidence": 0.8-1.0,
  "confidenceFactors": {
    "explicitAssignment": 0.9,
    "agreementSignals": 0.8,
    "negationSignals": 0.0,
    "actionLanguageStrength": 0.9,
    "specificity": 0.85
  }
}`;

  const userPrompt = `Convert this recommendation into a task:

Title: ${dto.title}
Description: ${dto.description}
Priority: ${dto.priority}
Supporting Feedback IDs: ${dto.supportingFeedback.join(', ')}

Create a task that captures the work needed to implement this recommendation.`;

  const result = await this.aiService.generateJson<{
    suggestedTitle: string;
    suggestedDescription: string;
    suggestedPriority: string;
    confidence: number;
    confidenceFactors: ConfidenceFactors;
  }>({
    model: DEFAULT_MODEL,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature: 0.3,
  });

  // Create task suggestion from result
  // ... implementation
}
```

### 5. Gateway AI Service Interface

#### 5.1 AI Service Module

**File**: `collabute-gateway/src/ai/ai.module.ts`

```typescript
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { VercelAiService } from "./vercel-ai.service";
import { FeedbackAiService } from "../feedback/feedback-ai.service";
import { RecommendationsAiService } from "../build-recommendations/recommendations-ai.service";

@Module({
  imports: [ConfigModule],
  providers: [VercelAiService, FeedbackAiService, RecommendationsAiService],
  exports: [VercelAiService, FeedbackAiService, RecommendationsAiService],
})
export class AiModule {}
```

#### 5.2 Vercel AI Service (Gateway)

**File**: `collabute-gateway/src/ai/vercel-ai.service.ts`

```typescript
import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { generateText, generateObject, createGateway } from "ai";
import { z } from "zod";

@Injectable()
export class VercelAiService {
  private readonly logger = new Logger(VercelAiService.name);
  private readonly apiKey: string;
  private readonly gateway: ReturnType<typeof createGateway> | null;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>("AI_GATEWAY_API_KEY", "");

    if (!this.apiKey) {
      this.logger.warn(
        "AI_GATEWAY_API_KEY not configured - AI features disabled"
      );
      this.gateway = null;
    } else {
      this.gateway = createGateway({
        apiKey: this.apiKey,
      });
    }
  }

  isAvailable(): boolean {
    return this.gateway !== null;
  }

  async generateJson<T>(
    request: {
      model: string;
      messages: Array<{
        role: "system" | "user" | "assistant";
        content: string;
      }>;
      temperature?: number;
    },
    parser?: (text: string) => T
  ): Promise<T> {
    if (!this.gateway) {
      throw new Error("AI Gateway not configured");
    }

    const model = this.gateway.languageModel(request.model);

    const { text } = await generateText({
      model,
      messages: request.messages,
      temperature: request.temperature ?? 0.3,
    });

    if (parser) {
      return parser(text);
    }

    return JSON.parse(text) as T;
  }

  async generateObject<T>(request: {
    model: string;
    messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
    schema: z.ZodSchema<T>;
    temperature?: number;
  }): Promise<T> {
    if (!this.gateway) {
      throw new Error("AI Gateway not configured");
    }

    const model = this.gateway.languageModel(request.model);

    const { object } = await generateObject({
      model,
      messages: request.messages,
      schema: request.schema,
      temperature: request.temperature ?? 0.3,
    });

    return object;
  }
}
```

### 6. Updated Memory Intent Types

**File**: `collabute-gateway/src/context-graph/interfaces/memory-injection.interface.ts`

Add new intent types:

```typescript
export type MemoryIntentType =
  | "chat"
  | "qa"
  | "summary"
  | "title"
  | "topic_extraction"
  | "decision_extraction"
  | "suggestion_ai"
  | "suggestion_generation"
  | "triage"
  | "message_evaluation"
  | "calendar_reminder"
  | "cross_domain_general"
  | "feedback_extraction" // NEW
  | "recommendation_generation" // NEW
  | "product_insights_query"; // NEW
```

### 7. Context Source Extraction Updates

**File**: `collabute-meeting-service/src/chat/chat.service.ts`

Update `extractContextSources()` to track feedback and insights:

```typescript
private extractContextSources(
  result: Record<string, unknown>,
  contextSources: ContextSourceRef[],
): void {
  // Existing meeting/task tracking...

  // Track feedback IDs
  if (result.feedbackId && typeof result.feedbackId === 'string') {
    if (
      !contextSources.some(
        (s) => s.type === 'feedback' && s.id === result.feedbackId,
      )
    ) {
      contextSources.push({ type: 'feedback', id: result.feedbackId });
    }
  }

  // Track from feedback search results
  if (Array.isArray(result.results)) {
    for (const item of result.results) {
      if (item && typeof item === 'object' && 'id' in item) {
        const id = (item as { id: string }).id;
        if (!contextSources.some((s) => s.type === 'feedback' && s.id === id)) {
          contextSources.push({ type: 'feedback', id });
        }
      }
    }
  }

  // Track product insights
  if (result.insightId && typeof result.insightId === 'string') {
    if (
      !contextSources.some(
        (s) => s.type === 'insight' && s.id === result.insightId,
      )
    ) {
      contextSources.push({ type: 'insight', id: result.insightId });
    }
  }

  // Track build recommendations
  if (Array.isArray(result.recommendations)) {
    for (const rec of result.recommendations) {
      if (rec && typeof rec === 'object' && 'id' in rec) {
        const id = (rec as { id: string }).id;
        if (
          !contextSources.some((s) => s.type === 'recommendation' && s.id === id)
        ) {
          contextSources.push({ type: 'recommendation', id });
        }
      }
    }
  }
}
```

Update `ContextSourceRef` type:

**File**: `collabute-meeting-service/src/context-graph/index.ts`

```typescript
export type ContextSourceType =
  | "meeting"
  | "task"
  | "decision"
  | "feedback" // NEW
  | "insight" // NEW
  | "recommendation"; // NEW
```

### 8. AI Service Integration Points

#### 8.1 Feedback Processing AI Integration

**File**: `collabute-gateway/src/feedback/feedback.service.ts`

Update `processFeedback()` to use FeedbackAiService:

```typescript
async processFeedback(feedbackId: string): Promise<void> {
  // ... existing code ...

  try {
    // ... file extraction ...

    // 2. AI processing with product context
    const insights = await this.feedbackAiService.extractInsights({
      text: fullText,
      sourceType: feedback.sourceType,
      organizationId: feedback.organizationId,
    });

    // 3. Generate embedding for semantic search
    const embedding = await this.feedbackAiService.generateEmbedding(fullText);

    // ... rest of processing ...
  }
}
```

#### 8.2 Recommendation Generation AI Integration

**File**: `collabute-gateway/src/build-recommendations/build-recommendations.service.ts`

```typescript
async generateRecommendations(organizationId: string): Promise<void> {
  // 1. Fetch all insights and recent feedback
  const [insights, feedback] = await Promise.all([
    this.drizzle.db.query.productInsights.findMany({
      where: eq(productInsights.organizationId, organizationId),
      orderBy: desc(productInsights.impactScore),
      limit: 50,
    }),
    this.drizzle.db.query.feedbackItems.findMany({
      where: and(
        eq(feedbackItems.organizationId, organizationId),
        eq(feedbackItems.processingStatus, 'completed'),
      ),
      orderBy: desc(feedbackItems.submittedAt),
      limit: 100,
    }),
  ]);

  // 2. Get existing recommendations to avoid duplicates
  const existing = await this.drizzle.db.query.buildRecommendations.findMany({
    where: eq(buildRecommendations.organizationId, organizationId),
    orderBy: desc(buildRecommendations.overallScore),
    limit: 20,
  });

  // 3. Generate new recommendations using AI
  const newRecommendations = await this.recommendationsAiService.generateRecommendations({
    insights,
    feedback,
    organizationId,
    existingRecommendations: existing,
  });

  // 4. Save recommendations
  for (const rec of newRecommendations) {
    await this.drizzle.db.insert(buildRecommendations).values({
      ...rec,
      organizationId,
      status: 'suggested',
    });
  }
}
```

### 9. AI Model Configuration

#### 9.1 Model Selection Strategy

**File**: `collabute-gateway/src/common/constants.ts`

```typescript
// AI Models for different tasks
export const DEFAULT_CHAT_MODEL = "fireworks/kimi-k2.5";
export const FEEDBACK_EXTRACTION_MODEL = "fireworks/kimi-k2.5";
export const RECOMMENDATION_MODEL = "fireworks/kimi-k2.5";
export const EMBEDDING_MODEL = "openai/text-embedding-3-small";
export const EMBEDDING_DIMENSIONS = 1536;

// Model-specific configurations
export const MODEL_CONFIGS = {
  "fireworks/kimi-k2.5": {
    maxTokens: 4096,
    temperature: 0.3, // Lower for structured extraction
  },
  "openai/text-embedding-3-small": {
    dimensions: 1536,
  },
} as const;
```

### 10. Error Handling & Fallbacks

#### 10.1 AI Service Error Handling

All AI services should implement graceful fallbacks:

```typescript
async extractInsights(dto: ExtractInsightsDto): Promise<ExtractedInsights> {
  try {
    return await this.callAI(dto);
  } catch (error) {
    this.logger.error('AI extraction failed', error);

    // Fallback: Return minimal structure
    return {
      painPoints: [],
      featureRequests: [],
      userQuotes: [],
      themes: [],
      sentiment: { overall: 'neutral', score: 0 },
    };
  }
}
```

### 11. Langfuse Integration

#### 11.1 Tracing AI Calls

**File**: `collabute-gateway/src/feedback/feedback-ai.service.ts`

```typescript
async extractInsights(dto: ExtractInsightsDto): Promise<ExtractedInsights> {
  const trace = this.langfuse.createTrace({
    name: 'feedback-insight-extraction',
    input: { textLength: dto.text.length, sourceType: dto.sourceType },
    metadata: { organizationId: dto.organizationId },
  });

  const generation = trace?.generation({
    name: 'insight-extraction',
    model: FEEDBACK_EXTRACTION_MODEL,
    input: dto.text.substring(0, 1000), // Sample
  });

  try {
    const insights = await this.callAI(dto);

    generation?.end({ output: insights });
    trace?.update({ output: { insightCount: insights.painPoints.length + insights.featureRequests.length } });

    return insights;
  } catch (error) {
    generation?.end({ output: null, statusMessage: String(error) });
    trace?.update({ output: { error: String(error) } });
    throw error;
  } finally {
    this.langfuse.flush().catch(() => {});
  }
}
```

## Testing Strategy

1. **Unit Tests**: Test individual services and functions
2. **Integration Tests**: Test service-to-service communication
3. **E2E Tests**: Test full feedback upload → processing → insights flow
4. **Load Tests**: Test file upload and processing under load
5. **AI Tests**: Test AI extraction accuracy with sample feedback
6. **Tool Call Tests**: Test chat tools return correct data structures
7. **System Prompt Tests**: Verify prompts produce expected outputs

## Deployment Checklist

1. Run database migrations in gateway
2. Copy schema files to other services
3. Deploy gateway with new routes
4. Deploy meeting service with file processing
5. Deploy task service with recommendation converter
6. Deploy communication service with sync workers
7. Update desktop app with new UI components
8. Configure Inngest functions
9. Set up S3 buckets for file storage
10. Configure feedback integration OAuth apps

## Performance Considerations

1. **File Processing**: Use background jobs (Inngest) for large files
2. **Embedding Generation**: Batch process embeddings
3. **Recommendation Generation**: Cache recommendations, regenerate daily
4. **Context Graph**: Use Neo4j indexes for fast queries
5. **File Storage**: Use S3 presigned URLs for direct uploads

## Security Considerations

1. **File Upload**: Validate file types and sizes
2. **OAuth Tokens**: Encrypt stored tokens
3. **API Keys**: Use environment variables, never commit
4. **Rate Limiting**: Implement rate limits on feedback uploads
5. **Access Control**: Verify organization membership for all operations
