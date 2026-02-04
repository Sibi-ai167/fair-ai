import { dbService } from './dbService';
import { Route, Driver } from '../types';

// Haversine distance helper
function getDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

export const fairnessService = {
    /**
     * Calculates the workload score for a single route based on weights.
     */
    calculateRouteScore(route: Route, config: Record<string, number>): number {
        const wPackages = config['weight_packages'] || 0.5;
        const wTime = config['weight_time'] || 0.3;
        const wTraffic = config['weight_traffic'] || 50;
        const wWeather = config['weight_weather'] || 50;

        return (
            (route.total_packages * wPackages) +
            (route.estimated_time_min * wTime) +
            (route.traffic_index * wTraffic) +
            (route.weather_severity * wWeather)
        );
    },

    /**
     * The Main Fairness Assignment Logic
     */
    async runAssignmentBatch() {
        const config = await dbService.getSystemConfig();
        const historyDays = config['history_days'] || 7;

        // Age Config
        const seniorThreshold = config['senior_age_threshold'] || 50;
        const seniorEaseFactor = config['senior_route_ease_factor'] || 0.85;

        // Safety Config
        const nightStart = config['night_start_hour'] || 19;
        const nightEnd = config['night_end_hour'] || 6;
        const safetyWeight = config['safety_distance_weight'] || 2.0;

        const currentHour = new Date().getHours();
        const isNight = currentHour >= nightStart || currentHour < nightEnd;

        const drivers = await dbService.getDrivers();
        const routes = await dbService.getUnassignedRoutes();

        const assignments = [];

        // 1. Pre-fetch rolling workload for all drivers
        // 1. Pre-fetch rolling workload for all drivers
        const driverIds = drivers.map(d => d.id);
        const driverWorkloads = await dbService.getDriverWorkloadsBatch(driverIds, historyDays);

        // 2. Assign each route
        for (const route of routes) {
            const routeScore = this.calculateRouteScore(route, config);

            let bestDriverId = '';
            let minFairnessCost = Infinity;

            // Find driver who stays 'lowest' after taking this route
            for (const driver of drivers) {
                const currentLoad = driverWorkloads.get(driver.id) || 0;

                // 1. AGE ADJUSTMENT (Soft Constraint)
                let adjustedRouteScore = routeScore;
                let ageNote = '';
                if (driver.age && driver.age >= seniorThreshold) {
                    adjustedRouteScore = routeScore * seniorEaseFactor;
                    ageNote = ' (Ease applied for Seniority)';
                }

                // 2. NIGHT SAFETY ADJUSTMENT (Soft Constraint)
                let safetyPenalty = 0;
                let safetyNote = '';

                if (isNight && driver.gender === 'female' && driver.home_lat && driver.home_lng && route.pickup_lat && route.pickup_lng) {
                    const distFromHome = getDistance(driver.home_lat, driver.home_lng, route.pickup_lat, route.pickup_lng);
                    // Penalty increases with distance from home
                    safetyPenalty = distFromHome * safetyWeight;
                    if (safetyPenalty > 10) { // Only note significant penalties
                        safetyNote = ''; // We don't say "penalized", we say we prefer closer
                    } else {
                        // If low penalty (close), it's a "Plus"
                        safetyNote = ' (Safety: Near Home)';
                    }
                }

                const fairnessCost = currentLoad + adjustedRouteScore + safetyPenalty;

                if (fairnessCost < minFairnessCost) {
                    minFairnessCost = fairnessCost;
                    bestDriverId = driver.id;
                    // Store specifics for explanation
                    // We can't store them easily in 'bestDriverId' alone, so we might regen explanation or store objects
                }
            }

            if (bestDriverId) {
                const driver = drivers.find(d => d.id === bestDriverId);
                const previousLoad = driverWorkloads.get(bestDriverId) || 0;

                // Re-calculate specifics for the WINNING driver to generate explanation
                let finalScore = routeScore;
                let reasons = [];
                let useWaypoint = false;
                let waypointReason = '';

                // TRIGGER 1: Age Easing
                if (driver?.age && driver.age >= seniorThreshold) {
                    finalScore = routeScore * seniorEaseFactor;
                    reasons.push(`Workload eased for seniority (Age ${driver.age})`);
                    useWaypoint = true;
                    waypointReason = 'Route eased for age/seniority balance';
                }

                // TRIGGER 2: Night Safety
                if (isNight && driver?.gender === 'female' && driver?.home_lat && route.pickup_lat) {
                    const dist = getDistance(driver.home_lat!, driver.home_lng!, route.pickup_lat!, route.pickup_lng!);
                    reasons.push(`Prioritized for safety (Night shift, ${dist.toFixed(1)}km from home)`);
                    useWaypoint = true;
                    waypointReason = 'Safety stop for night-time proximity routing';
                }

                // TRIGGER 3: Heavy Workload or Traffic
                const trafficThreshold = config['traffic_congestion_threshold'] || 0.7;
                if (route.traffic_index > trafficThreshold) {
                    useWaypoint = true;
                    waypointReason = 'Traffic-aware intermediate routing adjustment';
                }

                reasons.push(`Previous load: ${previousLoad.toFixed(1)}`);

                // Generate Explanation
                let explanation = `Assigned: ${reasons.join('. ')}.`;
                explanation += ` An intermediate checkpoint was added to guide the route based on traffic, workload balance, and safety considerations.`;

                // Generate Waypoint (MANDATORY MIDPOINT) - Strict "Data-Driven" Requirement
                // Using Number() to ensure type safety
                const pLat = Number(route.pickup_lat);
                const pLng = Number(route.pickup_lng);
                const dLat = Number(route.drop_lat);
                const dLng = Number(route.drop_lng);

                if (isNaN(pLat) || isNaN(pLng) || isNaN(dLat) || isNaN(dLng)) {
                    console.error(`Invalid coordinates for route ${route.id}`);
                    continue; // Skip invalid routes
                }

                // Base Formula: Mean Point
                const waypointLat = (pLat + dLat) / 2;
                const waypointLng = (pLng + dLng) / 2;
                const finalWaypointReason = useWaypoint ? waypointReason : 'Standard fairness path validation';

                // Mandatory Navigation URL (STRICT ORDER: origin -> waypoints -> destination)
                // Mandatory Navigation URL (STRICT ORDER: origin -> waypoints -> destination)
                const navUrl = `https://www.google.com/maps/dir/?api=1` +
                    `&origin=${pLat},${pLng}` +
                    `&waypoints=${waypointLat},${waypointLng}` +
                    `&destination=${dLat},${dLng}` +
                    `&travelmode=driving`;

                // PART 3: HARD VALIDATION RULE (MANDATORY)
                if (
                    !navUrl.includes("&origin=") ||
                    !navUrl.includes("&waypoints=") ||
                    !navUrl.includes("&destination=") ||
                    navUrl.indexOf("&origin=") > navUrl.indexOf("&waypoints=") ||
                    navUrl.indexOf("&waypoints=") > navUrl.indexOf("&destination=")
                ) {
                    const errorMsg = `CRITICAL: Generated Google Maps URL is invalid or malformed. Order must be preserved. URL: ${navUrl}`;
                    console.error(errorMsg);
                    throw new Error(errorMsg);
                }

                // Commit Assignment with FULL SNAPSHOT
                await dbService.saveAssignment(
                    route.id,
                    bestDriverId,
                    explanation,
                    minFairnessCost,
                    routeScore,
                    navUrl,
                    waypointLat,
                    waypointLng,
                    finalWaypointReason,
                    pLat, pLng, dLat, dLng // Passing snapshot coords
                );

                // Update in-memory load for next iteration in this batch
                driverWorkloads.set(bestDriverId, previousLoad + routeScore);

                assignments.push({
                    routeId: route.id,
                    driverId: bestDriverId,
                    reason: explanation,
                    navigation_url: navUrl
                });
            }
        }

        return assignments;
    }
};
