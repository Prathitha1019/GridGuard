import os
from sqlalchemy import create_engine, Column, Integer, String, Float
from sqlalchemy.orm import sessionmaker, declarative_base
import random

# --- Database Configuration ---
# Make sure to replace 'your_password' with your actual PostgreSQL password
DATABASE_URL = 'postgresql://postgres:12345678@localhost:5432/gridguard'

# --- SQLAlchemy Setup ---
engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# --- Define the Database Table Models ---
class SolarProsumer(Base):
    __tablename__ = "solar_prosumer"
    id = Column(Integer, primary_key=True, index=True)
    owner_name = Column(String(100), nullable=False)
    zone = Column(String(50), nullable=False)
    district = Column(String(50), nullable=False)
    available_kw = Column(Float, nullable=False)

class EVProsumer(Base):
    __tablename__ = "ev_prosumer"
    id = Column(Integer, primary_key=True, index=True)
    owner_name = Column(String(100), nullable=False)
    zone = Column(String(50), nullable=False)
    district = Column(String(50), nullable=False)
    available_kw = Column(Float, nullable=False)

# --- Sample Data ---
# A list of fake prosumers to add to the database
ZONES = [
    {"zone": "Mavelikara Zone", "district": "Alappuzha"},
    {"zone": "Alappuzha Town", "district": "Alappuzha"},
    {"zone": "Trivandrum Central", "district": "Thiruvananthapuram"},
    {"zone": "Kochi Metro", "district": "Ernakulam"},
    {"zone": "Thrissur City", "district": "Thrissur"}
]

SOLAR_OWNERS = ["Anil Kumar", "Sunitha Menon", "George Varghese", "Fatima Beevi", "Rajesh Nair"]
EV_OWNERS = ["Deepa Krishnan", "Sandeep Pillai", "Thomas Mathew", "Aisha Rahman", "Vikram Singh"]

# --- Main Seeding Function ---
def seed_database():
    db = SessionLocal()
    try:
        print("Clearing old prosumer data...")
        db.query(SolarProsumer).delete()
        db.query(EVProsumer).delete()

        print("Seeding new prosumer data...")
        
        # Create Solar Prosumers
        for i in range(20): # Create 20 solar prosumers
            zone_info = random.choice(ZONES)
            prosumer = SolarProsumer(
                owner_name=random.choice(SOLAR_OWNERS) + f" {i+1}",
                zone=zone_info["zone"],
                district=zone_info["district"],
                available_kw=round(random.uniform(3.0, 10.0), 2) # e.g., 3kW to 10kW battery
            )
            db.add(prosumer)

        # Create EV Prosumers
        for i in range(15): # Create 15 EV prosumers
            zone_info = random.choice(ZONES)
            prosumer = EVProsumer(
                owner_name=random.choice(EV_OWNERS) + f" {i+1}",
                zone=zone_info["zone"],
                district=zone_info["district"],
                available_kw=round(random.uniform(5.0, 20.0), 2) # e.g., 5kW to 20kW from EV battery
            )
            db.add(prosumer)

        db.commit()
        print("✅ Successfully seeded the database with prosumers!")

    except Exception as e:
        print(f"❌ An error occurred: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    seed_database()
