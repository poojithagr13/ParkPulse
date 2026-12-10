
const TOTAL_SLOTS = 12;

const bookingForm = document.getElementById("bookingForm");
const vehicleInput = document.getElementById("vehicleNumber");
const message = document.getElementById("message");
const cancelButton = document.getElementById("cancelButton");
const bookButton = document.getElementById("bookButton");

let currentView = "dashboard";

// NAVIGATION

const navLinks = document.querySelectorAll(".navigation a");
const views = document.querySelectorAll("[data-view]");

function showView(viewName) {
    const validViews = ["dashboard", "parking", "analytics", "history"];

    if (!validViews.includes(viewName)) {
        viewName = "dashboard";
    }

    currentView = viewName;

    views.forEach(view => {
        view.hidden = view.dataset.view !== viewName;
    });

    navLinks.forEach(link => {
        const active = link.getAttribute("href") === `#${viewName}`;
        link.classList.toggle("active", active);
    });

    if (viewName === "analytics") {
        loadAnalytics();
    }

    if (viewName === "history") {
        loadParkingHistory();
    }

    if (viewName === "parking") {
        updateDashboard();
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
}

navLinks.forEach(link => {
    link.addEventListener("click", event => {
        event.preventDefault();
        const viewName = link.getAttribute("href").substring(1);
        showView(viewName);
    });
});

document.querySelectorAll("[data-goto]").forEach(link => {
    link.addEventListener("click", event => {
        event.preventDefault();
        showView(link.dataset.goto);
    });
});

// MESSAGE DISPLAY

function showMessage(text, type) {
    message.textContent = text;
    message.className = `message ${type}`;
}

function clearMessage() {
    message.textContent = "";
    message.className = "message";
}

// PARKING SLOT DISPLAY

function createSlotCard(slot) {
    const card = document.createElement("div");
    card.className = `slot ${slot.occupied ? "occupied" : "available"}`;

    const number = document.createElement("div");
    number.className = "slot-number";
    number.textContent = `SLOT P${slot.id}`;

    const vehicleIcon = document.createElement("div");
    vehicleIcon.className = "slot-vehicle";
    vehicleIcon.textContent = slot.occupied ? "🚗" : "P";

    const status = document.createElement("div");
    status.className = "slot-status";
    status.textContent = slot.occupied ? "OCCUPIED" : "AVAILABLE";

    const details = document.createElement("div");
    details.className = "slot-details";
    details.textContent = slot.occupied
        ? slot.vehicle
        : "Ready for booking";

    card.append(number, vehicleIcon, status, details);

    return card;
}

function renderSlots(slots, container) {
    if (!container) return;

    container.replaceChildren();

    slots.forEach(slot => {
        container.appendChild(createSlotCard(slot));
    });
}

async function updateDashboard() {
    try {
        const response = await fetch("/api/slots");

        if (!response.ok) {
            throw new Error("Unable to load parking slots.");
        }

        const slots = await response.json();

        const occupied = slots.filter(slot => slot.occupied).length;
        const available = slots.length - occupied;

        renderSlots(
            slots,
            document.getElementById("parkingPreviewGrid")
        );

        renderSlots(
            slots,
            document.getElementById("parkingGrid")
        );

        document.getElementById("totalSlots").textContent = slots.length;
        document.getElementById("availableSlots").textContent = available;
        document.getElementById("occupiedSlots").textContent = occupied;

        document.getElementById("parkingTotal").textContent = slots.length;
        document.getElementById("parkingAvailable").textContent = available;
        document.getElementById("parkingOccupied").textContent = occupied;

    } catch (error) {
        console.error(error);

        document.getElementById("parkingPreviewGrid").innerHTML =
            '<p class="loading-text">Could not load parking slots.</p>';

        document.getElementById("parkingGrid").innerHTML =
            '<p class="loading-text">Could not load parking slots.</p>';
    }
}

// BOOKING

bookingForm.addEventListener("submit", async event => {
    event.preventDefault();
    clearMessage();

    const vehicle = vehicleInput.value.trim().toUpperCase();

    if (!vehicle) {
        showMessage("Please enter a vehicle number.", "error");
        return;
    }

    bookButton.disabled = true;
    bookButton.textContent = "Processing...";

    try {
        const response = await fetch("/api/book", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ vehicle })
        });

        const result = await response.json();

        showMessage(
            result.message,
            response.ok ? "success" : "error"
        );

        if (response.ok) {
            vehicleInput.value = "";
            await updateDashboard();
            loadAnalytics();
        }

    } catch (error) {
        showMessage("Unable to connect to the server. Please try again.", "error");
        console.error(error);
    } finally {
        bookButton.disabled = false;
        bookButton.innerHTML = "<span>＋</span> Book a Parking Slot";
    }
});

// CANCEL BOOKING

