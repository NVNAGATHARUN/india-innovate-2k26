"""
Simulation Engine — Grid-Based 3-Lane Traffic.
Generates dynamic data for the 12-node smart city grid.
"""

import random
import time
import math
from modules.route_predictor import EDGES, JUNCTIONS

# --- State ---
_current_scenario = "normal"
_tick = 0
_edge_traffic = {} # {(u,v): [lane1_count, lane2_count, lane3_count]}

def set_scenario(name: str):
    global _current_scenario, _tick
    _current_scenario = name
    _tick = 0

def get_scenario() -> str:
    return _current_scenario

def _init_edges():
    global _edge_traffic
    for u, v, _ in EDGES:
        # Initialize randomly based on scenario
        _edge_traffic[(u, v)] = [random.randint(2, 8) for _ in range(3)]

_init_edges()

def tick() -> dict:
    global _tick, _edge_traffic
    _tick += 1
    
    scenario = _current_scenario
    capacity_per_lane = 20
    
    # Update each edge
    for edge in _edge_traffic:
        u, v = edge
        counts = _edge_traffic[edge]
        
        # Simple dynamic flux
        for i in range(3):
            change = random.randint(-1, 1)
            if scenario == "heavy":
                change = random.randint(0, 2)
            elif scenario == "normal":
                change = random.randint(-1, 1)
                
            counts[i] = max(0, min(capacity_per_lane, counts[i] + change))
        
        # If emergency, clear lane 3 on some edges (simulated)
        if scenario == "emergency":
            counts[2] = max(0, counts[2] - 2)

    # Pick a "primary" edge for the old dashboard's 3-lane view
    primary_edge = ("B1", "B2")
    primary_counts = _edge_traffic.get(primary_edge, [10, 10, 10])
    
    total_vehicles = sum(sum(c) for c in _edge_traffic.values())
    total_capacity = len(_edge_traffic) * 3 * capacity_per_lane
    global_density = round(total_vehicles / total_capacity, 3)

    # Detailed vehicle list for primary edge
    vehicles = []
    types = ["car", "bike", "bus", "truck"]
    weights = [0.5, 0.25, 0.15, 0.10]
    for lane_idx, count in enumerate(primary_counts, start=1):
        for _ in range(count):
            vtype = random.choices(types, weights=weights, k=1)[0]
            vehicles.append({"type": vtype, "lane": lane_idx})

    return {
        "tick": _tick,
        "scenario": scenario,
        "lane_counts": primary_counts, # [lane1, lane2, lane3]
        "vehicle_count": total_vehicles,
        "vehicles": vehicles,
        "density": global_density,
        "emergency_detected": scenario == "emergency",
        "ambulance_lane": 3 if scenario == "emergency" else None,
        "edge_traffic": {f"{u}-{v}": counts for (u, v), counts in _edge_traffic.items()},
        "density_history": [global_density for _ in range(10)] # Simplification
    }
