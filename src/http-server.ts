#!/usr/bin/env node

import { config } from "dotenv";
config({ path: ".env.local" });

import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { MetaApiClient } from "./meta-client.js";
import { AuthManager } from "./utils/auth.js";
import { registerCampaignTools } from "./tools/campaigns.js";
import { registerAnalyticsTools } from "./tools/analytics.js";
import { registerAudienceTools } from "./tools/audiences.js";
import { registerCreativeTools } from "./tools/creatives.js";
import { registerOAuthTools } from "./tools/oauth.js";
import { registerCampaignResources } from "./resources/campaigns.js";
import { registerInsightsResources } from "./resources/insights.js";
import { registerAudienceResources } from "./resources/audiences.js";

// Map to store transports by session ID
const transports: Record<string, StreamableHTTPServerTransport> = {};

/**
 * Factory that creates a fully wired McpServer with all tools and resources.
 * Each HTTP session gets its own server instance.
 */
function createMetaMcpServer(): McpServer {
  const auth = AuthManager.fromEnvironment();
  const metaClient = new MetaApiClient(auth);

  const server = new McpServer({
    name: process.env.MCP_SERVER_NAME || "Meta Marketing API Server",
    version: process.env.MCP_SERVER_VERSION || "1.0.0",
  });

  registerCampaignTools(server, metaClient);
  registerAnalyticsTools(server, metaClient);
  registerAudienceTools(server, metaClient);
  registerCreativeTools(server, metaClient);
  registerOAuthTools(server, auth);
  registerCampaignResources(server, metaClient);
  registerInsightsResources(server, metaClient);
  registerAudienceResources(server, metaClient);

  // Inline tools from index.ts
  server.tool("get_ad_accounts", {}, async () => {
    try {
      const accounts = await metaClient.getAdAccounts();
      const accountsData = accounts.map((account) => ({
        id: account.id,
        name: account.name,
        account_status: account.account_status,
        currency: account.currency,
        timezone_name: account.timezone_name,
        balance: account.balance,
        business: account.business
          ? { id: account.business.id, name: account.business.name }
          : null,
      }));
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                success: true,
                accounts: accountsData,
                total_accounts: accountsData.length,
                message: "Ad accounts retrieved successfully",
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error occurred";
      return {
        content: [{ type: "text", text: `Error getting ad accounts: ${errorMessage}` }],
        isError: true,
      };
    }
  });

  server.tool("health_check", {}, async () => {
    try {
      const accounts = await metaClient.getAdAccounts();
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                status: "healthy",
                server_name: "Meta Marketing API Server",
                version: "1.0.0",
                timestamp: new Date().toISOString(),
                meta_api_connection: "connected",
                accessible_accounts: accounts.length,
                rate_limit_status: "operational",
                features: {
                  campaign_management: true,
                  analytics_reporting: true,
                  audience_management: true,
                  creative_management: true,
                  real_time_insights: true,
                },
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error occurred";
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                status: "unhealthy",
                server_name: "Meta Marketing API Server",
                version: "1.0.0",
                timestamp: new Date().toISOString(),
                error: errorMessage,
                meta_api_connection: "failed",
              },
              null,
              2
            ),
          },
        ],
        isError: true,
      };
    }
  });

  server.tool("get_capabilities", {}, async () => {
    const capabilities = {
      server_info: {
        name: "Meta Marketing API Server",
        version: "1.0.0",
        description:
          "MCP server providing access to Meta Marketing API for campaign management, analytics, and audience targeting",
      },
      tools_available: [
        "list_campaigns",
        "create_campaign",
        "update_campaign",
        "delete_campaign",
        "pause_campaign",
        "resume_campaign",
        "get_campaign",
        "list_ad_sets",
        "create_ad_set",
        "create_ad_set_enhanced",
        "list_campaign_ad_sets",
        "list_ads",
        "create_ad",
        "get_insights",
        "compare_performance",
        "export_insights",
        "get_campaign_performance",
        "get_attribution_data",
        "list_audiences",
        "create_custom_audience",
        "create_lookalike_audience",
        "estimate_audience_size",
        "list_creatives",
        "create_ad_creative",
        "validate_creative_setup",
        "validate_creative_enhanced",
        "preview_ad",
        "get_creative_best_practices",
        "troubleshoot_creative_issues",
        "analyze_account_creatives",
        "upload_creative_asset",
        "upload_image_from_url",
        "check_api_v23_compliance",
        "get_meta_error_codes",
        "setup_ab_test",
        "get_creative_performance",
        "update_creative",
        "delete_creative",
        "generate_auth_url",
        "exchange_code_for_token",
        "refresh_to_long_lived_token",
        "generate_system_user_token",
        "get_token_info",
        "validate_token",
        "check_campaign_readiness",
        "get_meta_api_reference",
        "get_quick_fixes",
        "verify_account_setup",
        "get_ad_accounts",
        "health_check",
        "get_capabilities",
        "get_ai_guidance",
      ],
      resources_available: [
        "meta://campaigns/{account_id}",
        "meta://campaign/{campaign_id}",
        "meta://campaign-status/{account_id}",
        "meta://adsets/{campaign_id}",
        "meta://insights/campaign/{campaign_id}",
        "meta://insights/account/{account_id}",
        "meta://insights/compare/{object_ids}",
        "meta://insights/trends/{object_id}/{days}",
        "meta://audiences/{account_id}",
        "meta://audience-performance/{account_id}",
        "meta://targeting-insights/{account_id}",
        "meta://audience-health/{account_id}",
      ],
    };
    return {
      content: [{ type: "text", text: JSON.stringify(capabilities, null, 2) }],
    };
  });

  server.tool(
    "get_ai_guidance",
    "Get comprehensive guidance for AI assistants on how to effectively use this Meta Marketing API server.",
    {},
    async () => {
      const guidance = {
        server_purpose: {
          description:
            "This MCP server provides comprehensive access to Meta (Facebook/Instagram) advertising capabilities.",
          primary_use_cases: [
            "Campaign performance analysis and optimization",
            "Automated campaign creation and management",
            "Audience research and targeting insights",
            "Creative performance testing and analysis",
            "Budget management and ROI optimization",
          ],
        },
        common_workflows: {
          campaign_analysis: {
            step_by_step: [
              "1. Use get_ad_accounts to list available accounts",
              "2. Use list_campaigns to see all campaigns",
              "3. Use get_insights with campaign IDs for performance metrics",
              "4. Use compare_performance to compare multiple campaigns",
              "5. Use export_insights to save data in CSV/JSON format",
            ],
          },
          new_campaign_setup: {
            step_by_step: [
              "1. Use get_ad_accounts to select the target account",
              "2. Use create_campaign with objective and budget settings",
              "3. Use create_ad_set to define targeting and optimization",
              "4. Use create_ad_creative to set up ad content",
              "5. Use create_ad to link creative to ad set",
              "6. Use resume_campaign to activate when ready",
            ],
          },
        },
        next_steps_suggestions: [
          "Start with health_check to verify server connectivity",
          "Use get_ad_accounts to see available accounts",
          "Explore existing campaigns with list_campaigns",
          "Check current performance with get_insights",
        ],
      };
      return {
        content: [
          { type: "text", text: JSON.stringify(guidance, null, 2) },
        ],
      };
    }
  );

  return server;
}

