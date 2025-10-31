#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { createClient } from "@supabase/supabase-js";
import OpenAI from "openai";
import { z } from "zod";

// Environment variables
const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY!;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY!;

// Initialize clients
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
const openai = new OpenAI({ apiKey: OPENAI_API_KEY });
const EMBEDDING_MODEL = "text-embedding-3-small";

// Validation schema
const SearchDecisionsInput = z.object({
  q: z.string().min(2).describe("Natural language search query"),
  company_id: z.string().uuid().describe("Company UUID to search within"),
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

// Create MCP server
const server = new Server(
  {
    name: "mcp-server",
    version: "0.3.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "search_decisions",
        description: "Semantic search over company decisions using natural language. Returns the most relevant decisions based on similarity to the query.",
        inputSchema: {
          type: "object",
          properties: {
            q: {
              type: "string",
              description: "Natural language search query",
            },
            company_id: {
              type: "string",
              description: "Company UUID to search within",
            },
            limit: {
              type: "number",
              description: "Maximum number of results to return (1-25, default: 8)",
              default: 8,
            },
            threshold: {
              type: "number",
              description: "Minimum similarity threshold 0-1 (default: 0.20)",
              default: 0.20,
            },
          },
          required: ["q", "company_id"],
        },
      },
    ],
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    if (name === "search_decisions") {
      const input = SearchDecisionsInput.parse(args);
      
      // Generate embedding for the query
      const queryEmbedding = await generateEmbedding(input.q);
      
      // Call the RPC function
      const { data, error } = await supabase.rpc("match_decisions", {
        in_company_id: input.company_id,
        query_embedding: queryEmbedding,
        match_threshold: input.threshold,
        match_count: input.limit,
      });

      if (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error searching decisions: ${error.message}`,
            },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ results: data ?? [], count: data?.length ?? 0 }, null, 2),
          },
        ],
      };
    }

    return {
      content: [
        {
          type: "text",
          text: `Unknown tool: ${name}`,
        },
      ],
      isError: true,
    };
  } catch (error) {
    return {
      content: [
        {
          type: "text",
          text: `Error: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
      isError: true,
    };
  }
});

// Start the server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Decision Search MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error in main():", error);
  process.exit(1);
});
