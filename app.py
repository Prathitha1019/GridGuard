from flask import Flask, request, jsonify
from flask_sqlalchemy import SQLAlchemy
import tensorflow as tf
import joblib
import numpy as np
import os
import paho.mqtt.client as mqtt
import json
from datetime import datetime, timedelta, UTC
from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy import func
from sqlalchemy.dialects.postgresql import JSONB
from flask_cors import CORS
import random

app = Flask(__name__)
CORS(app) # Enable Cross-Origin Resource Sharing

print("🚀 Starting Flask application...")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
# IMPORTANT: Replace 'your_password' with your actual PostgreSQL password
app.config['SQLALCHEMY_DATABASE_URI'] = 'postgresql://postgres:12345678@localhost:5432/gridguard'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
db = SQLAlchemy(app)

# --- GEOGRAPHIC COORDINATES FOR ZONES ---
ZONE_COORDINATES = {
    "Mavelikara Zone": {"lat": 9.2462, "lon": 76.5413},
    "Alappuzha Town": {"lat": 9.4981, "lon": 76.3388},
    "Trivandrum Central": {"lat": 8.5241, "lon": 76.9366},
    "Kochi Metro": {"lat": 9.9312, "lon": 76.2673},
    "Thrissur City": {"lat": 10.5276, "lon": 76.2144}
}

# --- DATABASE MODELS ---
class PanelData(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    timestamp = db.Column(db.DateTime, nullable=False, primary_key=True)
    device_id = db.Column(db.String(50), nullable=False)
    ambient_temperature = db.Column(db.Float)
    module_temperature = db.Column(db.Float)
    irradiation = db.Column(db.Float)
    ac_power = db.Column(db.Float)
    zone = db.Column(db.String(50))
    district = db.Column(db.String(50))
    __table_args__ = (db.PrimaryKeyConstraint('timestamp', 'id'),)

class Prediction(db.Model):
    __tablename__ = 'prediction' # Explicitly set table name
    id = db.Column(db.Integer, primary_key=True)
    device_id = db.Column(db.String(50), nullable=False)
    timestamp = db.Column(db.DateTime, nullable=False)
    prediction_result = db.Column(db.String(50), nullable=False)

class SolarProsumer(db.Model):
    __tablename__ = "solar_prosumer"
    id = db.Column(db.Integer, primary_key=True)
    owner_name = db.Column(db.String(100), nullable=False)
    zone = db.Column(db.String(50), nullable=False)
    district = db.Column(db.String(50), nullable=False)
    available_kw = db.Column(db.Float, nullable=False)

class EVProsumer(db.Model):
    __tablename__ = "ev_prosumer"
    id = db.Column(db.Integer, primary_key=True)
    owner_name = db.Column(db.String(100), nullable=False)
    zone = db.Column(db.String(50), nullable=False)
    district = db.Column(db.String(50), nullable=False)
    available_kw = db.Column(db.Float, nullable=False)

class MicrogridSuggestion(db.Model):
    __tablename__ = "microgrid_suggestion"
    id = db.Column(db.Integer, primary_key=True)
    zone = db.Column(db.String(50), nullable=False)
    timestamp = db.Column(db.DateTime, nullable=False)
    power_deficit_kw = db.Column(db.Float, nullable=False)
    suggestion_details = db.Column(JSONB, nullable=False)

# --- LOAD ML MODEL ---
MODEL_PATH  = os.path.join(BASE_DIR, 'notebook', 'models', 'lstm_model.keras')
SCALER_PATH = os.path.join(BASE_DIR, 'notebook', 'models', 'scaler.joblib')
try:
    model = tf.keras.models.load_model(MODEL_PATH)
    scaler = joblib.load(SCALER_PATH)
    print("✅ Model and scaler loaded successfully!")
except Exception as e:
    print(f"❌ Error loading model or scaler: {e}")
    model, scaler = None, None

# --- MQTT SERVICE ---
def on_connect(client, userdata, flags, rc, properties=None):
    print("🔌 Connected to MQTT Broker!")
    client.subscribe("kseb/panel/data")

def on_message(client, userdata, msg):
    try:
        payload = json.loads(msg.payload.decode())
        with app.app_context():
            new_data_entry = PanelData(
                device_id=payload['deviceId'],
                timestamp=datetime.fromisoformat(payload['timestamp'].replace('Z', '+00:00')),
                ambient_temperature=payload.get('ambient_temperature'),
                module_temperature=payload.get('module_temperature'),
                irradiation=payload.get('irradiation'),
                ac_power=payload.get('ac_power'),
                zone=payload.get('zone'),
                district=payload.get('district')
            )
            db.session.add(new_data_entry)
            db.session.commit()
    except Exception as e:
        print(f"❌ Error saving to DB from MQTT message: {e}")
        with app.app_context():
            db.session.rollback()

mqtt_client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="gridguard_backend")
mqtt_client.on_connect = on_connect
mqtt_client.on_message = on_message
try:
    mqtt_client.connect("localhost", 1883)
    mqtt_client.loop_start()
