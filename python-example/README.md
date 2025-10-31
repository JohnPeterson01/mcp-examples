# Pizza Ordering MCP Server Example

A complete example of a Python MCP (Model Context Protocol) server built with FastAPI. This server provides a pizza ordering system that can be used by AI agents through the MCP protocol.

## Features

- **List Available Pizzas** - Browse the menu of available pizzas
- **Get Pizza Details** - Get detailed information about a specific pizza
- **Create Orders** - Place pizza orders with delivery information
- **Check Order Status** - Track the status of your orders
- **List All Orders** - View all orders in the system
- **Update Order Status** - Update order status (for order management)

## Installation

**Requirements:** Python 3.10 or higher (required by `fastapi-mcp`)

This project uses [uv](https://github.com/astral-sh/uv), a fast Python package installer and resolver written in Rust.

1. Install `uv` (if not already installed):

```bash
# macOS/Linux
curl -LsSf https://astral.sh/uv/install.sh | sh

# Or using pip
pip install uv
```

2. Install the required dependencies:

```bash
uv sync --no-install-project
```

Or alternatively:

```bash
uv pip install -r requirements.txt
```

This will create a virtual environment and install all dependencies automatically.

## Running the Server

Start the server using `uv`:

```bash
uv run python main.py
```

Or directly with uvicorn:

```bash
uv run uvicorn main:app --reload
```

You can also activate the virtual environment and run commands normally:

```bash
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
python main.py
```

The server will be available at:
- **API**: http://localhost:8000
- **MCP Endpoint**: http://localhost:8000/mcp
- **API Documentation**: http://localhost:8000/docs
- **Alternative Docs**: http://localhost:8000/redoc

## Using cURL

Here are example cURL commands to interact with the API:

### 1. Root Endpoint

```bash
curl http://localhost:8000/
```

**Response:**
```json
{
  "message": "Welcome to Pizza Ordering API!",
  "mcp_endpoint": "/mcp",
  "docs": "/docs"
}
```

### 2. List Available Pizzas

```bash
# List only available pizzas (default)
curl http://localhost:8000/pizzas

# List all pizzas including unavailable ones
curl "http://localhost:8000/pizzas?available_only=false"
```

**Response:**
```json
[
  {
    "id": "1",
    "name": "Margherita",
    "description": "Classic pizza with tomato, mozzarella, and basil",
    "price": 12.99,
    "ingredients": ["tomato sauce", "mozzarella", "basil"],
    "available": true
  },
  ...
]
```

### 3. Get Specific Pizza Details

```bash
curl http://localhost:8000/pizzas/1
```

**Response:**
```json
{
  "id": "1",
  "name": "Margherita",
  "description": "Classic pizza with tomato, mozzarella, and basil",
  "price": 12.99,
  "ingredients": ["tomato sauce", "mozzarella", "basil"],
  "available": true
}
```

### 4. Create a New Order

```bash
curl -X POST http://localhost:8000/orders \
  -H "Content-Type: application/json" \
  -d '{
    "customer_name": "John Doe",
    "delivery_address": "123 Main St, City, State 12345",
    "items": [
      {
        "pizza_id": "1",
        "quantity": 2
      },
      {
        "pizza_id": "3",
        "quantity": 1
      }
    ]
  }'
```

**Response:**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "customer_name": "John Doe",
  "items": [
    {"pizza_id": "1", "quantity": 2},
    {"pizza_id": "3", "quantity": 1}
  ],
  "delivery_address": "123 Main St, City, State 12345",
  "status": "pending",
  "total_price": 41.97,
  "created_at": "2025-01-27T10:30:00.123456"
}
```

### 5. Get Order Status

```bash
# Replace ORDER_ID with the actual order ID from the create order response
curl http://localhost:8000/orders/550e8400-e29b-41d4-a716-446655440000
```

**Response:**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "customer_name": "John Doe",
  "items": [
    {"pizza_id": "1", "quantity": 2},
    {"pizza_id": "3", "quantity": 1}
  ],
  "delivery_address": "123 Main St, City, State 12345",
  "status": "pending",
  "total_price": 41.97,
  "created_at": "2025-01-27T10:30:00.123456"
}
```

### 6. List All Orders

```bash
curl http://localhost:8000/orders
```

**Response:**
```json
[
  {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "customer_name": "John Doe",
    ...
  },
  ...
]
```

### 7. Update Order Status

```bash
# Update order status (valid statuses: pending, preparing, baking, out_for_delivery, delivered)
curl -X PATCH "http://localhost:8000/orders/550e8400-e29b-41d4-a716-446655440000/status?status=preparing"
```

**Response:**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "preparing",
  ...
}
```

## MCP Configuration

To use this server with an MCP client (like Cursor, Claude Desktop, or Windsurf), add the following to your MCP configuration:

### For Cursor/Windsurf (SSE support):

```json
{
  "mcpServers": {
    "pizza-ordering": {
      "url": "http://localhost:8000/mcp"
    }
  }
}
```

### For Claude Desktop (using mcp-remote bridge):

```json
{
  "mcpServers": {
    "pizza-ordering": {
      "command": "npx",
      "args": [
        "mcp-remote",
        "http://localhost:8000/mcp"
      ]
    }
  }
}
```

## Listing Available MCP Tools

There are several ways to see what tools are available from the MCP server:

### 1. Using OpenAPI Documentation (Easiest)

FastAPI automatically generates interactive documentation at:

```bash
# Open in your browser
open http://localhost:8000/docs
```

Or view it via curl:
```bash
curl http://localhost:8000/openapi.json | python3 -m json.tool
```

The `operation_id` field in each endpoint corresponds to the MCP tool name.

### 2. Query the OpenAPI Schema

Get the full OpenAPI schema which includes all available tools:

```bash
curl http://localhost:8000/openapi.json | python3 -m json.tool | grep -A 5 "operationId"
```

### 3. Using the Root Endpoint

The root endpoint shows available endpoints:

```bash
curl http://localhost:8000/
```

### 4. View MCP Endpoint Info

You can also check the MCP endpoint directly:

```bash
curl http://localhost:8000/mcp
```

## Available MCP Tools

Once connected, AI agents will have access to these tools:

- `list_pizzas` - List all available pizzas
- `get_pizza` - Get details about a specific pizza
- `create_order` - Create a new pizza order
- `get_order` - Get the status of an order
- `list_orders` - List all orders
- `update_order_status` - Update the status of an order

These tool names come from the `operation_id` parameter defined in each FastAPI endpoint.

## Project Structure

```
python-example/
├── main.py           # FastAPI application with MCP integration
├── pyproject.toml    # Project configuration and dependencies (for uv)
├── requirements.txt  # Python dependencies (alternative, for pip users)
└── README.md        # This file
```

## Alternative: Using pip

If you prefer to use `pip` instead of `uv`, you can still use the traditional approach:

```bash
pip install -r requirements.txt
python main.py
```

## Notes

- This is a demo application using in-memory storage. Orders and pizza availability are reset when the server restarts.
- In a production environment, you would use a database for persistent storage.
- The MCP server automatically converts all FastAPI endpoints into MCP tools based on their `operation_id`.

## Learn More

- [FastAPI Documentation](https://fastapi.tiangolo.com/)
- [FastAPI-MCP GitHub](https://github.com/tadata-org/fastapi_mcp)
- [MCP Protocol Specification](https://modelcontextprotocol.io/)

