import { createClient } from '@supabase/supabase-js'

// You must add these environment variables to your .env.local file
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

// Determine if we should mock the client if env vars are missing (for build/dev setup)
const isConfigured = !!supabaseUrl && !!supabaseAnonKey;

export const supabase = isConfigured 
  ? createClient(supabaseUrl, supabaseAnonKey)
  : ({} as ReturnType<typeof createClient>); // Fallback to avoid crashes during initial dev before variables are set

// TypeScript types matching our schema
export type TokenStatus = 'waiting' | 'in-consultation' | 'on-hold' | 'completed'
export type DoctorStatus = 'active' | 'in-surgery' | 'on-break'

export const SPECIALIZATIONS = [
  'General Medicine',
  'Cardiology',
  'Pediatrics',
  'Orthopedics',
  'Neurology',
  'Dermatology',
  'Emergency Medicine'
] as const

export type Specialization = typeof SPECIALIZATIONS[number]

export interface Doctor {
  id: string;
  doctor_name: string;
  specialization: string;
  status: DoctorStatus;
  created_at: string;
  updated_at?: string;
}

export interface Token {
  id: string;
  patient_name: string;
  patient_age?: number;
  phone_number?: string;
  disease_symptoms?: string;
  specialization: string;
  assigned_doctor_id?: string;
  token_number: number;
  status: TokenStatus;
  is_emergency: boolean;
  created_at: string;
  started_at?: string;
  ended_at?: string;
}

export interface ClinicSettings {
  id: number;
  avg_consultation_time: number;
  updated_at: string;
}
