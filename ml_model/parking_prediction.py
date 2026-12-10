
import sqlite3
import os
import pandas as pd
from sklearn.linear_model import LinearRegression

def predict_parking_demand():

    base_path = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    database = os.path.join(base_path, "database", "parking.db")

    conn = sqlite3.connect(database)

    query = """
    SELECT booking_time FROM bookings
    WHERE booking_time IS NOT NULL

    UNION ALL

    SELECT booking_time FROM parking_history
    WHERE booking_time IS NOT NULL
    """

    df = pd.read_sql_query(query, conn)
    conn.close()

    if len(df) < 2:
        return "Not enough booking data"

    df["booking_time"] = pd.to_datetime(
        df["booking_time"], errors="coerce"
    )

    df = df.dropna(subset=["booking_time"])
    df["hour"] = df["booking_time"].dt.hour

    hourly_data = df.groupby("hour").size().reset_index(name="bookings")

    if len(hourly_data) < 2:
        return "Not enough hourly data"

    X = hourly_data[["hour"]]
    y = hourly_data["bookings"]

    model = LinearRegression()
    model.fit(X, y)

    future_hour = pd.DataFrame({"hour": [19]})
    prediction = model.predict(future_hour)

    return max(0, round(prediction[0]))


if __name__ == "__main__":
    result = predict_parking_demand()
    print("Predicted parking demand at 7 PM:", result)
