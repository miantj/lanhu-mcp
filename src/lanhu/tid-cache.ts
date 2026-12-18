/** In-process pid → tid cache for share links that omit team_id. */

const teamIdByProjectId = new Map<string, string>();

export function rememberTeamId(projectId: string, teamId: string): void {
  const pid = projectId.trim();
  const tid = teamId.trim();
  if (pid && tid) {
    teamIdByProjectId.set(pid, tid);
  }
}

export function lookupTeamId(projectId: string): string | undefined {
  return teamIdByProjectId.get(projectId.trim());
}

/** Test helper */
export function clearTeamIdCache(): void {
  teamIdByProjectId.clear();
}
