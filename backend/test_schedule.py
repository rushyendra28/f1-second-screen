import fastf1
import datetime

def test_schedule():
    try:
        # Get current year or fallback to 2024
        now = datetime.datetime.now()
        year = now.year
        try:
            schedule = fastf1.get_event_schedule(year)
        except Exception:
            schedule = fastf1.get_event_schedule(2024)
            
        print("Columns:", schedule.columns.tolist())
        # Print next 2 events
        print("Schedule length:", len(schedule))
        print(schedule[['EventName', 'EventDate', 'Location']].head())
    except Exception as e:
        print("Error:", e)

test_schedule()
