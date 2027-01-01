import type { Opportunity } from '../../data/types'

export function organizerDisplayName(organizerId: string, sourceName?: string): string | null {
  const name = sourceName?.trim()
  if (!name || name === organizerId) return null
  return organizerId === 'aceutsc' ? 'ACE UTSC (formerly DECA UTSC)' : name
}

export function organizerSearchName(id: string, name: string): string {
  const display = organizerDisplayName(id, name)
  return display && display !== name ? name + ' ' + display : name
}

const repeatedEligibilityIntroductions = new Map([
  ['club_cbdd3ef7e897cc2d', 'To take part, you must attend one preparation session beforehand:'],
  ['club_47bb83688489ceac', 'To be eligible to participate, you must attend one of the following orientation sessions:'],
])

/** These two In The Field records repeat the condition before listing the sessions. */
export function opportunityEligibilityNote(item: Pick<Opportunity, 'opportunity_id' | 'eligibility_note'>): string | null {
  const note = item.eligibility_note
  const repeated = repeatedEligibilityIntroductions.get(item.opportunity_id)
  if (!note || !repeated) return note
  const nextLine = note.indexOf('\n')
  if (nextLine === -1 || note.slice(0, nextLine).trimEnd() !== repeated) return note
  const sessions = note.slice(nextLine + 1)
  return sessions.startsWith('Open to students who first attend one preparation session:') ? sessions : note
}
