import { supabase } from './supabase'

// The fields every entry/action row has for edit tracking. updated_by/updated_at stay null
// until the record is edited; entered_by is always the original author.
interface Tracked {
  id: number
  student_id: number
  date: string
  entered_by: number
  created_at: string
  updated_by: number | null
  updated_at: string | null
}

export interface EntryRecord extends Tracked {
  assignment: string
  notes: string | null
  submission_link: string
  resolved: boolean
}

export interface ActionRecord extends Tracked {
  description: string
  action_type?: string
}

// One row of entry_history / action_history: the version an edit replaced, who wrote it and when,
// and who replaced it and when.
export interface EditRow {
  id: number
  entry_id?: number
  action_id?: number
  student_id: number
  date: string
  assignment?: string
  notes?: string | null
  submission_link?: string
  resolved?: boolean
  description?: string
  written_by: number
  written_at: string
  changed_by: number
  changed_at: string
}

// Newest edit first. Goes through read_entry_history / read_action_history.
export async function loadEditHistory(kind: 'entry' | 'action', id: number): Promise<EditRow[]> {
  const { data, error } = await supabase.rpc(
    kind === 'entry' ? 'read_entry_history' : 'read_action_history',
    kind === 'entry' ? { p_entry_id: id } : { p_action_id: id },
  )
  if (error) throw new Error(error.message)
  return (data ?? []) as EditRow[]
}
