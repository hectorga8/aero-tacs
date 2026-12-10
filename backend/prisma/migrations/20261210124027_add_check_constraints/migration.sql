-- Restricciones CHECK de rangos de dominio (CLAUDE.md §4)
ALTER TABLE "aircraft_components" ADD CONSTRAINT "aircraft_components_fatigue_percentage_check" CHECK ("fatigue_percentage" >= 0 AND "fatigue_percentage" <= 100);
ALTER TABLE "fatigue_events" ADD CONSTRAINT "fatigue_events_fatigue_after_check" CHECK ("fatigue_after" >= 0 AND "fatigue_after" <= 100);
ALTER TABLE "maintenance_actions" ADD CONSTRAINT "maintenance_actions_fatigue_before_check" CHECK ("fatigue_before" >= 0 AND "fatigue_before" <= 100);
ALTER TABLE "mission_logs" ADD CONSTRAINT "mission_logs_landings_check" CHECK ("landings" >= 0);
ALTER TABLE "mission_logs" ADD CONSTRAINT "mission_logs_flight_hours_check" CHECK ("flight_hours" > 0);
