import requests

# --- Configuration ---
# Use 127.0.0.1 if running on the same machine as the Flask server.
# If you want to call from another device on your LAN, replace with your LAN IP,
# e.g. "http://10.10.156.28:5000"
URL = "http://127.0.0.1:5000/api/predict"

# Replace these numbers with whatever feature vector your LSTM model expects
sample_features = [1.2, 3.4, 5.6, 7.8]

# --- Send POST request ---
try:
    response = requests.post(URL, json={"features": sample_features})
    response.raise_for_status()      # Raise an error for bad HTTP status
    print("Server response:", response.json())
except requests.exceptions.RequestException as e:
    print("Request failed:", e)