except Exception as e:
    print(f"❌ Could not connect to MQTT Broker: {e}")

# --- UPDATED: DYNAMIC MICROGRID SUGGESTION LOGIC ---
def suggest_microgrid(zone, power_deficit_kw):
    print(f"🧠 Generating DYNAMIC microgrid for {zone}...")
    
    with app.app_context():
        # Get all potential prosumers
        solar_sources_all = SolarProsumer.query.filter_by(zone=zone).all()
        ev_sources_all = EVProsumer.query.filter_by(zone=zone).all()

        # --- SIMULATE AVAILABILITY ---
        # Assume only a certain percentage of prosumers are available at any given time
        available_solar = random.sample(solar_sources_all, k=int(len(solar_sources_all) * random.uniform(0.5, 0.9)))
        available_evs = random.sample(ev_sources_all, k=int(len(ev_sources_all) * random.uniform(0.2, 0.6)))
        
        print(f"   -> Simulating availability: {len(available_solar)} solar & {len(available_evs)} EVs are online.")
        
        all_sources = []
        for s in available_solar:
            all_sources.append({"type": "Solar Battery", "owner": s.owner_name, "supply_kw": s.available_kw})
        for e in available_evs:
            all_sources.append({"type": "EV (V2G)", "owner": e.owner_name, "supply_kw": e.available_kw})

        all_sources.sort(key=lambda x: x['supply_kw'], reverse=True)

        selected_prosumers = []
        power_supplied = 0
        for source in all_sources:
            if power_supplied < power_deficit_kw:
                selected_prosumers.append(source)
                power_supplied += source['supply_kw']
            else:
                break

        suggestion = MicrogridSuggestion(
            zone=zone,
            timestamp=datetime.now(UTC),
            power_deficit_kw=power_deficit_kw,
            suggestion_details={
                "selected_prosumers": selected_prosumers,
                "total_power_supplied_kw": round(power_supplied, 2),
                "deficit_met": power_supplied >= power_deficit_kw
            }
        )
        db.session.add(suggestion)
        db.session.commit()
        print(f"✅ Dynamic microgrid suggestion for {zone} saved to database.")

# --- PREDICTION SERVICE ---
def run_zone_predictions():
    # ... [This function remains unchanged] ...
    print("⏰ Running scheduled prediction job...")
    with app.app_context():
        try:
            zones = db.session.query(PanelData.zone).distinct().all()
            zone_names = [z[0] for z in zones if z[0] is not None]

            for zone in zone_names:
                fifteen_minutes_ago = datetime.now(UTC) - timedelta(minutes=15)
                
                aggregated_data = db.session.query(
                    func.avg(PanelData.ambient_temperature).label('avg_ambient_temp'),
                    func.avg(PanelData.module_temperature).label('avg_module_temp'),
                    func.avg(PanelData.irradiation).label('avg_irradiation'),
                    func.avg(PanelData.ac_power).label('avg_ac_power')
                ).filter(
                    PanelData.zone == zone,
                    PanelData.timestamp >= fifteen_minutes_ago
                ).one_or_none()

                if aggregated_data and aggregated_data.avg_ambient_temp is not None:
                    features = np.array([
                        aggregated_data.avg_ambient_temp,
                        aggregated_data.avg_module_temp,
                        aggregated_data.avg_irradiation,
                        aggregated_data.avg_ac_power
                    ]).reshape(1, -1)

                    scaled = scaler.transform(features)
                    reshaped = scaled.reshape(1, 1, -1)

                    prediction_value = model.predict(reshaped)[0][0]
                    status = "Drop" if prediction_value > 0.5 else "Normal"
                    
                    new_prediction = Prediction(
                        device_id="ZONE_AGGREGATE",
                        timestamp=datetime.now(UTC),
                        prediction_result=f"{zone}: {status}"
                    )
                    db.session.add(new_prediction)
                    db.session.commit()
                    print(f"✅ Prediction for {zone}: {status}")

                    if status == "Drop":
                        assumed_deficit_kw = random.uniform(40.0, 70.0) # Assume a random deficit
                        suggest_microgrid(zone, round(assumed_deficit_kw, 2))
        except Exception as e:
            print(f"❌ Error during prediction job: {e}")
            db.session.rollback()