cancelButton.addEventListener("click", async () => {
    clearMessage();

    const vehicle = vehicleInput.value.trim().toUpperCase();

    if (!vehicle) {
        showMessage("Enter the vehicle number to cancel its booking.", "error");
        vehicleInput.focus();
        return;
    }

    cancelButton.disabled = true;
    cancelButton.textContent = "Cancelling...";

    try {
        const response = await fetch("/api/cancel", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ vehicle })
        });

        const result = await response.json();

        showMessage(
            result.message,
            response.ok ? "success" : "error"
        );

        if (response.ok) {
            vehicleInput.value = "";
            await updateDashboard();
            await loadParkingHistory();
            loadAnalytics();
        }

    } catch (error) {
        showMessage("Unable to connect to the server. Please try again.", "error");
        console.error(error);
    } finally {
        cancelButton.disabled = false;
        cancelButton.textContent = "Cancel Existing Booking";
    }
});

// DATE FORMATTING

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value.replace(" ", "T") + "Z");

    if (Number.isNaN(date.getTime())) {
        return value;
    }

    return date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

// PARKING HISTORY

async function loadParkingHistory() {
    const table = document.getElementById("historyTable");

    try {
        const response = await fetch("/api/history");

        if (!response.ok) {
            throw new Error("Unable to load history.");
        }

        const history = await response.json();
        table.replaceChildren();

        if (history.length === 0) {
            const row = document.createElement("tr");
            const cell = document.createElement("td");

            cell.colSpan = 5;
            cell.className = "loading-text";
            cell.textContent = "No parking history available yet.";

            row.appendChild(cell);
            table.appendChild(row);
            return;
        }

        history.forEach(record => {
            const row = document.createElement("tr");

            const values = [
                record.vehicle_number,
                `P${record.slot_number}`,
                formatDate(record.booking_time),
                formatDate(record.exit_time)
            ];

            values.forEach(value => {
                const cell = document.createElement("td");
                cell.textContent = value;
                row.appendChild(cell);
            });

            const statusCell = document.createElement("td");
            const badge = document.createElement("span");

            badge.className = "status-badge";
            badge.textContent = record.status;

            statusCell.appendChild(badge);
            row.appendChild(statusCell);

            table.appendChild(row);
        });

    } catch (error) {
        console.error(error);
        table.innerHTML =
            '<tr><td colspan="5" class="loading-text">Could not load parking history.</td></tr>';
    }
}

// ANALYTICS

async function loadAnalytics() {
    try {
        const response = await fetch("/api/analytics");

        if (!response.ok) {
            throw new Error("Unable to load analytics.");
        }

        const data = await response.json();

        document.getElementById("analyticsTotal").textContent =
            data.total_slots ?? TOTAL_SLOTS;

        document.getElementById("analyticsOccupied").textContent =
            data.occupied_slots ?? 0;

        document.getElementById("analyticsAvailable").textContent =
            data.available_slots ?? TOTAL_SLOTS;

        document.getElementById("analyticsCancelled").textContent =
            data.cancelled_bookings ?? 0;

        renderHourlyChart(data.hourly_bookings || []);

    } catch (error) {
        console.error(error);

        document.getElementById("hourlyChart").innerHTML =
            '<p class="loading-text">Could not load analytics.</p>';
    }
}

function renderHourlyChart(hourlyData) {
    const chart = document.getElementById("hourlyChart");
    chart.replaceChildren();

    if (!hourlyData.length) {
        const empty = document.createElement("p");
        empty.className = "loading-text";
        empty.textContent = "No booking activity recorded yet.";
        chart.appendChild(empty);
        return;
    }

    const maximum = Math.max(
        ...hourlyData.map(item => Number(item.total) || 0),
        1
    );

    hourlyData.forEach(item => {
        const value = Number(item.total) || 0;
        const hour = Number(item.hour);

        const column = document.createElement("div");
        column.className = "chart-column";

        const valueLabel = document.createElement("span");
        valueLabel.className = "chart-value";
        valueLabel.textContent = value;

        const barWrap = document.createElement("div");
        barWrap.className = "chart-bar-wrap";

        const bar = document.createElement("div");
        bar.className = "chart-bar";
        bar.style.height = `${Math.max((value / maximum) * 100, 2)}%`;
        bar.title = `${value} booking(s)`;

        barWrap.appendChild(bar);

        const hourLabel = document.createElement("span");
        hourLabel.className = "chart-hour";
        hourLabel.textContent = `${String(hour).padStart(2, "0")}:00`;

        column.append(valueLabel, barWrap, hourLabel);
        chart.appendChild(column);
    });
}

// ML PREDICTION

async function loadPrediction() {
    try {
        const response = await fetch("/api/prediction");

        if (!response.ok) {
            throw new Error("Prediction unavailable.");
        }

        const data = await response.json();

        document.getElementById("predictedDemand").textContent =
            data.predicted_demand ?? "--";

    } catch (error) {
        console.error(error);
        document.getElementById("predictedDemand").textContent = "--";
    }
}

// INITIAL LOAD

async function initializeApp() {
    showView("dashboard");

    await Promise.all([
        updateDashboard(),
        loadPrediction(),
        loadParkingHistory(),
        loadAnalytics()
    ]);
}

initializeApp();

setInterval(updateDashboard, 15000);
setInterval(loadPrediction, 30000);
