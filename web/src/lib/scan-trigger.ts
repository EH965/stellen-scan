import 'server-only';

/**
 * Startet den Startscan sofort über GitHub Actions (Workflow "start-scan.yml").
 * Ohne Token bleibt der Scan in der Warteschlange; der nächste geplante Lauf übernimmt ihn.
 */
export async function dispatchStartScan(scanId: string) {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) return false;
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/start-scan.yml/dispatches`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      body: JSON.stringify({ ref: 'main', inputs: { scan_id: scanId } }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
