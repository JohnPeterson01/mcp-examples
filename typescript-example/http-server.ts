import express, { Request, Response } from "express";
import cors from "cors";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";
import OpenAI from "openai";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

// Load environment variables
dotenv.config();

// Environment variables
const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY!;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY!;
const PORT = process.env.PORT || 5005;

// Hardcoded company ID for now (later can be made configurable)
const COMPANY_ID = '00000000-0000-0000-0000-000000000001';

// Validate environment variables
if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !OPENAI_API_KEY) {
  console.error("Missing required environment variables:");
  if (!SUPABASE_URL) console.error("  - SUPABASE_URL");
  if (!SUPABASE_SERVICE_KEY) console.error("  - SUPABASE_SERVICE_KEY");
  if (!OPENAI_API_KEY) console.error("  - OPENAI_API_KEY");
  process.exit(1);
}

// Initialize clients
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
const openai = new OpenAI({ apiKey: OPENAI_API_KEY });
const EMBEDDING_MODEL = "text-embedding-3-small";

// Validation schema
const SearchDecisionsInput = z.object({
  q: z.string().min(2).describe("Natural language search query"),
  company_id: z.string().uuid().optional().describe("Optional Company UUID to search within. If not provided, searches across all companies."),
  limit: z.number().int().min(1).max(25).default(8).describe("Maximum number of results to return"),
  threshold: z.number().min(0).max(1).default(0.20).describe("Minimum similarity threshold (0-1)"),
});

// Helper function to generate embedding
async function generateEmbedding(text: string): Promise<number[]> {
  const response = await openai.embeddings.create({
    model: EMBEDDING_MODEL,
    input: text,
  });
  return response.data[0].embedding;
}

// Create MCP server instance
const mcpServer = new McpServer({
  name: "decision-search",
  version: "0.3.0",
});

// Register the search_decisions tool with Zod schema
mcpServer.tool(
  "search_decisions",
  "Semantic search over company decisions using natural language. Returns the most relevant decisions based on similarity to the query. Searches across all companies if company_id is not provided.",
  {
    q: z.string().describe("Natural language search query (REQUIRED)"),
    company_id: z.string().optional().describe("Optional Company UUID to search within. If not provided, searches across all companies."),
    limit: z.number().int().min(1).max(25).default(8).describe("Maximum number of results to return (1-25, default: 8)"),
    threshold: z.number().min(0).max(1).default(0.20).describe("Minimum similarity threshold 0-1 (default: 0.20)"),
  },
  async (args) => {
    try {
      const input = SearchDecisionsInput.parse(args);
      
      // Use provided company_id or default to hardcoded one
      const companyId = input.company_id || COMPANY_ID;
      
      console.log("\n🔍 [MCP] Search request received:");
      console.log(`  Query: "${input.q}"`);
      console.log(`  Company ID: ${companyId}`);
      console.log(`  Limit: ${input.limit}`);
      console.log(`  Threshold: ${input.threshold}`);
      
      // Generate embedding for the query
      console.log("  Generating embedding...");
      const queryEmbedding = await generateEmbedding(input.q);
      console.log(`  Embedding generated: ${queryEmbedding.length} dimensions`);
      
      // Call the RPC function (parameters must match schema order)
      console.log("  Calling match_decisions RPC...");
      const { data, error } = await supabase.rpc("match_decisions", {
        in_company_id: companyId,
        query_embedding: queryEmbedding,
        match_threshold: input.threshold,
        match_count: input.limit,
      });

      if (error) {
        console.error(`  ❌ Error: ${error.message}`);
        return {
          content: [
            {
              type: "text",
              text: `Error searching decisions: ${error.message}`,
            },
          ],
        };
      }

      const resultCount = data?.length ?? 0;
      console.log(`  ✅ Results: ${resultCount} decision(s) found`);
      if (resultCount > 0) {
        console.log(`  Top result similarity: ${data[0]?.similarity?.toFixed(4) || "N/A"}`);
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ results: data ?? [], count: resultCount }, null, 2),
          },
        ],
      };
    } catch (error) {
      console.error(`  ❌ Error: ${error instanceof Error ? error.message : String(error)}`);
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }
);

// Create Express app
const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Health check endpoint
app.get("/health", (req: Request, res: Response) => {
  res.json({ 
    status: "ok", 
    service: "decision-search",
    version: "0.3.0" 
  });
});

// POST /search - Semantic search
app.post("/search", async (req: Request, res: Response) => {
  try {
    const input = SearchDecisionsInput.parse(req.body);
    
    // Use provided company_id or default to hardcoded one
    const companyId = input.company_id || COMPANY_ID;
    
    console.log("\n🔍 [HTTP] Search request received:");
    console.log(`  Query: "${input.q}"`);
    console.log(`  Company ID: ${companyId}`);
    console.log(`  Limit: ${input.limit}`);
    console.log(`  Threshold: ${input.threshold}`);
    
    // Generate embedding for the query
    console.log("  Generating embedding...");
    const queryEmbedding = await generateEmbedding(input.q);
    console.log(`  Embedding generated: ${queryEmbedding.length} dimensions`);
    
    // Call the RPC function (parameters must match schema order)
    console.log("  Calling match_decisions RPC...");
    const { data, error } = await supabase.rpc("match_decisions", {
      in_company_id: companyId,
      query_embedding: queryEmbedding,
      match_threshold: input.threshold,
      match_count: input.limit,
    });

    if (error) {
      console.error(`  ❌ Error: ${error.message}`);
      return res.status(500).json({ 
        error: `Error searching decisions: ${error.message}` 
      });
    }

    const resultCount = data?.length ?? 0;
    console.log(`  ✅ Results: ${resultCount} decision(s) found`);
    if (resultCount > 0) {
      console.log(`  Top result similarity: ${data[0]?.similarity?.toFixed(4) || "N/A"}`);
      console.log(`  Decision IDs: ${data.map((d: any) => d.id).join(", ")}`);
    }

    res.json({ 
      results: data ?? [], 
      count: resultCount
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error("  ❌ Validation error:", error.errors);
      return res.status(400).json({ 
        error: "Validation error", 
        details: error.errors 
      });
    }
    console.error(`  ❌ Error: ${error instanceof Error ? error.message : String(error)}`);
    res.status(500).json({ 
      error: error instanceof Error ? error.message : String(error) 
    });
  }
});

// MCP endpoint - handle MCP protocol requests via StreamableHTTP transport
app.all("/mcp", async (req: Request, res: Response) => {
  console.log(`\n🔌 [MCP] ${req.method} request received`);
  try {
    // Create a new transport for each request (stateless mode)
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // Stateless mode
    });
    
    // Connect the MCP server to this transport
    await mcpServer.connect(transport);
    
    // Handle the HTTP request
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error("🔌 [MCP] Error:", error);
    if (!res.headersSent) {
      res.status(500).json({
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
});

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({ error: "Route not found" });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Search API running on http://localhost:${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`🔍 Search endpoint: POST http://localhost:${PORT}/search`);
  console.log(`🔌 MCP endpoint: http://localhost:${PORT}/mcp`);
  console.log(`\nFor Cursor, add to mcp.json:`);
  console.log(`  "url": "http://localhost:${PORT}/mcp"`);
});
