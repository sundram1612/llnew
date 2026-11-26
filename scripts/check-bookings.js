// Use psql directly to check DB state
// Run: psql -h localhost -U postgres -d library_db -c "SELECT reference, starts_at, ends_at, status FROM bookings WHERE status IN ('CONFIRMED','CHECKED_IN') LIMIT 10;"
