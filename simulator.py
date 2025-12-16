import paho.mqtt.client as mqtt
import time
import json
import random

# --- Configuration ---
MQTT_BROKER_HOST = "localhost"
MQTT_BROKER_PORT = 1883
MQTT_TOPIC = "kseb/panel/data"

PANELS = [
    {"id": "MAV_PANEL_01", "zone": "Mavelikara Zone", "district": "Alappuzha"},
    {"id": "ALP_PANEL_01", "zone": "Alappuzha Town", "district": "Alappuzha"},
    {"id": "TVM_PANEL_01", "zone": "Trivandrum Central", "district": "Thiruvananthapuram"},
    {"id": "EKM_PANEL_01", "zone": "Kochi Metro", "district": "Ernakulam"},
    {"id": "TSR_PANEL_01", "zone": "Thrissur City", "district": "Thrissur"}
]
# Set the interval to 3 minutes (180 seconds) for more realistic changes
INTERVAL_SECONDS = 180 

def on_connect(client, userdata, flags, rc, properties=None):
    if rc == 0:
        print("✅ Simulator connected to MQTT Broker!")
    else:
        print(f"❌ Failed to connect, return code {rc}\n")

def generate_fake_data(panel_info, problem_zone):
    """Generates a dictionary of fake sensor readings based on the Kaggle dataset."""
    
    # Check if the current panel is in the randomly selected problem zone
    if panel_info['zone'] == problem_zone:
        # Generate "bad" data to trigger a "Drop" prediction
        irradiation = round(random.uniform(0.0, 0.15), 2) # Very low sunlight
        ac_power = round(random.uniform(100.0, 500.0), 2) # Very low power output
    else:
        # Generate normal, healthy data
        irradiation = round(random.uniform(0.5, 1.0), 2)  # Good sunlight
        ac_power = round(random.uniform(3000.0, 8000.0), 2) # Good power output

    data = {
        "deviceId": panel_info['id'],
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "ambient_temperature": round(random.uniform(25.0, 35.0), 2),
        "module_temperature": round(random.uniform(30.0, 60.0), 2),
        "irradiation": irradiation,
        "ac_power": ac_power,
        "status": "active",
        "zone": panel_info['zone'],
        "district": panel_info['district']
    }
    return data

# --- Main Script ---
client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="panel_simulator")
client.on_connect = on_connect
try:
    client.connect(MQTT_BROKER_HOST, MQTT_BROKER_PORT)
except Exception as e:
    print(f"❌ Connection failed: {e}. Is the MQTT broker running?")
    exit()
client.loop_start()
print(f"📡 Starting DYNAMIC simulation. Status will change every {INTERVAL_SECONDS} seconds.")

try:
    while True:
        # --- NEW DYNAMIC LOGIC ---
        # At the start of each cycle, randomly pick one zone to have a drop.
        # We add 'None' so there's a chance all zones are normal.
        all_zone_names = [p['zone'] for p in PANELS]
        problem_zone_for_this_cycle = random.choice(all_zone_names + [None])
        
        if problem_zone_for_this_cycle:
            print(f"\n--- ⚠️ SIMULATING DROP EVENT IN: {problem_zone_for_this_cycle} FOR THIS CYCLE ---")
        else:
            print("\n--- ✅ All zones are normal for this cycle ---")

        for panel_info in PANELS:
            # Pass the randomly chosen problem zone to the data generator
            payload = generate_fake_data(panel_info, problem_zone_for_this_cycle)
            payload_json = json.dumps(payload)
            client.publish(MQTT_TOPIC, payload_json)
        
        print(f"--- Data sent. Waiting {INTERVAL_SECONDS} seconds... ---")
        time.sleep(INTERVAL_SECONDS)

except KeyboardInterrupt:
    print("⏹️ Simulation stopped by user.")
finally:
    client.loop_stop()
    client.disconnect()
    print("Disconnected from MQTT Broker.")

