"""
Emergency Vehicle Handling Module (Grid-Aware)
Implements green corridor logic across the 12-node city grid.
"""

from typing import Optional, List

TOTAL_LANES = 3
EMERGENCY_LANE = 3 

def handle_emergency(
    emergency_detected: bool,
    route: Optional[List[str]] = None,
    eta_seconds: Optional[List[int]] = None,
    junction_names: Optional[List[str]] = None,
) -> dict:
    """
    Handles emergency corridor logic for the grid.
    
    Args:
        emergency_detected: True if ambulance is active
        route: list of node IDs (e.g. ['A1', 'B1', 'C1', 'H'])
        eta_seconds: Estimated arrival in seconds to each node
        junction_names: Descriptive names for each node
    """
    if not emergency_detected:
        return {
            "emergency": False,
            "mode": "normal",
            "junctions_cleared": [],
            "alert_message": None
        }

    # Fallback to a default hospital path if none provided
    route = route or ["A1", "B1", "C1", "H"]
    eta_seconds = eta_seconds or [0, 15, 30, 60]
    junction_names = junction_names or route

    junctions_cleared = []
    # Logic: Clear junctions where arrival is imminent (< 30s)
    for node, eta, name in zip(route, eta_seconds, junction_names):
        is_clearing = eta < 30
        junctions_cleared.append({
            "id": node,
            "name": name,
            "eta": eta,
            "signal": "GREEN" if is_clearing else "PREPARE",
            "status": "CLEARED" if eta == 0 else ("PRE-CLEARED" if is_clearing else "SCHEDULED"),
            "lane": EMERGENCY_LANE
        })

    return {
        "emergency": True,
        "mode": "emergency",
        "lane_reserved": EMERGENCY_LANE,
        "junctions_cleared": junctions_cleared,
        "active_corridor": route,
        "alert_message": f"🚑 EMERGENCY RESPONSE: Green corridor active on route to {junction_names[-1]}. Lane {EMERGENCY_LANE} reserved.",
        "flashing_signal": True
    }

def get_lane_states(emergency: bool) -> List[dict]:
    """Returns lane status for the primary view."""
    states = [
        {"lane": 1, "status": "OPEN", "reserved": False},
        {"lane": 2, "status": "OPEN", "reserved": False},
        {"lane": 3, "status": "OPEN", "reserved": False},
    ]
    if emergency:
        states[0]["status"] = "CAUTION"
        states[1]["status"] = "CAUTION"
        states[2]["status"] = "RESERVED"
        states[2]["reserved"] = True
    return states