# --- API ENDPOINTS ---
@app.route('/api/zones/status', methods=['GET'])
def get_zone_statuses():
    # ... [This function remains unchanged] ...
    try:
        latest_statuses = {}
        latest_timestamps = db.session.query(
            func.substr(Prediction.prediction_result, 1, func.strpos(Prediction.prediction_result, ':') - 1).label('zone'),
            func.max(Prediction.timestamp).label('max_ts')
        ).group_by('zone').subquery()

        results = db.session.query(Prediction).join(
            latest_timestamps,
            db.and_(
                func.substr(Prediction.prediction_result, 1, func.strpos(Prediction.prediction_result, ':') - 1) == latest_timestamps.c.zone,
                Prediction.timestamp == latest_timestamps.c.max_ts
            )
        ).all()

        for p in results:
            try:
                zone, status = p.prediction_result.split(': ')
                latest_statuses[zone] = status
            except ValueError:
                continue

        response_data = []
        for zone, status in latest_statuses.items():
            if zone in ZONE_COORDINATES:
                response_data.append({
                    "zone": zone,
                    "status": status,
                    "lat": ZONE_COORDINATES[zone]['lat'],
                    "lon": ZONE_COORDINATES[zone]['lon']
                })
        return jsonify(response_data)
    except Exception as e:
        print(f"API Error in /api/zones/status: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/zone/history/<string:zone_name>', methods=['GET'])
def get_zone_history(zone_name):
    # ... [This function remains unchanged] ...
    try:
        one_day_ago = datetime.now(UTC) - timedelta(days=1)
        history = db.session.query(PanelData).filter(
            PanelData.zone == zone_name,
            PanelData.timestamp >= one_day_ago
        ).order_by(PanelData.timestamp.asc()).all()
        
        history_data = [
            {
                "timestamp": record.timestamp.isoformat(),
                "ambient_temperature": record.ambient_temperature,
                "module_temperature": record.module_temperature,
                "irradiation": record.irradiation,
                "ac_power": record.ac_power
            } for record in history
        ]
        return jsonify(history_data)
    except Exception as e:
        print(f"API Error in /api/zone/history: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/microgrid/suggestion/<string:zone_name>', methods=['GET'])
def get_microgrid_suggestion(zone_name):
    # --- UPDATED API Endpoint for better frontend display ---
    try:
        latest_suggestion = MicrogridSuggestion.query.filter_by(zone=zone_name).order_by(MicrogridSuggestion.timestamp.desc()).first()
        
        if not latest_suggestion:
            return jsonify({"message": "No microgrid suggestion available for this zone."}), 404

        details = latest_suggestion.suggestion_details
        prosumers = details.get("selected_prosumers", [])
        
        solar_kw = sum(p['supply_kw'] for p in prosumers if p['type'] == 'Solar Battery')
        ev_kw = sum(p['supply_kw'] for p in prosumers if p['type'] == 'EV (V2G)')
        total_power = details.get('total_power_supplied_kw', 1)

        headline = (f"Microgrid Solution Found: Power Deficit Can Be Met" if details.get('deficit_met') 
                    else "Partial Microgrid Solution: Additional Power Required")

        response = {
            "headline": headline,
            "zone": latest_suggestion.zone,
            "power_deficit_kw": latest_suggestion.power_deficit_kw,
            "total_power_supplied_kw": total_power,
            "surplus_kw": round(total_power - latest_suggestion.power_deficit_kw, 2),
            "deficit_met": details.get('deficit_met'),
            "composition": {
                "solar_kw": round(solar_kw, 2),
                "ev_kw": round(ev_kw, 2),
                "solar_percentage": round((solar_kw / total_power) * 100, 1) if total_power > 0 else 0,
                "ev_percentage": round((ev_kw / total_power) * 100, 1) if total_power > 0 else 0
            },
            "dispatch_plan": sorted(prosumers, key=lambda x: x['supply_kw'], reverse=True)
        }
        # Add priority number to dispatch plan
        for i, p in enumerate(response['dispatch_plan']):
            p['priority'] = i + 1

        return jsonify(response)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# --- RUN SERVER ---
if __name__ == '__main__':
    with app.app_context():
        db.create_all()
        print("🧱 Database tables checked/created.")
    scheduler = BackgroundScheduler()
    scheduler.add_job(func=run_zone_predictions, trigger="interval", seconds=30)
    scheduler.start()
    print("⏰ Prediction scheduler started.")
    print("🚀 Starting Flask server...")
    app.run(host='0.0.0.0', port=5000, use_reloader=False)

