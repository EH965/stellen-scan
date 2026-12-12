import 'server-only';

/**
 * Startet den Startscan sofort über GitHub Actions (Workflow "start-scan.yml").
 * Ohne Token bleibt der Scan in der Warteschlange; der nächste geplante Lauf übernimmt ihn.
 */
export async function dispatchStartScan(scanId: string) {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) {
    console.error('Startscan nicht angestoßen: GITHUB_DISPATCH_TOKEN oder GITHUB_REPOSITORY fehlt');
    return false;
  }
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/start-scan.yml/dispatches`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      body: JSON.stringify({ ref: 'main', inputs: { scan_id: scanId } }),
    });
    // Ohne Meldung fällt ein falscher Token nicht auf: der Scan wartet dann bis zum nächsten geplanten Lauf
    if (!res.ok) console.error(`Startscan nicht angestoßen: GitHub ${res.status} ${(await res.text()).slice(0, 200)}`);
    return res.ok;
  } catch (err) {
    console.error('Startscan nicht angestoßen', err);
    return false;
  }
}
