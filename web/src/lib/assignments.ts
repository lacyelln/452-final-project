import { readAll } from './readAll'
import { supabase } from './supabase'

// One row of the assignment table: an assignment an AI entry can be about.
export interface Assignment {
  id: number
  name: string
}

// Every assignment, in the order they were imported (read_assignments).
export function loadAssignments(): Promise<Assignment[]> {
  return readAll<Assignment>((from, to) => supabase.rpc('read_assignments').range(from, to))
}
