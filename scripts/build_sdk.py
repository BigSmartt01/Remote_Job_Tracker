import pathlib, json

parse_js = pathlib.Path(r"C:\Users\user\AppData\Local\Temp\claude\parse_positions.js").read_text()

def jstr(s):
    return json.dumps(s, ensure_ascii=False)

# Read Config
read_config_js = r"""
const items = $input.all();
let settings = {};
// Settings read returns rows key/value/description
for (const it of items) {
  const j = it.json;
  if (j.key !== undefined && j.value !== undefined) settings[String(j.key)] = String(j.value);
}
// Also merge any object form
try {
  const first = items[0] && items[0].json;
  if (first && first.settings) Object.assign(settings, JSON.parse(String(first.settings)));
} catch(e) {}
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
// Existing URLs come from the Processed Posts read (second input path) - read via $(), fallback empty
let existingUrls = new Set();
try {
  const pp = $('Read Processed Posts').all();
  for (const it of pp) {
    const v = it.json.post_url;
    if (v) existingUrls.add(String(v).trim().replace(/\/$/, ''));
  }
} catch(e) {}
// Also check static node data if available via execution data
try {
  const items0 = $node['Read Processed Posts'] ? $node['Read Processed Posts'].all() : [];
  for (const it of items0) if (it.json.post_url) existingUrls.add(String(it.json.post_url).trim().replace(/\/$/, ''));
} catch(e) {}
const isFirstRun = existingUrls.size === 0 || backlogComplete !== 'true';
const cap = isFirstRun ? firstCap : dailyCap;
const base = sourceUrl.replace(/\/+$/, '');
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
  existing_post_urls_csv: [...existingUrls].join('\n'),
  backlog_complete: backlogComplete,
  discovery_stop_reason: ''
}}));
"""

extract_js = r"""
const input = $input.first().json;
const html = String(input.html || input.data || '');
const base = input.source_url || 'https://www.jobsregion.com/category/job/remote-job/';
const allowHosts = new Set(['www.jobsregion.com', 'jobsregion.com']);
const denyPrefixes = ['/category/', '/tag/', '/author/', '/page/', '/feed/', '/wp-', '/xmlrpc'];
function norm(u) {
  try {
    u.hash = '';
    u.hostname = u.hostname.toLowerCase();
    u.pathname = u.pathname.replace(/\/$/, '') || '/';
    return u.toString();
  } catch(e) { return null; }
}
const re = /<h3[^>]*class="[^"]*entry-title[^"]*"[^>]*>\s*<a[^>]*href="([^"]+)"/gi;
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
if (!deduped.length) {
  return [{ json: { ...input, new_post_urls: [], discovery_stop_reason: 'zero_links' } }];
}
return [{ json: { ...input, page_post_urls: deduped, discovery_stop_reason: '' } }];
"""

filter_js = r"""
const input = $input.first().json;
const existing = new Set(String(input.existing_post_urls_csv || '').split('\n').map(v => v.trim()).filter(Boolean));
const urls = input.page_post_urls || [];
const fresh = urls.filter(u => !existing.has(u));
const skipped = urls.length - fresh.length;
// accumulate duplicates_skipped across pages via static? keep per-page; Aggregate recomputes from Settings? Use run static via $execution
return fresh.map(url => ({ json: {
  post_url: url,
  page_url: input.page_url,
  is_first_run: input.is_first_run,
  cap: input.cap,
  source_url: input.source_url,
  http_timeout_s: input.http_timeout_s,
  max_retries: input.max_retries,
  user_agent: input.user_agent,
  existing_post_urls_csv: input.existing_post_urls_csv,
  backlog_complete: input.backlog_complete,
  discovery_stop_reason: input.discovery_stop_reason,
  duplicates_skipped_this_page: skipped
}}));
"""

