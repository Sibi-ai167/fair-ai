import { supabase } from '../config/supabase';
import { Driver, Route, SystemConfig, WorkloadHistory } from '../types';

// MOCK DATA STORE (For when DB is not connected)
const mockDrivers: Driver[] = [
    { id: 'd1', name: 'Alex Driver', city: 'Metro', status: 'active', created_at: new Date().toISOString() },
    { id: 'd2', name: 'Sam Rider', city: 'Metro', status: 'active', created_at: new Date().toISOString() },
    { id: 'd3', name: 'Jordan Courier', city: 'Metro', status: 'active', created_at: new Date().toISOString() },
];

const mockRoutes: Route[] = [
    { id: 'r1', total_packages: 10, estimated_time_min: 60, distance_km: 15, traffic_index: 0.1, weather_severity: 0, status: 'unassigned', pickup_lat: 13.0827, pickup_lng: 80.2707, drop_lat: 13.1, drop_lng: 80.3, created_at: new Date().toISOString() },
    { id: 'r2', total_packages: 50, estimated_time_min: 240, distance_km: 80, traffic_index: 0.9, weather_severity: 0.5, status: 'unassigned', pickup_lat: 11.0168, pickup_lng: 76.9558, drop_lat: 11.1, drop_lng: 77.0, created_at: new Date().toISOString() },
    { id: 'r3', total_packages: 30, estimated_time_min: 120, distance_km: 40, traffic_index: 0.5, weather_severity: 0.2, status: 'unassigned', pickup_lat: 9.9252, pickup_lng: 78.1198, drop_lat: 9.95, drop_lng: 78.15, created_at: new Date().toISOString() },
];

let mockAssignments: any[] = [];
let mockHistory: WorkloadHistory[] = [
    { id: 'h1', driver_id: 'd1', workload_score: 500, route_date: new Date().toISOString(), created_at: new Date().toISOString() }, // overworked
    { id: 'h2', driver_id: 'd2', workload_score: 100, route_date: new Date().toISOString(), created_at: new Date().toISOString() }, // underworked
];

const mockConfig: SystemConfig[] = [
    { key: 'weight_packages', value_num: 1 },
    { key: 'weight_time', value_num: 0.5 },
    { key: 'weight_traffic', value_num: 50 },
    { key: 'weight_weather', value_num: 50 },
    { key: 'history_days', value_num: 7 },
];

export const dbService = {
    async getDrivers(): Promise<Driver[]> {
        if (supabase) {
            const { data, error } = await supabase.from('delivery_partners').select('*').eq('status', 'active');
            if (error) throw error;
            return data as Driver[];
        }
        return mockDrivers;
    },

    async getUnassignedRoutes(): Promise<Route[]> {
        if (supabase) {
            const { data, error } = await supabase.from('routes').select('*').eq('status', 'unassigned');
            if (error) throw error;
            return data as Route[];
        }
        return mockRoutes.filter(r => r.status === 'unassigned');
    },

    async getSystemConfig(): Promise<Record<string, number>> {
        let configs: SystemConfig[] = [];
        if (supabase) {
            const { data, error } = await supabase.from('system_config').select('*');
            if (!error && data) configs = data;
        } else {
            configs = mockConfig;
        }

        const configMap: Record<string, number> = {};
        configs.forEach(c => {
            if (c.value_num !== undefined) configMap[c.key] = c.value_num;
        });
        return configMap;
    },

    async getDriverWorkloadHistory(driverId: string, days: number): Promise<number> {
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);

        if (supabase) {
            const { data, error } = await supabase
                .from('driver_workload_history')
                .select('workload_score')
                .eq('driver_id', driverId)
                .gte('route_date', startDate.toISOString());

            if (error) throw error;
            return data.reduce((sum, item) => sum + item.workload_score, 0);
        }

        return mockHistory
            .filter(h => h.driver_id === driverId) // In real app check date too
            .reduce((sum, h) => sum + h.workload_score, 0);
    },

    async getDriverWorkloadsBatch(driverIds: string[], days: number): Promise<Map<string, number>> {
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);

        if (supabase) {
            const { data, error } = await supabase
                .from('driver_workload_history')
                .select('driver_id, workload_score')
                .in('driver_id', driverIds)
                .gte('route_date', startDate.toISOString());

            if (error) throw error;

            const workloadMap = new Map<string, number>();
            // Initialize with 0
            driverIds.forEach(id => workloadMap.set(id, 0));

            if (data) {
                data.forEach((item: any) => {
                    const current = workloadMap.get(item.driver_id) || 0;
                    workloadMap.set(item.driver_id, current + item.workload_score);
                });
            }
            return workloadMap;
        }

        // Mock fallback
        const workloadMap = new Map<string, number>();
        driverIds.forEach(id => {
            const load = mockHistory
                .filter(h => h.driver_id === id)
                .reduce((sum, h) => sum + h.workload_score, 0);
            workloadMap.set(id, load);
        });
        return workloadMap;
    },

    async saveAssignment(
        routeId: string,
        driverId: string,
        reason: string,
        cost: number,
        score: number,
        navUrl: string,
        wpLat?: number | null,
        wpLng?: number | null,
        wpReason?: string,
        pLat?: number,
        pLng?: number,
        dLat?: number,
        dLng?: number
    ) {
        if (supabase) {
            await supabase.from('route_assignments').insert({
                route_id: routeId,
                driver_id: driverId,
                assignment_reason: reason,
                fairness_cost_at_time: cost,
                navigation_url: navUrl,
                waypoint_lat: wpLat,
                waypoint_lng: wpLng,
                waypoint_reason: wpReason,
                pickup_lat: pLat,
                pickup_lng: pLng,
                drop_lat: dLat,
                drop_lng: dLng
            });
            await supabase.from('routes').update({ status: 'assigned' }).eq('id', routeId);
            await supabase.from('driver_workload_history').insert({
                driver_id: driverId,
                workload_score: score,
                route_date: new Date().toISOString()
            });
        } else {
            mockAssignments.push({ route_id: routeId, driver_id: driverId, assignment_reason: reason, navigation_url: navUrl });
            const route = mockRoutes.find(r => r.id === routeId);
            if (route) route.status = 'assigned';
            mockHistory.push({ id: 'new', driver_id: driverId, workload_score: score, route_date: new Date().toISOString(), created_at: new Date().toISOString() });
            console.log(`[MOCK DB] Assigned Route ${routeId} to Driver ${driverId} (Waypoint: ${wpLat ? 'Yes' : 'No'})`);
        }
    },

    async getRecentAssignments() {
        if (supabase) {
            const { data, error } = await supabase
                .from('route_assignments')
                .select(`
                    *,
                    routes (*),
                    delivery_partners (name)
                `)
                .order('assigned_at', { ascending: false })
                .limit(10);
            if (error) throw error;
            return data;
        }
        return mockAssignments.map(a => ({
            ...a,
            delivery_partners: mockDrivers.find(d => d.id === a.driver_id),
            routes: mockRoutes.find(r => r.id === a.route_id)
        }));
    }
};
