import { getSupabase } from '../../lib/supabase'
import { parseCloudEvents, type EventStore } from './accountEventStore'

export const cloudEventStore: EventStore = async (owner, patch) => {
  const client = getSupabase()
  if (!client) throw new Error('Account synchronization unavailable')
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12000)
  try {
    const { data, error } = await client.rpc('sync_event_notice_state', {
      p_expected_user: owner, p_filter: patch.filter ?? null, p_notify: patch.notify ?? null,
      p_seen: patch.seen ?? [], p_initialize_only: patch.initializeOnly ?? false,
    }).abortSignal(controller.signal)
    if (error) throw new Error('Could not synchronize event settings')
    return parseCloudEvents(data)
  } finally { clearTimeout(timeout) }
}
