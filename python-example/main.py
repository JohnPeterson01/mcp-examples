from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime
import uuid

# Create FastAPI app
app = FastAPI(
    title="Pizza Ordering API",
    description="A pizza ordering system with MCP support",
    version="1.0.0"
)

# Pydantic models
class Pizza(BaseModel):
    id: str
    name: str
    description: str
    price: float
    ingredients: List[str]
    available: bool = True

class OrderItem(BaseModel):
    pizza_id: str
    quantity: int

class CreateOrder(BaseModel):
    customer_name: str
    items: List[OrderItem]
    delivery_address: str

class Order(BaseModel):
    id: str
    customer_name: str
    items: List[OrderItem]
    delivery_address: str
    status: str
    total_price: float
    created_at: str

# In-memory storage (in a real app, use a database)
PIZZAS = [
    Pizza(
        id="1",
        name="Margherita",
        description="Classic pizza with tomato, mozzarella, and basil",
        price=12.99,
        ingredients=["tomato sauce", "mozzarella", "basil"],
        available=True
    ),
    Pizza(
        id="2",
        name="Pepperoni",
        description="Traditional pepperoni pizza with extra cheese",
        price=14.99,
        ingredients=["tomato sauce", "mozzarella", "pepperoni"],
        available=True
    ),
    Pizza(
        id="3",
        name="Hawaiian",
        description="Pizza with ham, pineapple, and cheese",
        price=15.99,
        ingredients=["tomato sauce", "mozzarella", "ham", "pineapple"],
        available=True
    ),
    Pizza(
        id="4",
        name="Veggie Supreme",
        description="Loaded with bell peppers, mushrooms, onions, and olives",
        price=16.99,
        ingredients=["tomato sauce", "mozzarella", "bell peppers", "mushrooms", "onions", "olives"],
        available=True
    ),
    Pizza(
        id="5",
        name="BBQ Chicken",
        description="BBQ sauce, grilled chicken, red onions, and cilantro",
        price=17.99,
        ingredients=["BBQ sauce", "mozzarella", "grilled chicken", "red onions", "cilantro"],
        available=True
    )
]

ORDERS = {}

# Helper function to calculate order total
def calculate_order_total(items: List[OrderItem]) -> float:
    total = 0.0
    for item in items:
        pizza = next((p for p in PIZZAS if p.id == item.pizza_id), None)
        if pizza and pizza.available:
            total += pizza.price * item.quantity
    return total

# API Endpoints

@app.get("/", operation_id="root")
async def root():
    """Root endpoint - welcome message"""
    return {
        "message": "Welcome to Pizza Ordering API!",
        "mcp_endpoint": "/mcp",
        "docs": "/docs"
    }

@app.get("/pizzas", operation_id="list_pizzas")
async def list_pizzas(available_only: bool = True):
    """
    List all available pizzas
    
    - **available_only**: If True, only return pizzas that are currently available
    """
    if available_only:
        return [pizza for pizza in PIZZAS if pizza.available]
    return PIZZAS

@app.get("/pizzas/{pizza_id}", operation_id="get_pizza")
async def get_pizza(pizza_id: str):
    """
    Get details about a specific pizza
    
    - **pizza_id**: The unique identifier of the pizza
    """
    pizza = next((p for p in PIZZAS if p.id == pizza_id), None)
    if not pizza:
        raise HTTPException(status_code=404, detail="Pizza not found")
    return pizza

@app.post("/orders", operation_id="create_order")
async def create_order(order: CreateOrder):
    """
    Create a new pizza order
    
    - **customer_name**: Name of the customer placing the order
    - **items**: List of pizzas to order with quantities
    - **delivery_address**: Address for delivery
    """
    # Validate that all pizzas exist and are available
    for item in order.items:
        pizza = next((p for p in PIZZAS if p.id == item.pizza_id), None)
        if not pizza:
            raise HTTPException(
                status_code=404,
                detail=f"Pizza with id {item.pizza_id} not found"
            )
        if not pizza.available:
            raise HTTPException(
                status_code=400,
                detail=f"Pizza '{pizza.name}' is currently unavailable"
            )
        if item.quantity <= 0:
            raise HTTPException(
                status_code=400,
                detail=f"Quantity must be greater than 0 for pizza {item.pizza_id}"
            )
    
    # Create order
    order_id = str(uuid.uuid4())
    total_price = calculate_order_total(order.items)
    
    new_order = Order(
        id=order_id,
        customer_name=order.customer_name,
        items=order.items,
        delivery_address=order.delivery_address,
        status="pending",
        total_price=total_price,
        created_at=datetime.now().isoformat()
    )
    
    ORDERS[order_id] = new_order
    
    return new_order

@app.get("/orders/{order_id}", operation_id="get_order")
async def get_order(order_id: str):
    """
    Get the status of a specific order
    
    - **order_id**: The unique identifier of the order
    """
    order = ORDERS.get(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return order

@app.get("/orders", operation_id="list_orders")
async def list_orders():
    """List all orders"""
    return list(ORDERS.values())

@app.patch("/orders/{order_id}/status", operation_id="update_order_status")
async def update_order_status(order_id: str, status: str):
    """
    Update the status of an order
    
    - **order_id**: The unique identifier of the order
    - **status**: New status (pending, preparing, baking, out_for_delivery, delivered)
    """
    order = ORDERS.get(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    
    valid_statuses = ["pending", "preparing", "baking", "out_for_delivery", "delivered"]
    if status not in valid_statuses:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid status. Must be one of: {', '.join(valid_statuses)}"
        )
    
    order.status = status
    return order

# MCP Server Setup
from fastapi_mcp import FastApiMCP

# Create and mount the MCP server
mcp = FastApiMCP(
    app,
    name="Pizza Ordering MCP",
    description="An MCP server for ordering pizzas - list available pizzas, create orders, and check order status"
)
mcp.mount_http()

# Run the server
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

