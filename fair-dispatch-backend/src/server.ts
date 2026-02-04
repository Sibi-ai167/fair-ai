import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { getDrivers, getUnassignedRoutes, runAssignment, getRecentAssignments } from './controllers';

dotenv.config();

import { authService } from './services/authService';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// --- AUTH ENDPOINTS ---
app.post('/auth/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        const result = await authService.login(username, password);
        if (result.success) {
            res.json(result);
        } else {
            res.status(401).json(result);
        }
    } catch (error) {
        res.status(500).json({ error: 'Login failed' });
    }
});

app.get('/driver/assignment', async (req, res) => {
    try {
        const driverId = req.query.driverId as string;
        if (!driverId) return res.status(400).json({ error: 'Driver ID required' });

        const assignment = await authService.getDriverAssignment(driverId);
        res.json(assignment);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch assignment' });
    }
});

// --- EXISTING ENDPOINTS ---
// API Routes
app.get('/drivers', getDrivers);
app.get('/routes/unassigned', getUnassignedRoutes);
app.post('/assignments/run', runAssignment);
app.get('/assignments/latest', getRecentAssignments);

app.get('/', (req, res) => {
    res.send('Fair Dispatch Backend is Running 🚀');
});

app.listen(PORT, () => {
    console.log(`[server]: Server is running at http://localhost:${PORT}`);
});
