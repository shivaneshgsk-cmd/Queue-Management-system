
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Table: profiles
CREATE TABLE profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  role TEXT CHECK (role IN ('receptionist', 'doctor')) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Table: doctors
CREATE TABLE doctors (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  doctor_name TEXT NOT NULL,
  specialization TEXT NOT NULL,
  status TEXT CHECK (status IN ('active', 'in-surgery', 'on-break')) DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (doctor_name, specialization)
);

-- Table: tokens
CREATE TABLE tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  patient_name TEXT NOT NULL,
  patient_age INTEGER CHECK (patient_age IS NULL OR (patient_age >= 0 AND patient_age <= 130)),
  phone_number TEXT,
  disease_symptoms TEXT,
  specialization TEXT NOT NULL DEFAULT 'General Medicine',
  assigned_doctor_id UUID REFERENCES doctors(id) ON DELETE SET NULL,
  token_number SERIAL,
  status TEXT CHECK (status IN ('waiting', 'in-consultation', 'on-hold', 'completed')) DEFAULT 'waiting',
  is_emergency BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ
);

-- Table: clinic_settings
CREATE TABLE clinic_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  avg_consultation_time INTEGER DEFAULT 10,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Initialize clinic_settings with a default row
INSERT INTO clinic_settings (id, avg_consultation_time) VALUES (1, 10) ON CONFLICT (id) DO NOTHING;

-- RLS Policies
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinic_settings ENABLE ROW LEVEL SECURITY;

-- Profiles: Authenticated users can read all profiles, but only the specific user can update theirs.
CREATE POLICY "Allow authenticated read access to profiles" ON profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Allow users to update their own profile" ON profiles FOR UPDATE TO authenticated USING (auth.uid() = id);

-- Doctors:
-- Public policies keep the prototype usable without Auth UI.
CREATE POLICY "Allow public read access to doctors" ON doctors FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Allow public insert doctors" ON doctors FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Allow public update doctors" ON doctors FOR UPDATE TO anon, authenticated USING (true);

-- Tokens: 
-- Anyone can read tokens (for waiting room screen)
CREATE POLICY "Allow public read access to tokens" ON tokens FOR SELECT TO anon, authenticated USING (true);
-- Allow public insert/update for testing without Auth UI
CREATE POLICY "Allow public insert tokens" ON tokens FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Allow public update tokens" ON tokens FOR UPDATE TO anon, authenticated USING (true);

-- Clinic Settings:
-- Anyone can read settings
CREATE POLICY "Allow public read access to settings" ON clinic_settings FOR SELECT TO anon, authenticated USING (true);
-- Allow public update for testing
CREATE POLICY "Allow public update settings" ON clinic_settings FOR UPDATE TO anon, authenticated USING (true);

-- Function: Call Next Patient (Doctor action)
-- Pulls the highest-priority token for the selected doctor/specialization.
CREATE OR REPLACE FUNCTION call_next_patient(p_doctor_id UUID, p_specialization TEXT)
RETURNS TABLE (
  id UUID,
  patient_name TEXT,
  patient_age INTEGER,
  phone_number TEXT,
  disease_symptoms TEXT,
  specialization TEXT,
  assigned_doctor_id UUID,
  token_number INTEGER,
  status TEXT,
  is_emergency BOOLEAN
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  next_token_id UUID;
BEGIN
  -- Find the next waiting patient
  SELECT t.id INTO next_token_id
  FROM tokens t
  WHERE t.status = 'waiting'
    AND t.specialization = p_specialization
    AND (t.assigned_doctor_id IS NULL OR t.assigned_doctor_id = p_doctor_id)
  ORDER BY t.is_emergency DESC, t.token_number ASC
  LIMIT 1;

  IF next_token_id IS NOT NULL THEN
    -- Keep one active consultation per doctor.
    UPDATE tokens t2
    SET status = 'on-hold'
    WHERE t2.status = 'in-consultation'
      AND t2.assigned_doctor_id = p_doctor_id;

    -- Set the new patient as in-consultation
    UPDATE tokens t3
    SET status = 'in-consultation',
        assigned_doctor_id = p_doctor_id,
        started_at = now()
    WHERE t3.id = next_token_id;
  END IF;

  -- Return the selected token (if any)
  RETURN QUERY SELECT t4.id, t4.patient_name, t4.patient_age, t4.phone_number, t4.disease_symptoms, t4.specialization, t4.assigned_doctor_id, t4.token_number, t4.status, t4.is_emergency
               FROM tokens t4 WHERE t4.id = next_token_id;
END;
$$;

-- Enable Realtime Sync
-- Turn on replication for the required tables
alter publication supabase_realtime add table doctors;
alter publication supabase_realtime add table tokens;
alter publication supabase_realtime add table clinic_settings;
