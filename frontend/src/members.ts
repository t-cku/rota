// One colour per roommate, by their position in the household.
// Each pair is [fill, text on that fill]; all pass 4.5:1 contrast, and they
// differ in lightness as well as hue. Initials are always shown too.
const PALETTE: [string, string][] = [
  ['#2456C9', '#FFFFFF'], // blue
  ['#E8952B', '#15171C'], // orange
  ['#0F7A66', '#FFFFFF'], // teal
  ['#7A3E9D', '#FFFFFF'], // plum
  ['#5E6B1E', '#FFFFFF'], // olive
  ['#B03A78', '#FFFFFF'], // magenta
]

export function memberColour(index: number): { fill: string; text: string } {
  const [fill, text] = PALETTE[index % PALETTE.length]
  return { fill, text }
}

export function initial(name: string): string {
  return name.trim().charAt(0).toUpperCase() || '?'
}

/** A short line code for a chore, like a train line: "Bins" -> "BI". */
export function choreCode(name: string): string {
  return name.trim().slice(0, 2).toUpperCase() || '··'
}