// host: "0.0.0.0" without allowedHosts skips strict localhost validation,
// allowing ngrok and other tunnels. Set MCP_ALLOWED_HOSTS for explicit allowlist.
const allowedHosts = process.env.MCP_ALLOWED_HOSTS
  ? process.env.MCP_ALLOWED_HOSTS.split(",").map((h) => h.trim()).filter(Boolean)
  : undefined;
const app = createMcpExpressApp({
  host: "0.0.0.0",
  ...(allowedHosts?.length ? { allowedHosts } : {}),
});

// POST /mcp - JSON-RPC requests (initialize and subsequent calls)
const mcpPostHandler = async (
  req: { headers: Record<string, string | undefined>; body: unknown },
  res: { status: (code: number) => { json: (body: object) => void }; headersSent: boolean }
) => {
  const sessionId = req.headers["mcp-session-id"];

  try {
    let transport: StreamableHTTPServerTransport;

    if (sessionId && transports[sessionId]) {
      transport = transports[sessionId];
    } else if (!sessionId && isInitializeRequest(req.body)) {
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        enableJsonResponse: true,
        onsessioninitialized: (sid) => {
          transports[sid] = transport;
        },
      });
      transport.onclose = () => {
        const sid = transport.sessionId;
        if (sid && transports[sid]) {
          delete transports[sid];
        }
      };
      const server = createMetaMcpServer();
      await server.connect(transport);
      await transport.handleRequest(req as any, res as any, req.body);
      return;
    } else {
      res.status(400).json({
        jsonrpc: "2.0",
        error: { code: -32000, message: "Bad Request: No valid session ID provided" },
        id: null,
      });
      return;
    }

    await transport.handleRequest(req as any, res as any, req.body);
  } catch (error) {
    console.error("Error handling MCP request:", error);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal server error" },
        id: null,
      });
    }
  }
};

// GET /mcp - SSE stream for server notifications
const mcpGetHandler = async (
  req: { headers: Record<string, string | undefined> },
  res: { status: (code: number) => { send: (body: string) => void }; headersSent: boolean }
) => {
  const sessionId = req.headers["mcp-session-id"];
  if (!sessionId || !transports[sessionId]) {
    res.status(400).send("Invalid or missing session ID");
    return;
  }
  const transport = transports[sessionId];
  await transport.handleRequest(req as any, res as any);
};

// DELETE /mcp - Session termination
const mcpDeleteHandler = async (
  req: { headers: Record<string, string | undefined> },
  res: { status: (code: number) => { send: (body: string) => void }; headersSent: boolean }
) => {
  const sessionId = req.headers["mcp-session-id"];
  if (!sessionId || !transports[sessionId]) {
    res.status(400).send("Invalid or missing session ID");
    return;
  }
  try {
    const transport = transports[sessionId];
    await transport.handleRequest(req as any, res as any);
  } catch (error) {
    console.error("Error handling session termination:", error);
    if (!res.headersSent) {
      res.status(500).send("Error processing session termination");
    }
  }
};

app.post("/mcp", mcpPostHandler);
app.get("/mcp", mcpGetHandler);
app.delete("/mcp", mcpDeleteHandler);

const PORT = parseInt(process.env.MCP_HTTP_PORT || "3001", 10);

const server = app.listen(PORT, "0.0.0.0", () => {
  console.error(`MCP Streamable HTTP Server listening on port ${PORT}`);
  console.error(`Endpoint: http://0.0.0.0:${PORT}/mcp`);
});

process.on("SIGINT", async () => {
  console.error("Shutting down server...");
  for (const sid of Object.keys(transports)) {
    try {
      await transports[sid].close();
      delete transports[sid];
    } catch (error) {
      console.error(`Error closing transport for session ${sid}:`, error);
    }
  }
  server.close();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  console.error("Shutting down server...");
  for (const sid of Object.keys(transports)) {
    try {
      await transports[sid].close();
      delete transports[sid];
    } catch (error) {
      console.error(`Error closing transport for session ${sid}:`, error);
    }
  }
  server.close();
  process.exit(0);
});
