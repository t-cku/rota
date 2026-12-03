import type { Member } from './api'
import { initial, memberColour } from './members'

/** A roommate's colour dot with their initial (colour is never the only signal). */
export function MemberDot({ members, memberId, size = 20 }: { members: Member[]; memberId: number; size?: number }) {
  const index = members.findIndex((m) => m.id === memberId)
  const member = members[index]
  const colour = memberColour(Math.max(0, index))
  return (
    <span
      className="dot"
      aria-hidden="true"
      style={{ background: colour.fill, color: colour.text, width: size, height: size, fontSize: size <= 20 ? 10 : 11 }}
    >
      {initial(member?.name ?? '?')}
    </span>
  )
}