# Aggregate Stats: needs to compute new_positions etc. Since Parse output is single item with arrays,
# and discovery stats are in static? We compute from parse output + config embedded.
# We use $execution for dedupe counts and stop reason accumulated via static? Simpler: compute from parse.
aggregate_js = r"""
const input = $input.first().json;
const positions = input.positions || [];
const processed = input.processed || [];
const newPositions = positions.length;
const newPosts = processed.length;
const flagged = positions.filter(p => p.json.apply_link_confidence === 'needs_review').length;
const failed = processed.filter(p => /quarantined|skipped_gone/.test(String(p.json.parse_notes || ''))).length;
// last_run Lagos wall time
const now = new Date();
const lagos = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(now);
const lastRun = lagos.replace(',', '') + ' Africa/Lagos';
// status truth table
let status = 'success';
if (newPosts === 0 && newPositions === 0) {
  // check discovery stop reason from input
  status = input.discovery_stop_reason ? 'success' : 'success';
} else if (failed > 0) status = 'partial';
// totals: read from Settings via $()
let totalPos = 0, totalPosts = 0;
try {
  const s = $('Read Settings').all();
  const map = {};
  for (const it of s) if (it.json.key) map[String(it.json.key)] = String(it.json.value);
  totalPos = parseInt(map.total_positions_all_time || '0', 10) || 0;
  totalPosts = parseInt(map.total_posts_processed || '0', 10) || 0;
} catch(e) {}
const newTotalPos = totalPos + newPositions;
const newTotalPosts = totalPosts + newPosts;
const discoveryStop = input.discovery_stop_reason || input.stop_reason || '404_or_zero_links';
const backlog = (input.is_first_run && newPosts > 0 && !failed) ? 'true' : (input.backlog_complete || 'false');
return [{ json: {
  last_run: lastRun,
  last_run_status: status,
  new_positions_last_run: String(newPositions),
  new_posts_last_run: String(newPosts),
  posts_failed_last_run: String(failed),
  duplicates_skipped_last_run: String(input.duplicates_skipped || 0),
  posts_flagged_for_review_last_run: String(flagged),
  discovery_stop_reason: discoveryStop,
  total_positions_all_time: String(newTotalPos),
  total_posts_processed: String(newTotalPosts),
  backlog_complete: backlog,
  new_positions: newPositions,
  new_posts: newPosts,
  needs_review: flagged,
  stop_reason: discoveryStop
}}];
"""

log_js = r"""
const j = $input.first().json;
return [{ json: { summary: 'Remote Job Tracker run complete. new_positions=' + j.new_positions + ' new_posts=' + j.new_posts + ' needs_review=' + j.needs_review + ' stop=' + j.stop_reason + ' status=' + j.last_run_status, ...j } }];
"""

# Settings update rows: need to update 11 keys. One Code node that emits 11 items, then Sheets update (executeOnce false, one per item).
settings_rows_js = r"""
const j = $input.first().json;
const rows = [
  { key: 'last_run', value: j.last_run },
  { key: 'last_run_status', value: j.last_run_status },
  { key: 'new_positions_last_run', value: j.new_positions_last_run },
  { key: 'new_posts_last_run', value: j.new_posts_last_run },
  { key: 'posts_failed_last_run', value: j.posts_failed_last_run },
  { key: 'duplicates_skipped_last_run', value: j.duplicates_skipped_last_run },
  { key: 'posts_flagged_for_review_last_run', value: j.posts_flagged_for_review_last_run },
  { key: 'discovery_stop_reason', value: j.discovery_stop_reason },
  { key: 'total_positions_all_time', value: j.total_positions_all_time },
  { key: 'total_posts_processed', value: j.total_posts_processed },
  { key: 'backlog_complete', value: j.backlog_complete },
];
return rows.map(r => ({ json: r }));
"""

# Apply link delimiter: positions items have id etc; but parse returns single item with positions array.
# We need to split: use Code node that expands positions array into items, and processed into items, both pass through?
# Simpler: Expand Positions node expands positions array; processed array will be appended via static?
# Instead: two expansion nodes in parallel from parse output via merge? To keep linear, Expand Positions emits positions,
# and Append Processed Post reads from parse output via $('Parse Positions').item.json.processed[0] with executeOnce.
# We'll wire Append Processed Post with executeOnce=true so it runs once with $() reference.

