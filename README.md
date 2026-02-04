# Fair Dispatch System (Fair AI)

A human-centric, AI-powered dispatch system designed to assign delivery routes fairly to drivers, considering workload, fatigue, and traffic conditions.

## Project Structure

- **`fair-dispatch-backend/`**: Node.js/Express backend handling logic, database connections (Supabase), and fairness algorithms.
- **`fair-dispatch-ui/`**: Static HTML/JS frontend for the Dispatch Console.

## Prerequisites

- Node.js (v16+)
- npm
- Supabase Account (for PostgreSQL database)

## Setup Instructions

### 1. Database Setup (Supabase)

1.  Create a new Supabase project.
2.  Go to the SQL Editor and run the scripts in `fair-dispatch-backend/` in the following order:
    -   `schema.sql` (Creates tables)
    -   `db/seed/fairness_seed_tn_large.sql` (Seeds initial data)
    -   `fix_navigation_urls.sql` (Fixes legacy data issues)

### 2. Backend Setup

1.  Navigate to the backend directory:
    ```bash
    cd fair-dispatch-backend
    ```
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Configure Environment Variables:
    -   Create a `.env` file in `fair-dispatch-backend/`.
    -   Add your Supabase credentials:
        ```env
        SUPABASE_URL=your_supabase_project_url
        SUPABASE_KEY=your_supabase_anon_key
        PORT=3000
        ```
4.  Start the server:
    ```bash
    npm run dev
    ```
    The server works at `http://localhost:3000`.

### 3. Frontend Setup

1.  Navigate to the UI directory:
    ```bash
    cd fair-dispatch-ui
    ```
2.  Open `login.html` in your browser.
    -   **Login**: Use the admin console. (No strict auth implemented for demo).

## Features

-   **Fairness Algorithm**: Balances workload across drivers using a rolling 7-day history.
-   **Fatigue Management**: Prevents assigning long routes to overworked drivers.
-   **Google Maps Integration**: Generates optimized navigation links (`Origin -> Waypoint -> Destination`).
-   **Live Dashboard**: Real-time view of active drivers and unassigned routes.

## API Endpoints

-   `GET /drivers`: List all active drivers with workload scores.
-   `GET /routes/unassigned`: List routes waiting for assignment.
-   `POST /assignments/run`: Trigger the fairness assignment algorithm.
-   `GET /assignments/latest`: View recent dispatch actions.

## Troubleshooting

-   **"Loading..." Hang**: Ensure backend is running. Restart with `npm run dev` if stuck.
-   **Database Connection**: Check `.env` file for correct Supabase URL/Key.
