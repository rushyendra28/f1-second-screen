import fastf1

def get_track_layout():
    session = fastf1.get_session(2023, "Las Vegas", "Race")
    session.load(telemetry=True, weather=False, messages=False)
    
    # Get fastest lap
    fastest_lap = session.laps.pick_fastest()
    tel = fastest_lap.get_telemetry()
    
    # Extract X, Y
    x = tel['X'].tolist()
    y = tel['Y'].tolist()
    
    # Just print the first few
    print("X length:", len(x))
    print("X:", x[:5])
    print("Y:", y[:5])

get_track_layout()
