const API_BASE = 'http://localhost:3000';

// Check Auth
const role = localStorage.getItem('user_role');
const userId = localStorage.getItem('user_id');
const userName = localStorage.getItem('user_name');

if (role !== 'driver' || !userId) {
    window.location.href = 'login.html';
}

document.getElementById('user-name').textContent = userName || 'Driver';

async function fetchAssignment() {
    const container = document.getElementById('assignment-container');

    try {
        const response = await fetch(`${API_BASE}/driver/assignment?driverId=${userId}`);
        const assignment = await response.json();

        if (!assignment || assignment.error) {
            container.innerHTML = `
                <div class="assignment-box empty-state">
                    <h3>No Active Assignment</h3>
                    <p>You are currently waiting for a route.</p>
                </div>
            `;
            return;
        }

        // Render Assignment
        const wages = (assignment.routes.estimated_time_min * 0.5 + assignment.routes.distance_km * 2).toFixed(2); // Mock Wage Calc

        container.innerHTML = `
            <div class="assignment-box animate-in">
                <span class="route-id">ROUTE #${assignment.route_id.slice(0, 8).toUpperCase()}</span>
                <div class="route-wages">₹${wages}</div>

                <h2 style="color:white; margin-bottom:20px;">Current Task</h2>

                <div class="address-group">
                    <span class="addr-label">Pickup From</span>
                    <span class="addr-text">${assignment.routes.pickup_address || 'Warehouse A'}</span>
                    
                    <span class="addr-label" style="margin-top:15px; display:block;">Deliver To</span>
                    <span class="addr-text" style="color:var(--color-primary);">${assignment.routes.drop_address || 'Customer Location'}</span>
                </div>

                <div class="meta-grid">
                    <div class="meta-item">
                        <strong>${assignment.routes.distance_km} km</strong>
                        <span>Distance</span>
                    </div>
                    <div class="meta-item">
                        <strong>${assignment.routes.estimated_time_min} min</strong>
                        <span>Est. Time</span>
                    </div>
                </div>

                <div class="action-area">
                    ${assignment.navigation_url ?
                `<a href="${assignment.navigation_url}" target="_blank" class="btn-primary" style="width:100%; display:block; text-align:center;">
                            Start Navigation 📍
                        </a>`
                : '<button disabled class="btn-secondary" style="width:100%">Navigation Setup Pending</button>'}
                </div>
            </div>
        `;
    } catch (error) {
        console.error(error);
        container.innerHTML = '<div class="error-msg">Failed to load data.</div>';
    }
}

fetchAssignment();
