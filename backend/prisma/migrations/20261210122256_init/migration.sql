-- CreateEnum
CREATE TYPE "Role" AS ENUM ('PILOT', 'MECHANIC');

-- CreateEnum
CREATE TYPE "AircraftStatus" AS ENUM ('OPERATIONAL', 'MAINTENANCE', 'GROUNDED');

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "service_number" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "unit" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "air_bases" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "icao_code" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "air_bases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aircrafts" (
    "id" SERIAL NOT NULL,
    "tail_number" TEXT NOT NULL,
    "model_name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "home_base_id" INTEGER NOT NULL,
    "model_file" TEXT NOT NULL,
    "total_flight_hours" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "status" "AircraftStatus" NOT NULL DEFAULT 'OPERATIONAL',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "aircrafts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fatigue_profiles" (
    "id" SERIAL NOT NULL,
    "component_type" TEXT NOT NULL,
    "k" DOUBLE PRECISION NOT NULL,
    "w_g" DOUBLE PRECISION NOT NULL,
    "w_temp" DOUBLE PRECISION NOT NULL,
    "w_base" DOUBLE PRECISION NOT NULL,
    "m_g" DOUBLE PRECISION NOT NULL,
    "p_temp" DOUBLE PRECISION NOT NULL,
    "driver_landings" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "fatigue_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aircraft_components" (
    "id" SERIAL NOT NULL,
    "aircraft_id" INTEGER NOT NULL,
    "profile_id" INTEGER NOT NULL,
    "mesh_node_name" TEXT NOT NULL,
    "component_name" TEXT NOT NULL,
    "fatigue_percentage" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "last_inspection_date" TIMESTAMP(3),

    CONSTRAINT "aircraft_components_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mission_logs" (
    "id" SERIAL NOT NULL,
    "aircraft_id" INTEGER NOT NULL,
    "pilot_id" INTEGER NOT NULL,
    "base_id" INTEGER NOT NULL,
    "max_g_force" DECIMAL(4,2) NOT NULL,
    "max_engine_temp" DECIMAL(6,2) NOT NULL,
    "flight_hours" DECIMAL(5,2) NOT NULL,
    "landings" INTEGER NOT NULL DEFAULT 1,
    "weather_severity_index" DECIMAL(4,2) NOT NULL DEFAULT 1.0,
    "weather_available" BOOLEAN NOT NULL,
    "weather_snapshot" JSONB,
    "mission_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mission_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fatigue_events" (
    "id" SERIAL NOT NULL,
    "mission_id" INTEGER NOT NULL,
    "component_id" INTEGER NOT NULL,
    "delta" DECIMAL(6,3) NOT NULL,
    "fatigue_after" DECIMAL(5,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fatigue_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_actions" (
    "id" SERIAL NOT NULL,
    "component_id" INTEGER NOT NULL,
    "mechanic_id" INTEGER NOT NULL,
    "fatigue_before" DECIMAL(5,2) NOT NULL,
    "notes" TEXT,
    "performed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_actions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_service_number_key" ON "users"("service_number");

-- CreateIndex
CREATE UNIQUE INDEX "air_bases_icao_code_key" ON "air_bases"("icao_code");

-- CreateIndex
CREATE UNIQUE INDEX "aircrafts_tail_number_key" ON "aircrafts"("tail_number");

-- CreateIndex
CREATE INDEX "aircrafts_home_base_id_idx" ON "aircrafts"("home_base_id");

-- CreateIndex
CREATE UNIQUE INDEX "fatigue_profiles_component_type_key" ON "fatigue_profiles"("component_type");

-- CreateIndex
CREATE INDEX "aircraft_components_aircraft_id_idx" ON "aircraft_components"("aircraft_id");

-- CreateIndex
CREATE INDEX "aircraft_components_profile_id_idx" ON "aircraft_components"("profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "aircraft_components_aircraft_id_mesh_node_name_key" ON "aircraft_components"("aircraft_id", "mesh_node_name");

-- CreateIndex
CREATE INDEX "mission_logs_aircraft_id_idx" ON "mission_logs"("aircraft_id");

-- CreateIndex
CREATE INDEX "mission_logs_pilot_id_idx" ON "mission_logs"("pilot_id");

-- CreateIndex
CREATE INDEX "mission_logs_base_id_idx" ON "mission_logs"("base_id");

-- CreateIndex
CREATE INDEX "fatigue_events_mission_id_idx" ON "fatigue_events"("mission_id");

-- CreateIndex
CREATE INDEX "fatigue_events_component_id_idx" ON "fatigue_events"("component_id");

-- CreateIndex
CREATE INDEX "maintenance_actions_component_id_idx" ON "maintenance_actions"("component_id");

-- CreateIndex
CREATE INDEX "maintenance_actions_mechanic_id_idx" ON "maintenance_actions"("mechanic_id");

-- AddForeignKey
ALTER TABLE "aircrafts" ADD CONSTRAINT "aircrafts_home_base_id_fkey" FOREIGN KEY ("home_base_id") REFERENCES "air_bases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aircraft_components" ADD CONSTRAINT "aircraft_components_aircraft_id_fkey" FOREIGN KEY ("aircraft_id") REFERENCES "aircrafts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aircraft_components" ADD CONSTRAINT "aircraft_components_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "fatigue_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mission_logs" ADD CONSTRAINT "mission_logs_aircraft_id_fkey" FOREIGN KEY ("aircraft_id") REFERENCES "aircrafts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mission_logs" ADD CONSTRAINT "mission_logs_pilot_id_fkey" FOREIGN KEY ("pilot_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mission_logs" ADD CONSTRAINT "mission_logs_base_id_fkey" FOREIGN KEY ("base_id") REFERENCES "air_bases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fatigue_events" ADD CONSTRAINT "fatigue_events_mission_id_fkey" FOREIGN KEY ("mission_id") REFERENCES "mission_logs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fatigue_events" ADD CONSTRAINT "fatigue_events_component_id_fkey" FOREIGN KEY ("component_id") REFERENCES "aircraft_components"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_actions" ADD CONSTRAINT "maintenance_actions_component_id_fkey" FOREIGN KEY ("component_id") REFERENCES "aircraft_components"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_actions" ADD CONSTRAINT "maintenance_actions_mechanic_id_fkey" FOREIGN KEY ("mechanic_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "aircraft_components" ADD CONSTRAINT "chk_aircraft_components_fatigue_range" CHECK ("fatigue_percentage" >= 0 AND "fatigue_percentage" <= 100);
ALTER TABLE "mission_logs" ADD CONSTRAINT "chk_mission_logs_landings_non_negative" CHECK ("landings" >= 0);
ALTER TABLE "mission_logs" ADD CONSTRAINT "chk_mission_logs_flight_hours_positive" CHECK ("flight_hours" > 0);