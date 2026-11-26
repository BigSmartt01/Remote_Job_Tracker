// Build script: holds the Code-node JS payloads for the 16-node Phase 1 workflow.
// Split into parts: part1 = Read Config + Extract Post Links + Filter New Posts
// part2 = Parse Positions
// part3 = Aggregate Stats + Update Settings + Log Complete
// The SDK assembly is produced from these by build_sdk.ts output generation in the
// validate step; this file exists so the payloads are versioned outside tool calls.

const READ_CONFIG_JS = `
const items = $input.all();
let settings = {};
try { settings = JSON.parse(items[0].json.settings || '{}'); } catch(e) { settings = {}; }
// Fallback: settings may arrive as separate rows from Google Sheets read; map key->value if needed.
if (!Object.keys(settings).length) {
  for (const it of items) {
    const j = it.json;
    if (j.key && j.value !== undefined) settings[j.key] = String(j.value);
  }
}
const s = (k, d) => (settings[k] !== undefined && settings[k] !== '' ? String(settings[k]) : d);
const sourceUrl = s('source_url', 'https://www.jobsregion.com/category/job/remote-job/');
const maxFirst = parseInt(s('max_pages_first_run', '10'), 10);
const maxDaily = parseInt(s('max_pages_daily_run', '2'), 10);
const firstCap = isNaN(maxFirst) ? 10 : maxFirst;
const dailyCap = isNaN(maxDaily) ? 2 : Math.min(maxDaily, firstCap);
const backlogComplete = s('backlog_complete', 'false');
const httpTimeout = parseInt(s('http_timeout_s', '30'), 10);
const maxRetries = parseInt(s('max_retries', '3'), 10);
const ua = s('user_agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36');
const existingRaw = s('existing_post_urls_csv', '');
const existingUrls = new Set(existingRaw.split('\\n').map(v => v.trim()).filter(Boolean));
const isFirstRun = existingUrls.size === 0 || backlogComplete !== 'true';
const cap = isFirstRun ? firstCap : dailyCap;
const base = sourceUrl.replace(/\\/+$/, '');
const urls = [];
for (let n = 1; n <= cap; n++) {
  urls.push(n === 1 ? base + '/' : base + '/page/' + n + '/');
}
return urls.map(url => ({ json: {
  page_url: url,
  is_first_run: isFirstRun,
  cap,
  source_url: sourceUrl,
  http_timeout_s: isNaN(httpTimeout) ? 30 : httpTimeout,
  max_retries: isNaN(maxRetries) ? 3 : maxRetries,
  user_agent: ua,
  existing_post_urls_csv: [...existingUrls].join('\\n'),
  backlog_complete: backlogComplete,
  discovery_stop_reason: ''
}}));
`;

const EXTRACT_LINKS_JS = `
const input = $input.first().json;
const html = String(input.html || input.data || '');
const base = input.source_url || 'https://www.jobsregion.com/category/job/remote-job/';
const allowHosts = new Set(['www.jobsregion.com', 'jobsregion.com']);
const denyPrefixes = ['/category/', '/tag/', '/author/', '/page/', '/feed/', '/wp-', '/xmlrpc'];
function norm(u) {
  try {
    u.hash = '';
    u.hostname = u.hostname.toLowerCase();
    u.pathname = u.pathname.replace(/\\/$/, '') || '/';
    return u.toString();
  } catch(e) { return null; }
}
// Extract h3.entry-title anchors inside loop; fallback to any h3 a.
const re = /<h3[^>]*class=\"[^\"]*entry-title[^\"]*\"[^>]*>\\s*<a[^>]*href=\"([^\"]+)\"/gi;
const links = [];
let m;
while ((m = re.exec(html)) !== null) {
  try {
    const u = new URL(m[1], base);
    if (!allowHosts.has(u.hostname.toLowerCase())) continue;
    if (denyPrefixes.some(p => u.pathname.startsWith(p))) continue;
    const n = norm(u);
    if (n) links.push(n);
  } catch(e) {}
}
const deduped = [...new Set(links)];
// Stop condition: zero links -> emit one marker item flagged stop so loop halts and stats know the reason.
if (!deduped.length) {
  return [{ json: { ...input, new_post_urls: [], discovery_stop_reason: 'zero_links', page_new_count: 0 } }];
}
return [{ json: { ...input, page_post_urls: deduped, page_new_count: deduped.length, discovery_stop_reason: '' } }];
`;

const FILTER_NEW_JS = `
const input = $input.first().json;
const existing = new Set(String(input.existing_post_urls_csv || '').split('\\n').map(v => v.trim()).filter(Boolean));
const urls = input.page_post_urls || [];
const fresh = urls.filter(u => !existing.has(u));
const skipped = urls.length - fresh.length;
return fresh.map(url => ({ json: {
  post_url: url,
  ...input,
  duplicates_skipped_this_page: skipped,
  page_new_count: urls.length
}}));
`;

module.exports = { READ_CONFIG_JS, EXTRACT_LINKS_JS, FILTER_NEW_JS };
