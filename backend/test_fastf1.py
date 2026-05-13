import fastf1
import json
import traceback

def test():
    try:
        fastf1.Cache.enable_cache('/tmp/fastf1_cache')
        session = fastf1.get_session(2023, 'Las Vegas', 'R')
        session.load()
        laps = session.laps
        print("Total laps:", len(laps))
        
        # Get fastest lap
        fastest_lap = laps.pick_fastest()
        print("Fastest lap:", fastest_lap['Driver'], fastest_lap['LapTime'])
        
        # Get some telemetry
        tel = fastest_lap.get_telemetry()
        print("Telemetry rows:", len(tel))
        
        # print first 5 rows of basic telemetry
        print(tel[['Speed', 'Throttle', 'Brake', 'RPM']].head().to_dict(orient='records'))
        
    except Exception as e:
        traceback.print_exc()

test()
