/** Two letters for the square marks: "Acme Logística" → "AL", "logsync" → "LO". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return (parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : name.trim().slice(0, 2)).toUpperCase()
}
