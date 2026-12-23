/** One gated call, as the combat log keeps it. */
export type CouncilEntry = {
  /** A member's id, or `gollum`. */
  who: string
  outcome: 'approved' | 'refused' | 'blocked' | 'allowed' | 'shadow' | 'leeroy'
  label: string
  reason: string
}

export type CouncilState = {
  /** Leeroy mode: council-tier calls run unreviewed. */
  isLeeroy: boolean
  /** The last message from the person, or from the host of a headless run, which the reviewer judges a call against. */
  prompt: string
  /** Refusals per call since the person's last message. */
  wipes: Record<string, number>
  /** Calls the person allowed once. A message from them ages a grant, and the next one ends it. */
  once: { key: string; isAged: boolean }[]
  /** Rule ids the person allowed for the session. */
  greed: string[]
  /** The last refused call: what `/council allow` lets through. No key: a block rule or Gollum refused it, so nothing does. */
  refused?: { key?: string; label: string }
  log: CouncilEntry[]
  /** Per member. `shadow` is what shadow mode let run and the council would have stopped. */
  meter: Record<string, { approved: number; refused: number; shadow: number }>
  tokens: number
}

declare module 'claude-code' {
  interface PluginState {
    'council-of-elrond': { session: Shaped<CouncilState> }
  }
}
