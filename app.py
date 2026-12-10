
from flask import Flask, render_template, request, jsonify
import sqlite3
import os
from ml_model.parking_prediction import predict_parking_demand

app = Flask(__name__)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

DATABASE = os.path.join(
    BASE_DIR,
    'database',
    'parking.db'
)

TOTAL_SLOTS = 12


def get_db_connection():
    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    return conn


def create_tables():
    os.makedirs(os.path.dirname(DATABASE), exist_ok=True)

    conn = get_db_connection()

    conn.execute('''
        CREATE TABLE IF NOT EXISTS bookings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            vehicle_number TEXT NOT NULL UNIQUE,
            slot_number INTEGER NOT NULL UNIQUE,
            booking_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    conn.execute('''
        CREATE TABLE IF NOT EXISTS parking_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            vehicle_number TEXT NOT NULL,
            slot_number INTEGER NOT NULL,
            booking_time TIMESTAMP,
            exit_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            status TEXT NOT NULL
        )
    ''')

    conn.commit()
    conn.close()


@app.route('/')
def home():
    return render_template('index.html')


@app.route('/api/slots', methods=['GET'])
def get_slots():
    conn = get_db_connection()

    bookings = conn.execute(
        'SELECT * FROM bookings ORDER BY slot_number'
    ).fetchall()

    conn.close()

    occupied = {
        booking['slot_number']: booking['vehicle_number']
        for booking in bookings
    }

    slots = []

    for i in range(1, TOTAL_SLOTS + 1):
        slots.append({
            'id': i,
            'occupied': i in occupied,
            'vehicle': occupied.get(i, '')
        })

    return jsonify(slots)


@app.route('/api/book', methods=['POST'])
def book_slot():
    data = request.get_json(silent=True) or {}
    vehicle = data.get('vehicle', '').strip().upper()

    if not vehicle:
        return jsonify({
            'message': 'Enter a vehicle number.'
        }), 400

    conn = get_db_connection()

    existing = conn.execute(
        'SELECT * FROM bookings WHERE vehicle_number = ?',
        (vehicle,)
    ).fetchone()

    if existing:
        conn.close()
        return jsonify({
            'message': 'This vehicle already has a booking.'
        }), 400

    occupied = conn.execute(
        'SELECT slot_number FROM bookings'
    ).fetchall()

    occupied_slots = [
        row['slot_number'] for row in occupied
    ]

    available_slot = next(
        (
            i for i in range(1, TOTAL_SLOTS + 1)
            if i not in occupied_slots
        ),
        None
    )

    if available_slot is None:
        conn.close()
        return jsonify({
            'message': 'Parking is full.'
        }), 400

    conn.execute(
        '''
        INSERT INTO bookings (vehicle_number, slot_number)
        VALUES (?, ?)
        ''',
        (vehicle, available_slot)
    )

    conn.commit()
    conn.close()

    return jsonify({
        'message': f'Booking successful! Your slot is {available_slot}.'
    })


@app.route('/api/cancel', methods=['POST'])
def cancel_booking():
    data = request.get_json(silent=True) or {}
    vehicle = data.get('vehicle', '').strip().upper()

    if not vehicle:
        return jsonify({
            'message': 'Enter a vehicle number.'
        }), 400

    conn = get_db_connection()

    booking = conn.execute(
        'SELECT * FROM bookings WHERE vehicle_number = ?',
        (vehicle,)
    ).fetchone()

    if booking is None:
        conn.close()
        return jsonify({
            'message': 'No booking found for this vehicle.'
        }), 404

    conn.execute(
        '''
        INSERT INTO parking_history
        (vehicle_number, slot_number, booking_time, status)
        VALUES (?, ?, ?, ?)
        ''',
        (
            booking['vehicle_number'],
            booking['slot_number'],
            booking['booking_time'],
            'Cancelled'
        )
    )

    conn.execute(
        'DELETE FROM bookings WHERE vehicle_number = ?',
        (vehicle,)
    )

    conn.commit()
    conn.close()

    return jsonify({
        'message': f'Booking cancelled for {vehicle}.'
    })


@app.route('/api/history', methods=['GET'])
def get_history():
    conn = get_db_connection()

    history = conn.execute(
        'SELECT * FROM parking_history ORDER BY id DESC'
    ).fetchall()

    conn.close()

    return jsonify([
        dict(row) for row in history
    ])


# PARKING ANALYTICS API

@app.route('/api/analytics', methods=['GET'])
def get_analytics():
    conn = get_db_connection()

    occupied = conn.execute(
        'SELECT COUNT(*) FROM bookings'
    ).fetchone()[0]

    total_bookings = conn.execute('''
        SELECT
            (SELECT COUNT(*) FROM bookings) +
            (SELECT COUNT(*) FROM parking_history)
    ''').fetchone()[0]

    cancelled_bookings = conn.execute(
        "SELECT COUNT(*) FROM parking_history WHERE status = 'Cancelled'"
    ).fetchone()[0]

    hourly_data = conn.execute('''
        SELECT
            strftime('%H', booking_time) AS hour,
            COUNT(*) AS total
        FROM parking_history
        GROUP BY hour
        ORDER BY hour
    ''').fetchall()

    conn.close()

    return jsonify({
        'total_slots': TOTAL_SLOTS,
        'occupied_slots': occupied,
        'available_slots': TOTAL_SLOTS - occupied,
        'total_completed_records': total_bookings,
        'cancelled_bookings': cancelled_bookings,
        'hourly_bookings': [dict(row) for row in hourly_data]
    })


# MACHINE LEARNING PREDICTION API

@app.route('/api/prediction', methods=['GET'])
def get_prediction():
    prediction = predict_parking_demand()

    return jsonify({
        'predicted_demand': prediction
    })


if __name__ == '__main__':
    create_tables()
    app.run(debug=True)
