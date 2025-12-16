import pandas as pd
import os

# --- PART 1: SETUP AND PATHS ---
# Define the folder and filenames to make the code clean and easy to change.
DATA_FOLDER = 'data'
GENERATION_FILE = 'Plant_1_Generation_Data.csv'
WEATHER_FILE = 'Plant_1_Weather_Sensor_Data.csv'
OUTPUT_FILE = 'merged_solar_plant_data.csv'

# Construct the full, correct paths to the files.
# os.path.join() is the best way to do this as it works on any operating system.
generation_path = os.path.join(DATA_FOLDER, GENERATION_FILE)
weather_path = os.path.join(DATA_FOLDER, WEATHER_FILE)
output_path = os.path.join(DATA_FOLDER, OUTPUT_FILE)


# --- PART 2: LOAD THE DATASETS ---
# Use a try-except block to give a helpful error message if files are not found.
try:
    generation_df = pd.read_csv(generation_path)
    weather_df = pd.read_csv(weather_path)
except FileNotFoundError as e:
    print(f"ERROR: {e}.")
    print("Please make sure the 'data' folder exists and contains the correct CSV files.")
    exit() # Stop the script if files are missing


# --- PART 3: CLEAN AND STANDARDIZE TIME ---
# This is a critical step because the two files use different date formats.
# We convert both 'DATE_TIME' columns to a standard datetime object so they can be matched.
generation_df['DATE_TIME'] = pd.to_datetime(generation_df['DATE_TIME'], format='%d-%m-%Y %H:%M')
weather_df['DATE_TIME'] = pd.to_datetime(weather_df['DATE_TIME'], format='%Y-%m-%d %H:%M:%S')


# --- PART 4: MERGE THE DATAFRAMES ---
# An 'inner' merge combines only the rows where DATE_TIME exists in both files.
merged_df = pd.merge(generation_df, weather_df, on='DATE_TIME', how='inner')


# --- PART 5: VERIFY AND SAVE ---
# Print the results to the screen to confirm the merge was successful.
print("--- Merge Successful! ---")
print("\nFirst 5 rows of the newly merged data:")
print(merged_df.head())

print(f"\nOriginal generation data shape: {generation_df.shape}")
print(f"Original weather data shape:    {weather_df.shape}")
print(f"Final merged data shape:        {merged_df.shape}")

# Save the final, combined DataFrame to a new CSV file in the 'data' folder.
# index=False prevents pandas from writing a new, unnecessary index column.
merged_df.to_csv(output_path, index=False) 

print(f"\nSuccessfully saved the complete dataset to: '{output_path}'")