expand_positions_js = r"""
const j = $input.first().json;
const arr = j.positions || [];
return arr.map(p => ({ json: p.json }));
"""

code = f"""
import {{ workflow, node, trigger, newCredential, expr, splitInBatches, nextBatch, merge }} from '@n8n/workflow-sdk';

const SHEET_ID = '15bmYotUfHP8L6trzJA_l3k8C4EJuQL_zCcMfWkpih6U';
const cred = newCredential('Google Sheets account');

const daily = trigger({{ type: 'n8n-nodes-base.scheduleTrigger', version: 1.4, config: {{ name: 'Daily 06:00', parameters: {{ rule: {{ interval: [{{ field: 'cronExpression', expression: '0 6 * * *' }}] }}, timezone: 'Africa/Lagos' }} }} }});

const readSettings = node({{ type: 'n8n-nodes-base.googleSheets', version: 4.7, config: {{ name: 'Read Settings', parameters: {{ resource: 'sheet', operation: 'read', documentId: {{ __rl: true, mode: 'id', value: SHEET_ID }}, sheetName: {{ __rl: true, mode: 'name', value: 'Settings' }}, options: {{ dataLocationOnSheet: {{ values: {{ rangeDefinition: 'detectAutomatically' }} }} }} }}, credentials: {{ googleSheetsOAuth2Api: cred }} }} }});
const readProcessed = node({{ type: 'n8n-nodes-base.googleSheets', version: 4.7, config: {{ name: 'Read Processed Posts', parameters: {{ resource: 'sheet', operation: 'read', documentId: {{ __rl: true, mode: 'id', value: SHEET_ID }}, sheetName: {{ __rl: true, mode: 'name', value: 'Processed Posts' }}, options: {{ dataLocationOnSheet: {{ values: {{ rangeDefinition: 'detectAutomatically' }} }} }} }}, credentials: {{ googleSheetsOAuth2Api: cred }} }} }});
const readConfig = node({{ type: 'n8n-nodes-base.code', version: 2, config: {{ name: 'Read Config', parameters: {{ mode: 'runOnceForAllItems', jsCode: {jstr(read_config_js)} }}, output: [{{ page_url: 'https://www.jobsregion.com/category/job/remote-job/' }}] }} }});
const discoveryLoop = splitInBatches({{ version: 3, config: {{ name: 'Discovery Loop', parameters: {{ batchSize: 1 }} }} }});
const fetchListing = node({{ type: 'n8n-nodes-base.httpRequest', version: 4.5, config: {{ name: 'Fetch Listing Page N', parameters: {{ method: 'GET', url: expr('{{{{ $json.page_url }}}}'), options: {{ timeout: expr('{{{{ ($json.http_timeout_s || 30) * 1000 }}}}'), response: {{ response: {{ responseFormat: 'text' }} }}, redirect: {{ maxRedirects: 5 }} }}, sendHeaders: true, headerParameters: {{ parameters: [{{ name: 'User-Agent', value: expr('{{{{ $json.user_agent }}}}') }}] }} , neverError: true }}, output: [{{ html: '<html></html>' }}] }} }});
const extractLinks = node({{ type: 'n8n-nodes-base.code', version: 2, config: {{ name: 'Extract Post Links', parameters: {{ mode: 'runOnceForEachItem', jsCode: {jstr(extract_js)} }}, output: [{{ page_post_urls: [] }}] }} }});
const filterNew = node({{ type: 'n8n-nodes-base.code', version: 2, config: {{ name: 'Filter New Posts', parameters: {{ mode: 'runOnceForEachItem', jsCode: {jstr(filter_js)} }}, output: [{{ post_url: 'https://example.com/post' }}] }} }});
const fetchLoop = splitInBatches({{ version: 3, config: {{ name: 'Fetch Loop', parameters: {{ batchSize: 1 }} }} }});
const fetchDetail = node({{ type: 'n8n-nodes-base.httpRequest', version: 4.5, config: {{ name: 'Fetch Post Detail', parameters: {{ method: 'GET', url: expr('{{{{ $json.post_url }}}}'), options: {{ timeout: expr('{{{{ ($json.http_timeout_s || 30) * 1000 }}}}'), response: {{ response: {{ responseFormat: 'text' }} }}, redirect: {{ maxRedirects: 5 }} }}, sendHeaders: true, headerParameters: {{ parameters: [{{ name: 'User-Agent', value: expr('{{{{ $json.user_agent }}}}') }}] }} , neverError: true }}, output: [{{ html: '<html></html>', post_url: 'https://example.com/post' }}] }} }});
const parsePositions = node({{ type: 'n8n-nodes-base.code', version: 2, config: {{ name: 'Parse Positions', parameters: {{ mode: 'runOnceForAllItems', jsCode: {jstr(parse_js)} }}, output: [{{ positions: [], processed: [] }}] }} }});
const expandPositions = node({{ type: 'n8n-nodes-base.code', version: 2, config: {{ name: 'Expand Positions', parameters: {{ mode: 'runOnceForAllItems', jsCode: {jstr(expand_positions_js)} }}, output: [{{ id: 'abc' }}] }} }});
const appendPositions = node({{ type: 'n8n-nodes-base.googleSheets', version: 4.7, config: {{ name: 'Append Positions', parameters: {{ resource: 'sheet', operation: 'append', documentId: {{ __rl: true, mode: 'id', value: SHEET_ID }}, sheetName: {{ __rl: true, mode: 'name', value: 'Positions' }}, columns: {{ mappingMode: 'defineBelow', value: {{ id: expr('{{{{ $json.id }}}}'), date_scraped: expr('{{{{ $json.date_scraped }}}}'), source_post_url: expr('{{{{ $json.source_post_url }}}}'), company: expr('{{{{ $json.company }}}}'), position_title: expr('{{{{ $json.position_title }}}}'), remote_status: expr('{{{{ $json.remote_status }}}}'), eligibility_notes: expr('{{{{ $json.eligibility_notes }}}}'), category: expr('{{{{ $json.category }}}}'), deadline: expr('{{{{ $json.deadline }}}}'), job_description: expr('{{{{ $json.job_description }}}}'), requirements: expr('{{{{ $json.requirements }}}}'), apply_link: expr('{{{{ $json.apply_link }}}}'), ats_vendor: expr('{{{{ $json.ats_vendor }}}}'), apply_link_confidence: expr('{{{{ $json.apply_link_confidence }}}}'), status: expr('{{{{ $json.status }}}}'), notes: expr('{{{{ $json.notes }}}}') }}, schema: [
  {{ id: 'id', displayName: 'id', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'date_scraped', displayName: 'date_scraped', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'source_post_url', displayName: 'source_post_url', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'company', displayName: 'company', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'position_title', displayName: 'position_title', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'remote_status', displayName: 'remote_status', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'eligibility_notes', displayName: 'eligibility_notes', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'category', displayName: 'category', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'deadline', displayName: 'deadline', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'job_description', displayName: 'job_description', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'requirements', displayName: 'requirements', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'apply_link', displayName: 'apply_link', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'ats_vendor', displayName: 'ats_vendor', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'apply_link_confidence', displayName: 'apply_link_confidence', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'status', displayName: 'status', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'notes', displayName: 'notes', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }}
] }}, options: {{ cellFormat: 'RAW' }} }}, credentials: {{ googleSheetsOAuth2Api: cred }} }} }});
const appendProcessed = node({{ type: 'n8n-nodes-base.code', version: 2, config: {{ name: 'Expand Processed', parameters: {{ mode: 'runOnceForAllItems', jsCode: "const j = $('Parse Positions').item.json; return (j.processed || []).map(p => ({{ json: p.json }}));" }}, output: [{{ post_url: 'https://example.com/post' }}] }} }});
const appendProcessedSheet = node({{ type: 'n8n-nodes-base.googleSheets', version: 4.7, config: {{ name: 'Append Processed Post', parameters: {{ resource: 'sheet', operation: 'append', documentId: {{ __rl: true, mode: 'id', value: SHEET_ID }}, sheetName: {{ __rl: true, mode: 'name', value: 'Processed Posts' }}, columns: {{ mappingMode: 'defineBelow', value: {{ post_url: expr('{{{{ $json.post_url }}}}'), post_title: expr('{{{{ $json.post_title }}}}'), date_first_scraped: expr('{{{{ $json.date_first_scraped }}}}'), last_checked: expr('{{{{ $json.last_checked }}}}'), position_count: expr('{{{{ $json.position_count }}}}'), needs_review_count: expr('{{{{ $json.needs_review_count }}}}'), parse_notes: expr('{{{{ $json.parse_notes }}}}') }}, schema: [
  {{ id: 'post_url', displayName: 'post_url', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'post_title', displayName: 'post_title', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'date_first_scraped', displayName: 'date_first_scraped', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'last_checked', displayName: 'last_checked', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'position_count', displayName: 'position_count', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'needs_review_count', displayName: 'needs_review_count', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'parse_notes', displayName: 'parse_notes', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }}
] }}, options: {{ cellFormat: 'RAW' }} }}, credentials: {{ googleSheetsOAuth2Api: cred }} }} }});
const aggregateStats = node({{ type: 'n8n-nodes-base.code', version: 2, config: {{ name: 'Aggregate Stats', parameters: {{ mode: 'runOnceForAllItems', jsCode: {jstr(aggregate_js)} }}, output: [{{ last_run: '2026-11-25' }}] }} }});
const settingsRows = node({{ type: 'n8n-nodes-base.code', version: 2, config: {{ name: 'Settings Rows', parameters: {{ mode: 'runOnceForAllItems', jsCode: {jstr(settings_rows_js)} }}, output: [{{ key: 'last_run', value: '' }}] }} }});
const updateSettings = node({{ type: 'n8n-nodes-base.googleSheets', version: 4.7, config: {{ name: 'Update Settings', parameters: {{ resource: 'sheet', operation: 'update', documentId: {{ __rl: true, mode: 'id', value: SHEET_ID }}, sheetName: {{ __rl: true, mode: 'name', value: 'Settings' }}, columns: {{ mappingMode: 'defineBelow', value: {{ value: expr('{{{{ $json.value }}}}') }}, matchingColumns: ['key'], schema: [
  {{ id: 'key', displayName: 'key', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'value', displayName: 'value', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }},
  {{ id: 'description', displayName: 'description', required: false, defaultMatch: true, display: true, type: 'string', canBeUsedToMatch: true }}
] }}, options: {{ cellFormat: 'RAW' }} }}, credentials: {{ googleSheetsOAuth2Api: cred }} }} }});
const logComplete = node({{ type: 'n8n-nodes-base.code', version: 2, config: {{ name: 'Log Complete', parameters: {{ mode: 'runOnceForAllItems', jsCode: {jstr(log_js)} }}, output: [{{ summary: 'done' }}] }} }});

export default workflow('remote-job-tracker', 'Remote Job Tracker')
  .add(daily)
  .to(readSettings)
  .to(readProcessed)
  .to(readConfig)
  .to(discoveryLoop.onEachBatch(fetchListing.to(extractLinks.to(filterNew).add(fetchLoop.onEachBatch(fetchDetail.to(parsePositions).add(expandPositions.to(appendPositions)).add(appendProcessed.to(appendProcessedSheet))).onDone(aggregateStats).onEachBatch(nextBatch(fetchLoop))))).onDone(aggregateStats)
  .to(settingsRows)
  .to(updateSettings)
  .to(logComplete);
"""

pathlib.Path(r"C:\Users\user\Documents\Projects\Automations\remote_job_tracker\scripts\remote_job_tracker.sdk.js").write_text(code, encoding='utf-8')
print("written", len(code))
