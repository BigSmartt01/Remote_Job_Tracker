import { workflow, node, trigger, splitInBatches, nextBatch, newCredential, ifElse, expr } from '@n8n/workflow-sdk';

const SHEET_ID = '15bmYotUfHP8L6trzJA_l3k8C4EJuQL_zCcMfWkpih6U';
const SETTINGS_TAB = 'Settings';
const PROCESSED_TAB = 'Processed Posts';
const POSITIONS_TAB = 'Positions';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const FIT_SYSTEM_PROMPT = `You score remote job positions for Ayodele: Embedded Systems and IoT Engineer at an energy company, B.Eng Biomedical Engineering, PCB design, Python, fast tool pickup with AI help, no interest in mastering a deep unfamiliar stack from scratch. Certs: Cisco IoT, EFSET English, Anthropic AI Fluency, Anthropic Agent Skills. Pursue: AI data and model evaluation and RLHF gig work, QA and test engineering, hardware and IoT support, technical documentation, technical operations in energy and climate tech, bounded remote contract engineering. Drop outright: deep sales, deep business development, deep marketing and growth, deep specialist software engineering needing years in a stack he does not have (deep Go, deep K8s and cloud infra ownership). Return JSON only, no prose, no markdown fences. Per item include the same id plus fit_score 0-100 integer, fit_category pursue or review or drop, reasoning one short sentence in plain words. Hard drop (output drop no matter the score): primary function is deep sales or deep marketing; explicit hybrid or onsite or in-office requirement confirmed in body text; commission-only or pay-to-apply marker. Remote with EMEA-inclusive wording is viable, never a hard drop. Score 0-39 drop, 40-69 review, 70-100 pursue.`;

const readConfigCode = `const settings = {};
for (const it of $('Read Settings').all()) {
  const j = it.json || {};
  const k = String(j.key || '').trim();
  if (k) settings[k] = j.value;
}
const REQUIRED = ["source_url","workflow_name","trigger_schedule","timezone","max_pages_first_run","max_pages_daily_run","pagination_method","http_timeout_s","max_retries","user_agent","n8n_version","backlog_complete","last_run","last_run_status","new_positions_last_run","new_posts_last_run","posts_failed_last_run","duplicates_skipped_last_run","posts_flagged_for_review_last_run","discovery_stop_reason","total_positions_all_time","total_posts_processed"];
const missing = REQUIRED.filter(function (k) { return !Object.prototype.hasOwnProperty.call(settings, k); });
if (missing.length > 0) {
  throw new Error('Settings header mismatch: missing keys ' + missing.join(', '));
}
const processed = [];
for (const it of $('Read Processed Posts').all()) {
  const j = it.json || {};
  if (j.post_url && String(j.post_url).trim() !== 'post_url') processed.push(j);
}
if (processed.length > 0) {
  const cols = ["post_url","post_title","date_first_scraped","last_checked","position_count","needs_review_count","parse_notes"];
  for (const col of cols) {
    if (!Object.prototype.hasOwnProperty.call(processed[0], col)) {
      throw new Error('Processed Posts header mismatch: missing column ' + col);
    }
  }
}
function normUrl(u) {
  try {
    const x = new URL(String(u).trim());
    x.hash = '';
    const out = x.protocol + '//' + x.hostname.toLowerCase() + x.pathname + (x.search || '');
    return out.replace(/\/+$/, '').toLowerCase();
  } catch (e) {
    return String(u || '').trim().toLowerCase().replace(/\/+$/, '');
  }
}
const existing = {};
for (const p of processed) existing[normUrl(p.post_url)] = 1;
const backlogOk = String(settings.backlog_complete || '').toLowerCase() === 'true';
const isFirstRun = processed.length === 0 || backlogOk === false;
const capRaw = isFirstRun ? settings.max_pages_first_run : settings.max_pages_daily_run;
const cap = parseInt(capRaw, 10);
if (isNaN(cap) || cap < 1) {
  throw new Error('Invalid max_pages value: ' + String(capRaw));
}
const timeoutS = parseInt(settings.http_timeout_s, 10);
const timeoutMs = (isNaN(timeoutS) ? 30 : timeoutS) * 1000;
const base = String(settings.source_url || '').trim().replace(/\/+$/, '');
if (!base) throw new Error('source_url is empty in Settings');
const pages = [];
for (let n = 1; n <= cap; n++) {
  pages.push({ json: {
    page: n,
    url: n === 1 ? base + '/' : base + '/page/' + n + '/',
    http_timeout_ms: timeoutMs,
    max_pages: cap
  } });
}
const s = $getWorkflowStaticData('global');
s.run = {
  is_first_run: isFirstRun,
  cap: cap,
  pages_fetched: 0,
  duplicates_skipped: 0,
  positions: 0,
  needs_review: 0,
  posts_processed: 0,
  posts_failed: 0,
  zero_positions: 0,
  skipped_gone: 0,
  orphan_buttons: 0,
  stop_reason: '',
  blocked: false,
  clean_backlog: true,
  fetched_posts: 0,
  failed_urls: []
};
s.existing = existing;
s.settings = {
  source_url: base,
  total_positions_all_time: settings.total_positions_all_time,
  total_posts_processed: settings.total_posts_processed,
  backlog_complete: settings.backlog_complete
};
s.pending = [];
s.seen = {};
return pages;`;

const extractLinksCode = `const s = $getWorkflowStaticData('global');
const run = s.run || {};
const base = (s.settings && s.settings.source_url) || 'https://www.jobsregion.com/category/job/remote-job/';
let hostBase = 'www.jobsregion.com';
try { hostBase = new URL(base).hostname.toLowerCase(); } catch (e) {}
function normUrl(u) {
 try {
 const x = new URL(String(u).trim());
 x.hash = '';
 const out = x.protocol + '//' + x.hostname.toLowerCase() + x.pathname + (x.search || '');
 return out.replace(/\/+$/, '').toLowerCase();
 } catch (e) {
 return String(u || '').trim().toLowerCase().replace(/\/+$/, '');
 }
}
function httpStatus(it) {
 if (it == null) return 0;
 let st = Number(it.statusCode || 0);
 if (!st && it.error) {
  if (it.error.statusCode) st = Number(it.error.statusCode) || 0;
  else {
   const msg = String(it.error.message || '');
   const stack = String(it.error.stack || '');
   const mm = msg.match(/^\s*(403|404|410|429|\d{3})\b/) || msg.match(/\b(403|404|410|429|\d{3})\b/) || stack.match(/status code (\d{3})/);
   if (mm) st = Number(mm[1]) || 0;
  }
 }
 if (!st && it.status) st = Number(it.status) || 0;
 return st;
}
const items = $input.all();
const it = items.length ? (items[0].json || {}) : {};
let html = '';
if (typeof it.data === 'string') html = it.data;
else if (typeof it.body === 'string') html = it.body;
const status = httpStatus(it);
const pageNo = (run.pages_fetched || 0) + 1;
if (status === 404 || status === 410) {
 if (!run.stop_reason) run.stop_reason = '404 on page ' + pageNo;
} else if (status === 403) {
 run.blocked = true;
 run.stop_reason = 'blocked_discovery';
} else if (status !== 200 || !html) {
 run.clean_backlog = false;
 if (!run.stop_reason) run.stop_reason = 'listing_error page ' + pageNo + ' status ' + status;
}
const deny = ['/category/','/tag/','/author/','/page/','/feed/','/wp-'];
const links = [];
if (html) {
 let scope = html;
 const marker = scope.indexOf('tdi_98');
 if (marker > -1) {
  const endIdx = scope.indexOf('td_block_wrap', marker + 100);
  if (endIdx > marker) scope = scope.slice(marker, endIdx);
  else scope = scope.slice(marker);
 }
 const re = /<h3[^>]*class="[^"]*entry-title[^"]*"[^>]*>[\s\S]{0,900}?<a[^>]*href="([^"]+)"/gi;
 let m;
 while ((m = re.exec(scope)) !== null) {
 let u;
 try { u = new URL(m[1], base); } catch (e) { continue; }
 if (u.hostname.toLowerCase() !== hostBase) continue;
 const p = u.pathname.toLowerCase();
 if (p === '/' || p === '') continue;
 let denied = false;
 for (const d of deny) { if (p.indexOf(d) === 0) { denied = true; break; } }
 if (denied) continue;
 if (p.indexOf('xmlrpc') > -1) continue;
 links.push(normUrl(u.href));
 }
}
if (links.length === 0 && status === 200 && html) {
 if (!run.stop_reason) run.stop_reason = 'zero_links on page ' + pageNo;
}
let added = 0;
for (const u of links) {
 if (s.seen && s.seen[u]) continue;
 s.seen = s.seen || {};
 s.seen[u] = 1;
 s.pending = s.pending || [];
 s.pending.push(u);
 added += 1;
}
run.pages_fetched = pageNo;
return [{ json: { page: pageNo, status: status, links_found: links.length, new_links: added } }];`;

const filterNewCode = `const s = $getWorkflowStaticData('global');
const run = s.run || {};
const existing = s.existing || {};
const out = [];
let dropped = 0;
for (const u of (s.pending || [])) {
  if (existing[u]) { dropped += 1; continue; }
  out.push({ json: { post_url: u, http_timeout_ms: 30000 } });
}
run.duplicates_skipped = (run.duplicates_skipped || 0) + dropped;
run.fetched_posts = (run.fetched_posts || 0) + out.length;
s.pending = [];
if (out.length === 0) {
  return [{ json: { post_url: '', noop: true, http_timeout_ms: 30000 } }];
}
return out;`;

const parseCode = `const s = $getWorkflowStaticData('global');
const run = s.run || {};
run.posts_processed = run.posts_processed || 0;
run.posts_failed = run.posts_failed || 0;
run.positions = run.positions || 0;
run.needs_review = run.needs_review || 0;
run.zero_positions = run.zero_positions || 0;
run.skipped_gone = run.skipped_gone || 0;
run.orphan_buttons = run.orphan_buttons || 0;
run.failed_urls = run.failed_urls || [];
const items = $input.all();
if (items.length === 0) return [];
const it = items[0].json || {};
let postUrl = '';
try { postUrl = String($('Fetch Loop').item.json.post_url || ''); } catch (e) { postUrl = ''; }
if (!postUrl && it.url) postUrl = String(it.url);
if (!postUrl && it.error && it.error.url) postUrl = String(it.error.url);
if (!postUrl) return [];
function httpStatusParse(it) {
  let st = Number(it.statusCode || 0);
  if (!st && it.error) {
    if (it.error.statusCode) st = Number(it.error.statusCode) || 0;
    else {
      const msg = String(it.error.message || '');
      const stack = String(it.error.stack || '');
      const mm = msg.match(/^\s*(403|404|410|429|\d{3})\b/) || msg.match(/\b(403|404|410|429|\d{3})\b/) || stack.match(/status code (\d{3})/);
      if (mm) st = Number(mm[1]) || 0;
    }
  }
  return st;
}
const status = httpStatusParse(it);
if (status === 403 || status === 404 || status === 410) {
  run.posts_processed += 1;
  run.skipped_gone += 1;
  return [{ json: { _kind: 'post', post_url: postUrl, post_title: '', post_position_count: 0, post_needs_review_count: 0, post_parse_notes: 'skipped_gone: http ' + status } }];
}
if (it.error || status >= 400 || (!it.data && status === 0)) {
  run.posts_failed += 1;
  run.failed_urls.push(postUrl);
  return [];
}
if (status >= 400) {
  run.posts_failed += 1;
  run.failed_urls.push(postUrl);
  return [];
}
let raw = typeof it.data === 'string' ? it.data : '';
if (!raw && typeof it.body === 'string') raw = it.body;
if (!raw) {
  run.posts_failed += 1;
  run.failed_urls.push(postUrl);
  return [];
}

function decodeEntities(t) {
  return String(t || '')
    .replace(/&#x([0-9a-f]+);/gi, function (_, h) { return String.fromCodePoint(parseInt(h, 16)); })
    .replace(/&#(\d+);/g, function (_, d) { return String.fromCodePoint(parseInt(d, 10)); })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&apos;/gi, "'")
    .replace(/&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&ndash;/gi, '-')
    .replace(/&mdash;/gi, '-')
    .replace(/&hellip;/gi, '...')
    .replace(/&[a-z]+;/gi, ' ');
}
function stripTags(t) {
  return decodeEntities(String(t || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}
function normText(t) {
  return String(t || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}
function blockText(t) {
  let x = String(t || '');
  x = x.replace(/<\/(p|li|h[1-6]|div)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n');
  x = decodeEntities(x.replace(/<[^>]*>/g, ' '));
  return x.split('\n').map(function (l) { return l.replace(/[ \t]+/g, ' ').trim(); }).filter(Boolean).join('\n');
}
function normUrl(u) {
  try {
    const x = new URL(String(u).trim());
    x.hash = '';
    const out = x.protocol + '//' + x.hostname.toLowerCase() + x.pathname + (x.search || '');
    return out.replace(/\/+$/, '').toLowerCase();
  } catch (e) {
    return String(u || '').trim().toLowerCase().replace(/\/+$/, '');
  }
}
function cutElement(src, startIdx, tag) {
  const re = new RegExp('<(\\/?)' + tag + '\\b[^>]*>', 'gi');
  re.lastIndex = startIdx;
  let depth = 0;
  let m;
  while ((m = re.exec(src)) !== null) {
    if (m[1]) {
      depth -= 1;
      if (depth <= 0) return re.lastIndex;
    } else {
      depth += 1;
    }
  }
  return src.length;
}
const crypto = require('crypto');
function hash16(a, b) {
  return crypto.createHash('sha256').update(a + '|' + b, 'utf8').digest('hex').slice(0, 16);
}

const h1m = raw.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
const h1Text = h1m ? stripTags(h1m[1]) : '';
const postTitle = h1Text;
let company = '';
const cm = h1Text.match(/Remote\s+Jobs?\s+at\s+(.+?)(?:\s*[\u2013\u2014-]\s*.*|\s+\d+\s*Positions?.*)?$/i);
if (cm && cm[1]) company = cm[1].trim();

let html = raw
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<iframe[\s\S]*?<\/iframe>/gi, ' ')
  .replace(/<ins[^>]*adsbygoogle[\s\S]*?<\/ins>/gi, ' ')
  .replace(/<div[^>]*class="[^"]*wp-block-spacer[^"]*"[^>]*>\s*<\/div>/gi, ' ');

let tocStart = html.indexOf('ez-toc-container');
while (tocStart > -1) {
  let divStart = html.lastIndexOf('<div', tocStart);
  if (divStart < 0) divStart = tocStart;
  const divEnd = cutElement(html, divStart, 'div');
  html = html.slice(0, divStart) + ' ' + html.slice(divEnd);
  tocStart = html.indexOf('ez-toc-container');
}
let jobsrStart = html.indexOf('id="jobsr-');
while (jobsrStart > -1) {
  let divStart = html.lastIndexOf('<div', jobsrStart);
  if (divStart < 0) break;
  const divEnd = cutElement(html, divStart, 'div');
  html = html.slice(0, divStart) + ' ' + html.slice(divEnd);
  jobsrStart = html.indexOf('id="jobsr-');
}
const tocPresent = raw.indexOf('ez-toc') > -1;

let contentStart = html.indexOf('td-post-content');
if (contentStart < 0) contentStart = html.indexOf('entry-content');
let content = html;
let contentEnd = html.length;
if (contentStart > -1) {
  const divStart = html.lastIndexOf('<div', contentStart);
  contentStart = divStart > -1 ? divStart : contentStart;
  contentEnd = cutElement(html, contentStart, 'div');
  content = html.slice(contentStart, contentEnd);
}

const h3re = /<h3\b[^>]*>([\s\S]*?)<\/h3>/gi;
const heads = [];
let hm;
while ((hm = h3re.exec(content)) !== null) {
  const text = stripTags(hm[1]).replace(/:\s*$/, '').trim();
  heads.push({ start: hm.index, end: h3re.lastIndex, text: text });
}

function isPositionHeading(idx) {
  const head = heads[idx];
  const sliceStart = head.end;
  const sliceEnd = idx + 1 < heads.length ? heads[idx + 1].start : content.length;
  const slice = content.slice(sliceStart, sliceEnd);
  let hasSpecs = false;
  const ulRe = /<ul\b[^>]*class="[^"]*wp-block-list[^"]*"[^>]*>[\s\S]*?<\/ul>/gi;
  let um;
  while ((um = ulRe.exec(slice)) !== null && !hasSpecs) {
    const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
    let lm;
    while ((lm = liRe.exec(um[0])) !== null) {
      if (/^(eligibility|category|location|type|job type)\s*:/i.test(stripTags(lm[1]))) { hasSpecs = true; break; }
    }
  }
  let hasDescH4 = false;
  const h4Re = /<h4\b[^>]*>([\s\S]*?)<\/h4>/gi;
  let h4m;
  while ((h4m = h4Re.exec(slice)) !== null) {
    const h = stripTags(h4m[1]).replace(/:\s*$/, '').trim().toLowerCase();
    if (/description|job purpose|key responsibilities/.test(h)) { hasDescH4 = true; break; }
  }
  let hasButton = false;
  const btnRe = /<a\b[^>]*class="[^"]*wp-block-button__link[^"]*"[^>]*>([\s\S]{0,200}?)<\/a>/gi;
  let bm2;
  while ((bm2 = btnRe.exec(slice)) !== null) {
    if (/^\s*APPLY\s+HERE/i.test(stripTags(bm2[1]))) { hasButton = true; break; }
  }
  return { slice: slice, ok: hasSpecs || hasDescH4 || hasButton };
}

const preHtml = heads.length ? content.slice(0, heads[0].start) : content;
const preText = blockText(preHtml);

const positions = [];
for (let i = 0; i < heads.length; i++) {
  const t = heads[i].text;
  if (!t) continue;
  if (/^\s*how\s+to\s+apply\b/i.test(t.replace(/:\s*$/, ''))) continue;
  if (/^\s*deadline\b/i.test(t.replace(/:\s*$/, ''))) continue;
  const test = isPositionHeading(i);
  if (!test.ok) continue;
  positions.push({ title: t, slice: test.slice });
}

const contentText = blockText(content);
const dlLine = contentText.match(/Deadline\s*:\s*([^\n]+)/i);
const deadlineRaw = dlLine ? dlLine[1].trim() : '';

function parseDeadline(txt) {
  if (!txt) return { value: 'Not Specified', passed: false };
  const raw0 = String(txt).trim();
  if (/not\s+specified/i.test(raw0)) return { value: 'Not Specified', passed: false };
  const attempts = [];
  const d1 = Date.parse(raw0);
  if (!isNaN(d1)) attempts.push(new Date(d1));
  const m2 = raw0.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\s*,?\s*(\d{4})/);
  if (m2) { const d = new Date(m2[2] + ' ' + m2[1] + ', ' + m2[3]); if (!isNaN(d.getTime())) attempts.push(d); }
  const m3 = raw0.match(/([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s*(\d{4})/);
  if (m3) { const d = new Date(m3[1] + ' ' + m3[2] + ', ' + m3[3]); if (!isNaN(d.getTime())) attempts.push(d); }
  const m4 = raw0.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m4) {
    const day = parseInt(m4[1], 10);
    const mon = parseInt(m4[2], 10);
    const d = new Date(Date.UTC(parseInt(m4[3], 10), mon - 1, day));
    if (!isNaN(d.getTime())) attempts.push(d);
  }
  if (!attempts.length) return { value: 'Not Specified', passed: false };
  const chosen = attempts[0];
  const iso = chosen.toISOString().slice(0, 10);
  const today = $now.setZone('Africa/Lagos').toFormat('yyyy-MM-dd');
  return { value: iso, passed: iso < today };
}
const deadline = parseDeadline(deadlineRaw);

const btnReA = /<a\b[^>]*href="([^"]+)"[^>]*class="[^"]*wp-block-button__link[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;
const btnReB = /<a\b[^>]*class="[^"]*wp-block-button__link[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
const buttons = [];
function collectButtons(re) {
  let bm;
  re.lastIndex = 0;
  while ((bm = re.exec(content)) !== null) {
    const txt = stripTags(bm[2]);
    if (!/^\s*APPLY\s+HERE/i.test(txt)) continue;
    let label = txt.replace(/^\s*APPLY\s+HERE\s*:?\s*/i, '').replace(/:\s*$/, '').trim();
    buttons.push({ url: bm[1], label: normText(label) });
  }
}
collectButtons(btnReA);
collectButtons(btnReB);
const btnByLabel = {};
const labelsByUrl = {};
for (const b of buttons) {
  btnByLabel[b.label] = btnByLabel[b.label] || [];
  btnByLabel[b.label].push(b.url);
  labelsByUrl[b.url] = labelsByUrl[b.url] || {};
  labelsByUrl[b.url][b.label] = 1;
}

function hostInfo(url) {
  let h = '';
  let p = '';
  try { const x = new URL(url); h = x.hostname.toLowerCase(); p = x.pathname.toLowerCase(); } catch (e) { return null; }
  const formHosts = ['docs.google.com','forms.gle','forms.office.com','typeform.com','jotform.com','airtable.com'];
  if (formHosts.indexOf(h) > -1) return { host: h, vendor: 'other', known: true, form: true };
  if (h === 'jobs.ashbyhq.com') return { host: h, vendor: 'ashby', known: true, form: false };
  if (/^([a-z0-9-]+\.)*greenhouse\.io$/.test(h)) return { host: h, vendor: 'greenhouse', known: true, form: false };
  if (h === 'jobs.lever.co') return { host: h, vendor: 'lever', known: true, form: false };
  if (/\.myworkdayjobs\.com$/.test(h)) return { host: h, vendor: 'workday', known: true, form: false };
  if (/\.oraclecloud\.com$/.test(h)) return { host: h, vendor: 'oracle-hcm', known: true, form: false };
  if (/\.taleo\.net$/.test(h)) return { host: h, vendor: 'taleo', known: true, form: false };
  if (/\.icims\.com$/.test(h)) return { host: h, vendor: 'icims', known: true, form: false };
  if (/\.workable\.com$/.test(h)) return { host: h, vendor: 'workable', known: true, form: false };
  if (/\.smartrecruiters\.com$/.test(h)) return { host: h, vendor: 'smartrecruiters', known: true, form: false };
  if (/\.bamboohr\.com$/.test(h)) return { host: h, vendor: 'bamboohr', known: true, form: false };
  if (/^(careers|jobs|www|career)\./.test(h) || /(^|\/)careers(\/|$)/.test(p) || /(^|\/)jobs(\/|$)/.test(p)) return { host: h, vendor: 'first-party', known: true, form: false };
  return { host: h, vendor: 'other', known: false, form: false };
}
function tenantOk(url, companyName) {
  let tenant = '';
  try {
    const x = new URL(url);
    const host = x.hostname.toLowerCase();
    const seg = x.pathname.split('/').filter(Boolean).map(function (q) { return q.toLowerCase(); });
    const labels = host.split('.');
    const seg0 = seg.length ? seg[0] : '';
    if (host === 'jobs.ashbyhq.com' || host === 'jobs.lever.co') tenant = seg0 || labels[0];
    else if (/greenhouse\.io$/.test(host)) {
      if (labels.length === 2 || labels[0] === 'boards' || labels[0] === 'job-boards' || labels[0] === 'jobs') tenant = seg0 || labels[0];
      else tenant = labels[0];
    }
    else if (/workable\.com$/.test(host)) {
      if (labels[0] === 'apply' || labels[0] === 'jobs' || labels[0] === 'boards') tenant = seg0 || labels[0];
      else tenant = labels[0];
    }
    else if (/smartrecruiters\.com$/.test(host) || /ashbyhq\.com$/.test(host)) {
      if (labels[0] === 'jobs') tenant = seg0 || labels[0];
      else tenant = labels[0];
    }
    else if (/first-party/.test('first-party') && (labels[0] === 'careers' || labels[0] === 'jobs' || labels[0] === 'www' || labels[0] === 'career')) {
      tenant = labels[1] || labels[0];
    }
    else tenant = labels[0];
  } catch (e) { return false; }
  const comp = normText(companyName).replace(/[^\p{L}\p{N}]/gu, '');
  const ten = tenant.replace(/[^a-z0-9]/g, '');
  if (!comp || comp.length < 3 || !ten) return false;
  if (ten.indexOf(comp) > -1 || comp.indexOf(ten) > -1) return true;
  for (let i = 0; i + 5 <= ten.length; i++) {
    if (comp.indexOf(ten.slice(i, i + 5)) > -1) return true;
  }
  return false;
}
function utmOk(url, companyName) {
  try {
    const x = new URL(url);
    const src = x.searchParams.get('utm_source');
    if (!src) return true;
    const v = src.trim().toLowerCase();
    const comp = normText(companyName).replace(/[^\p{L}\p{N}]/gu, '');
    return v === 'jobsregion' || v === 'jobs-region' || (comp && v === comp);
  } catch (e) {
    return false;
  }
}

function classifySection(heading) {
  const h = heading.toLowerCase();
  if (/description|job purpose|key responsibilities/.test(h)) return 'desc';
  if (/offer|benefit|compensation|perks|working at|youll gain|you will gain/.test(h)) return 'offer';
  if (/qualif|require|ideal|nice to have|prefer|about you|what youll own|what you will own|what you will do|what success looks like/.test(h)) return 'req';
  return 'other';
}
function stripSpecsAndButtons(slice) {
  let x = slice;
  const ulRe = /<ul\b[^>]*class="[^"]*wp-block-list[^"]*"[^>]*>[\s\S]*?<\/ul>/gi;
  let um;
  let firstSpecsUl = '';
  let specFound = false;
  ulRe.lastIndex = 0;
  while ((um = ulRe.exec(x)) !== null) {
    const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
    let lm;
    let isSpecs = false;
    while ((lm = liRe.exec(um[0])) !== null) {
      if (/^(eligibility|category|location|type|job type)\s*:/i.test(stripTags(lm[1]))) { isSpecs = true; break; }
    }
    if (isSpecs && !specFound) { firstSpecsUl = um[0]; specFound = true; }
  }
  if (specFound) x = x.replace(firstSpecsUl, ' ');
  x = x.replace(/<div[^>]*class="[^"]*wp-block-buttons[^"]*"[\s\S]*?<\/div>/gi, ' ');
  return { text: x, specsUl: firstSpecsUl };
}
function sectionText(slice) {
  const h4re = /<h4\b[^>]*>([\s\S]*?)<\/h4>/gi;
  const marks = [];
  let m;
  while ((m = h4re.exec(slice)) !== null) {
    marks.push({ start: m.index, end: h4re.lastIndex, heading: stripTags(m[1]).replace(/:\s*$/, '').trim() });
  }
  const desc = [];
  const req = [];
  let sawKnown = false;
  for (let i = 0; i < marks.length; i++) {
    const segEnd = i + 1 < marks.length ? marks[i + 1].start : slice.length;
    const seg = slice.slice(marks[i].end, segEnd);
    const kind = classifySection(marks[i].heading);
    if (kind === 'desc') { desc.push(seg); sawKnown = true; }
    else if (kind === 'req') { req.push(seg); sawKnown = true; }
    else if (kind === 'offer') { sawKnown = true; }
  }
  let descText = desc.length ? blockText(desc.join('\n')) : '';
  let reqText = req.length ? blockText(req.join('\n')) : '';
  if (!sawKnown) descText = blockText(slice);
  return { description: descText, requirements: reqText };
}

const dateScraped = $now.setZone('Africa/Lagos').toFormat('yyyy-MM-dd');
const titleCount = {};
const rows = [];
let orphanUsed = {};
for (const pos of positions) {
  let title = pos.title;
  const nTitle0 = normText(title);
  titleCount[nTitle0] = (titleCount[nTitle0] || 0) + 1;
  let rowTitle = title;
  let hashTitle = nTitle0;
  if (titleCount[nTitle0] > 1) {
    rowTitle = title + ' #' + titleCount[nTitle0];
    hashTitle = normText(rowTitle);
  }
  const split = stripSpecsAndButtons(pos.slice);
  const sec = sectionText(split.text);
  let description = sec.description;
  const requirements = sec.requirements;
  if (rows.length === 0 && preText) {
    description = preText + (description ? '\n' + description : '');
  }
  const specs = split.specsUl;
  let eligibility = '';
  let category = '';
  let salary = '';
  let remoteStatus = 'unclear';
  if (specs) {
    const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
    let lm;
    while ((lm = liRe.exec(specs)) !== null) {
      const liText = stripTags(lm[1]);
      if (/^job\s+alerts\s*:/i.test(liText)) continue;
      const kv = liText.match(/^([A-Za-z][A-Za-z ]{0,30})\s*:\s*([\s\S]*)$/);
      if (!kv) continue;
      const key = kv[1].trim().toLowerCase();
      const val = kv[2].trim();
      if (key === 'eligibility') eligibility = val;
      else if (key === 'category') category = val;
      else if (key === 'salary') salary = val;
      else if (key === 'type' || key === 'job type' || key === 'location') {
        const low = val.toLowerCase();
        if (/hybrid/.test(low)) remoteStatus = 'hybrid';
        else if (/on-?site|in[ -]office|in office/.test(low)) remoteStatus = 'onsite';
        else if (/remote/.test(low) && remoteStatus !== 'hybrid' && remoteStatus !== 'onsite') remoteStatus = 'remote';
      }
    }
  }
  let notes = [];
  const bodyText = description + '\n' + requirements + '\n' + blockText(split.text);
  const dg = bodyText.match(/(work|role|position|job)[^.]{0,40}(hybrid|on-site|onsite|in-office|in office|return to office)/i)
    || bodyText.match(/(hybrid|on-site|onsite|in-office|in office|return to office)[^.]{0,40}(work|role|position|job)/i);
  if (dg) {
    const near = (bodyText.slice(Math.max(0, dg.index - 40), dg.index + dg[0].length + 40) || '').toLowerCase();
    const productTrap = /hybrid/.test(near) && /product|cloud|deployment|go-to-market/.test(near);
    if (!productTrap) {
      remoteStatus = /on-?site|in[ -]office|in office/i.test(dg[0]) ? 'onsite' : 'hybrid';
      notes.push('Remote downgrade: ' + dg[0].trim());
    }
  }
  if (salary) notes.push('Salary: ' + salary);
  if (deadline.passed) notes.push('deadline_passed');
  let applyLink = '';
  let vendor = '';
  let confidence = 'high';
  const nTitle = normText(rowTitle);
  const candidates = btnByLabel[nTitle] || [];
  if (candidates.length === 0) {
    confidence = 'needs_review';
    notes.push('no APPLY HERE button found');
  } else {
    const uniq = [];
    for (const u of candidates) if (uniq.indexOf(u) === -1) uniq.push(u);
    if (uniq.length > 1) {
      confidence = 'needs_review';
      notes.push('ambiguous_title_url');
    } else {
      const u = uniq[0];
      orphanUsed[u] = 1;
      const hi = hostInfo(u);
      if (!hi || !hi.known) {
        confidence = 'needs_review';
        notes.push('unknown_host:' + (hi ? hi.host : 'invalid'));
      } else if (Object.keys(labelsByUrl[u] || {}).length > 1) {
        confidence = 'needs_review';
        notes.push('ambiguous_title_url');
      } else if (!hi.form && !tenantOk(u, company)) {
        confidence = 'needs_review';
        notes.push('tenant_mismatch:' + hi.host);
      } else if (!utmOk(u, company)) {
        confidence = 'needs_review';
        notes.push('foreign_utm');
      } else {
        applyLink = u;
        vendor = hi.vendor;
      }
    }
  }
  if (!company) {
    confidence = 'needs_review';
    notes.push('company_unparsed');
  }
  if (!applyLink && confidence !== 'needs_review') {
    confidence = 'needs_review';
    notes.push('link_unresolved');
  }
  const id = hash16(normUrl(postUrl), hashTitle);
  const noteText = notes.join('; ').slice(0, 45000);
  rows.push({
    _kind: 'position',
    id: id,
    date_scraped: dateScraped,
    source_post_url: postUrl,
    company: company,
    position_title: rowTitle,
    remote_status: remoteStatus || 'unclear',
    eligibility_notes: eligibility,
    category: category,
    deadline: deadline.value,
    job_description: description,
    requirements: requirements,
    apply_link: applyLink,
    ats_vendor: vendor || '',
    apply_link_confidence: confidence,
    status: 'new',
    notes: noteText
  });
}
let orphanCount = 0;
const orphanTitles = [];
for (const b of buttons) {
  if (!orphanUsed[b.url]) {
    orphanCount += 1;
    if (orphanTitles.length < 8) orphanTitles.push(b.label);
  }
}
function parseNotesFor(count, needs) {
  const parts = [];
  if (count === 0) parts.push('zero_positions: no qualifying h3 segments');
  if (orphanCount > 0) parts.push('orphan_buttons:' + orphanCount + ' titles=[' + orphanTitles.join(' | ') + ']');
  if (!tocPresent) parts.push('toc_absent: h3 order fallback');
  return parts.join('; ');
}
const needs = rows.filter(function (r) { return r.apply_link_confidence === 'needs_review'; }).length;
const pn = parseNotesFor(rows.length, needs);
const stamp = $now.setZone('Africa/Lagos').toFormat('yyyy-MM-dd HH:mm');
for (const r of rows) {
  r.post_url = postUrl;
  r.post_title = postTitle;
  r.post_position_count = rows.length;
  r.post_needs_review_count = needs;
  r.post_parse_notes = pn;
  r.post_stamp = stamp;
}
run.positions += rows.length;
run.needs_review += needs;
run.posts_processed += 1;
run.orphan_buttons += orphanCount;
if (rows.length === 0) run.zero_positions += 1;
if (rows.length === 0) {
  return [{ json: { _kind: 'post', post_url: postUrl, post_title: postTitle, post_position_count: 0, post_needs_review_count: 0, post_parse_notes: pn || 'zero_positions: no qualifying h3 segments', post_stamp: stamp } }];
}
return rows.map(function (r) { return { json: r }; });`;

const aggregateCode = `const s = $getWorkflowStaticData('global');
const run = s.run || {};
const prev = s.settings || {};
const prevPos = parseInt(String(prev.total_positions_all_time || '0'), 10) || 0;
const prevPosts = parseInt(String(prev.total_posts_processed || '0'), 10) || 0;
const newPositions = run.positions || 0;
const newPosts = run.posts_processed || 0;
const failed = run.posts_failed || 0;
const dupes = run.duplicates_skipped || 0;
const review = run.needs_review || 0;
const fetched = run.fetched_posts || 0;
let status = 'success';
if (run.blocked) status = 'failed';
else if (fetched > 0 && newPositions === 0) status = 'failed';
else if (failed > 0) status = 'partial';
else if (run.clean_backlog === false && fetched === 0) status = 'failed';
const lastRun = $now.setZone('Africa/Lagos').toFormat('yyyy-MM-dd HH:mm:ss') + ' Africa/Lagos';
const backlogPrev = String(prev.backlog_complete || '').toLowerCase() === 'true';
let backlog = backlogPrev ? 'true' : 'false';
if (run.is_first_run && run.clean_backlog && run.stop_reason) backlog = 'true';
const vals = [
  { key: 'last_run', value: lastRun },
  { key: 'last_run_status', value: status },
  { key: 'new_positions_last_run', value: String(newPositions) },
  { key: 'new_posts_last_run', value: String(newPosts) },
  { key: 'posts_failed_last_run', value: String(failed) },
  { key: 'duplicates_skipped_last_run', value: String(dupes) },
  { key: 'posts_flagged_for_review_last_run', value: String(review) },
  { key: 'discovery_stop_reason', value: String(run.stop_reason || '') },
  { key: 'total_positions_all_time', value: String(prevPos + newPositions) },
  { key: 'total_posts_processed', value: String(prevPosts + newPosts) },
  { key: 'backlog_complete', value: backlog }
];
return vals.map(function (v) { return { json: v }; });`;

const fitGateCode = `const s = $getWorkflowStaticData('global');
const run = s.run || {};
run.fit_enabled = 'pending';
run.fit_blocked = '';
run.fit_ids = [];
run.fit_map = {};
run.fit_scored = 0;
run.fit_pursue = 0;
run.fit_review = 0;
run.fit_drop = 0;
run.fit_review_conf = 0;
try {
 const all = $('Read Settings').all().map(function (it) { return it.json || {}; });
 const byKey = {};
 for (const r of all) { const k = String(r.key || '').trim(); if (k) byKey[k] = r.value; }
 const en = String(byKey.fit_enabled == null ? 'false' : byKey.fit_enabled).trim().toLowerCase();
 run.fit_enabled = en;
 if (en !== 'true') { run.fit_blocked = 'fit_disabled'; return [{ json: { fit_enabled: false, reason: 'fit_disabled' } }]; }
 const need = ['fit_model', 'fit_max_per_run'];
 const miss = need.filter(function (k) { return byKey[k] == null || String(byKey[k]).trim() === ''; });
 if (miss.length > 0) { run.fit_blocked = 'missing_settings:' + miss.join(','); return [{ json: { fit_enabled: false, reason: run.fit_blocked } }]; }
 const cap = parseInt(byKey.fit_max_per_run, 10);
 if (isNaN(cap) || cap < 1) { run.fit_blocked = 'invalid_fit_max_per_run'; return [{ json: { fit_enabled: false, reason: run.fit_blocked } }]; }
 s.fit_cfg = { model: String(byKey.fit_model).trim(), maxTokens: 512, perRun: cap };
 return [{ json: { fit_enabled: true, model: s.fit_cfg.model, per_run: cap } }];
} catch (e) {
 run.fit_blocked = 'fit_gate_error';
 return [{ json: { fit_enabled: false, reason: 'fit_gate_error' } }];
}`;

const fitBatchCode = `const s = $getWorkflowStaticData('global');
const run = s.run || {};
run.fit_rows = [];
if (run.fit_blocked) return [{ json: { has_batch: false, batch: [], batch_size: 0, batch_index: 0, batch_count: 0 } }];
const items = $input.all();
const rows = [];
for (const it of items) {
 const j = it.json || {};
 if (String(j.status || '') !== 'new') continue;
 if (j.fit_score != null && String(j.fit_score).trim() !== '') continue;
 if (String(j.ayodele_override || '').trim() !== '') continue;
 rows.push(j);
}
const cap = (s.fit_cfg && s.fit_cfg.perRun) || 25;
const take = rows.slice(0, cap);
const skipped = rows.length - take.length;
run.fit_candidate_count = rows.length;
run.fit_capped = skipped > 0;
run.fit_ids = take.map(function (r) { return String(r.id || ''); });
run.fit_map = {};
for (const r of take) run.fit_map[String(r.id || '')] = r;
function clip(v, n) { const t = String(v == null ? '' : v); return t.length > n ? t.slice(0, n) : t; }
function toBatch(list) {
 const arr = [];
 for (const r of list) {
 arr.push({ id: String(r.id || ''), position_title: clip(r.position_title, 300), company: clip(r.company, 200), job_description: clip(r.job_description, 12000), requirements: clip(r.requirements, 8000), remote_status: clip(r.remote_status, 40), eligibility_notes: clip(r.eligibility_notes, 1000), category: clip(r.category, 120) });
 }
 return arr;
}
if (take.length === 0) return [{ json: { has_batch: false, batch: [], batch_size: 0, batch_index: 0, batch_count: 0 } }];
return [{ json: { has_batch: true, batch: toBatch(take), batch_size: take.length, batch_index: 0, batch_count: 1 } }];`;

const validateFitCode = `const s = $getWorkflowStaticData('global');
const run = s.run || {};
run.fit_scored = run.fit_scored || 0;
run.fit_pursue = run.fit_pursue || 0;
run.fit_review = run.fit_review || 0;
run.fit_drop = run.fit_drop || 0;
run.fit_review_conf = run.fit_review_conf || 0;
run.fit_rows = run.fit_rows || [];
run.fit_seen = run.fit_seen || {};
function extractRaw(j) {
 if (typeof j.text === 'string' && j.text) return j.text;
 if (typeof j.output === 'string' && j.output) return j.output;
 if (typeof j.response === 'string' && j.response) return j.response;
 if (typeof j.content === 'string' && j.content) return j.content;
 if (Array.isArray(j.content)) {
  const parts = [];
  for (const c of j.content) { if (c && typeof c.text === 'string' && c.text) parts.push(c.text); }
  if (parts.length > 0) return parts.join('\n');
 }
 if (typeof j.message === 'string' && j.message) return j.message;
 try { return JSON.stringify(j); } catch (e) { return ''; }
}
function clean(t) {
 let x = String(t == null ? '' : t);
 x = x.replace(/^\s*'''(json)?\s*/i, '').replace(/\s*'''\s*$/, '');
 x = x.trim();
 if (x.charAt(0) === '[') return x;
 const a = x.indexOf('{');
 const b = x.lastIndexOf('}');
 if (a > -1 && b > a) x = x.slice(a, b + 1);
 return x.trim();
}
const out = [];
const items = $input.all();
for (const it of items) {
 const j = it.json || {};
 const raw = extractRaw(j);
 let parsed = null;
 try { parsed = JSON.parse(clean(raw)); } catch (e) { parsed = null; }
 let list = [];
 if (parsed != null && Object.prototype.toString.call(parsed) === '[object Array]') list = parsed;
 else if (parsed != null && parsed.results && Object.prototype.toString.call(parsed.results) === '[object Array]') list = parsed.results;
 else if (parsed != null && parsed.id != null) list = [parsed];
 const seen = {};
 for (const r of list) {
  if (r == null || r.id == null) continue;
  const id = String(r.id);
  if (!run.fit_map || !run.fit_map[id] || seen[id]) continue;
  seen[id] = 1;
  run.fit_seen[id] = 1;
  let score = parseInt(r.fit_score, 10);
  if (isNaN(score)) score = -1;
  if (score < 0) score = 0;
  if (score > 100) score = 100;
  let cat = String(r.fit_category || '').toLowerCase().trim();
  if (cat !== 'pursue' && cat !== 'review' && cat !== 'drop') {
   if (score >= 70) cat = 'pursue';
   else if (score >= 40) cat = 'review';
   else cat = 'drop';
  }
  const reason = String(r.reasoning || r.fit_reason || '').slice(0, 500);
  const src = run.fit_map[id] || {};
  const notesPrev = String(src.notes || '');
  const noteAdd = 'fit: ' + cat + ' ' + score + (reason ? ' - ' + reason : '');
  const notes = (notesPrev ? notesPrev + '; ' : '') + noteAdd;
  run.fit_scored += 1;
  if (cat === 'pursue') run.fit_pursue += 1;
  else if (cat === 'drop') run.fit_drop += 1;
  else run.fit_review += 1;
  if (String(src.apply_link_confidence || '') === 'needs_review') run.fit_review_conf += 1;
  const row = { id: id, fit_score: score, fit_category: cat, status: 'scored', notes: notes.slice(0, 45000) };
  out.push({ json: row });
  run.fit_rows.push(row);
 }
}
for (const id of (run.fit_ids || [])) {
 if (run.fit_seen[id]) continue;
 run.fit_seen[id] = 1;
 const src = (run.fit_map || {})[id] || {};
 const notesPrev = String(src.notes || '');
 const noteAdd = 'fit: review parse_failed - model output could not be parsed as JSON';
 const notes = (notesPrev ? notesPrev + '; ' : '') + noteAdd;
 run.fit_scored += 1;
 run.fit_review += 1;
 if (String(src.apply_link_confidence || '') === 'needs_review') run.fit_review_conf += 1;
 const row = { id: String(id), fit_score: '', fit_category: 'review', status: 'scored', notes: notes.slice(0, 45000) };
 out.push({ json: row });
 run.fit_rows.push(row);
}
return out;`;

const fitStatsCode = `const s = $getWorkflowStaticData('global');
const run = s.run || {};
const vals = [
 { key: 'fit_scored_last_run', value: String(run.fit_scored || 0) },
 { key: 'fit_pursue_last_run', value: String(run.fit_pursue || 0) },
 { key: 'fit_review_last_run', value: String(run.fit_review || 0) },
 { key: 'fit_drop_last_run', value: String(run.fit_drop || 0) }
];
return vals.map(function (v) { return { json: v }; });`;

const fitRowsCode = `const s = $getWorkflowStaticData('global');
const run = s.run || {};
const rows = run.fit_rows || [];
if (rows.length === 0) return [{ json: { _noop: true } }];
return rows.map(function (r) { return { json: r }; });`;

const fitLogCode = `const s = $getWorkflowStaticData('global');
const run = s.run || {};
const summary = 'Fit scoring: enabled=' + (run.fit_enabled || 'pending') +
 ' scored=' + (run.fit_scored || 0) +
 ' pursue=' + (run.fit_pursue || 0) +
 ' review=' + (run.fit_review || 0) +
 ' drop=' + (run.fit_drop || 0) +
 ' blocked=' + (run.fit_blocked || 'none');
return [{ json: { summary: summary, finished_at: $now.setZone('Africa/Lagos').toFormat('yyyy-MM-dd HH:mm:ss') + ' Africa/Lagos' } }];`;

const logCompleteCode = `const s = $getWorkflowStaticData('global');
const run = s.run || {};
const summary = 'Remote Job Tracker run: pages=' + (run.pages_fetched || 0) +
  ' posts_processed=' + (run.posts_processed || 0) +
  ' positions=' + (run.positions || 0) +
  ' needs_review=' + (run.needs_review || 0) +
  ' duplicates_skipped=' + (run.duplicates_skipped || 0) +
  ' posts_failed=' + (run.posts_failed || 0) +
  ' stop_reason=' + (run.stop_reason || 'none');
return [{ json: { summary: summary, finished_at: $now.setZone('Africa/Lagos').toFormat('yyyy-MM-dd HH:mm:ss') + ' Africa/Lagos' } }];`;

const sheetDoc = { __rl: true, mode: 'id', value: SHEET_ID };
const sheetsCred = newCredential('Google Sheets account');
const readColumnsSchema = [
  { id: 'key', displayName: 'key', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
  { id: 'value', displayName: 'value', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'description', displayName: 'description', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false }
];
const processedSchema = [
  { id: 'post_url', displayName: 'post_url', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
  { id: 'post_title', displayName: 'post_title', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'date_first_scraped', displayName: 'date_first_scraped', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'last_checked', displayName: 'last_checked', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'position_count', displayName: 'position_count', required: false, defaultMatch: false, display: true, type: 'number', canBeUsedToMatch: false },
  { id: 'needs_review_count', displayName: 'needs_review_count', required: false, defaultMatch: false, display: true, type: 'number', canBeUsedToMatch: false },
  { id: 'parse_notes', displayName: 'parse_notes', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false }
];
const positionsSchema = [
  { id: 'id', displayName: 'id', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
  { id: 'date_scraped', displayName: 'date_scraped', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'source_post_url', displayName: 'source_post_url', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'company', displayName: 'company', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'position_title', displayName: 'position_title', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'remote_status', displayName: 'remote_status', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'eligibility_notes', displayName: 'eligibility_notes', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'category', displayName: 'category', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'deadline', displayName: 'deadline', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'job_description', displayName: 'job_description', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'requirements', displayName: 'requirements', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'apply_link', displayName: 'apply_link', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'ats_vendor', displayName: 'ats_vendor', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'apply_link_confidence', displayName: 'apply_link_confidence', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'status', displayName: 'status', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'notes', displayName: 'notes', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
  { id: 'fit_score', displayName: 'fit_score', required: false, defaultMatch: false, display: true, type: 'number', canBeUsedToMatch: false },
  { id: 'fit_category', displayName: 'fit_category', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
 ];

const fitWriteSchema = [
{ id: 'id', displayName: 'id', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
{ id: 'fit_score', displayName: 'fit_score', required: false, defaultMatch: false, display: true, type: 'number', canBeUsedToMatch: false },
{ id: 'fit_category', displayName: 'fit_category', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
{ id: 'status', displayName: 'status', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false },
{ id: 'notes', displayName: 'notes', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: false }
];

const dailyTrigger = trigger({
  type: 'n8n-nodes-base.scheduleTrigger',
  version: 1.2,
  config: {
    name: 'Daily 06:00',
    parameters: {
      rule: { interval: [{ field: 'cronExpression', expression: '0 6 * * *' }] },
      timezone: 'Africa/Lagos'
    },
    position: [200, 300]
  },
  output: [{}]
});

const readSettings = node({
  type: 'n8n-nodes-base.googleSheets',
  version: 4.7,
  config: {
    name: 'Read Settings',
    parameters: {
      resource: 'sheet',
      operation: 'read',
      documentId: sheetDoc,
      sheetName: { __rl: true, mode: 'name', value: SETTINGS_TAB },
      options: {}
    },
    credentials: { googleSheetsOAuth2Api: sheetsCred },
    position: [420, 300]
  },
  output: [{ key: 'source_url', value: 'https://www.jobsregion.com/category/job/remote-job/', description: 'Category page URL' }]
});

const readProcessed = node({
  type: 'n8n-nodes-base.googleSheets',
  version: 4.7,
  config: {
    name: 'Read Processed Posts',
    parameters: {
      resource: 'sheet',
      operation: 'read',
      documentId: sheetDoc,
      sheetName: { __rl: true, mode: 'name', value: PROCESSED_TAB },
      options: {}
    },
    credentials: { googleSheetsOAuth2Api: sheetsCred },
    alwaysOutputData: true,
    position: [640, 300]
  },
  output: [{ post_url: 'https://www.jobsregion.com/remote-job-at-example/', post_title: 'Remote Job at Example', date_first_scraped: '2026-11-25 06:00', last_checked: '2026-11-25 06:00', position_count: 2, needs_review_count: 0, parse_notes: '' }]
});

const readConfig = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Read Config',
    parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: readConfigCode },
    position: [860, 300]
  },
  output: [{ page: 1, url: 'https://www.jobsregion.com/category/job/remote-job/', http_timeout_ms: 30000, max_pages: 10 }]
});

const discoveryLoop = splitInBatches({
  version: 3,
  config: {
    name: 'Discovery Loop',
    parameters: { batchSize: 1, options: {} },
    position: [1080, 300]
  },
  output: [{ page: 1, url: 'https://www.jobsregion.com/category/job/remote-job/', http_timeout_ms: 30000, max_pages: 10 }]
});

const fetchListing = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.5,
  config: {
    name: 'Fetch Listing Page N',
    parameters: {
      method: 'GET',
      url: expr('{{ $json.url }}'),
      sendHeaders: true,
      specifyHeaders: 'keypair',
      headerParameters: { parameters: [
        { name: 'User-Agent', value: USER_AGENT },
        { name: 'Accept', value: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' }
      ] },
      options: {
        timeout: expr('{{ $json.http_timeout_ms }}'),
        redirect: { redirect: { followRedirects: true, maxRedirects: 5 } },
        response: { response: { fullResponse: true, neverError: false, responseFormat: 'text' } }
      }
    },
    retryOnFail: true,
    maxTries: 5,
    waitBetweenTries: 5000,
    onError: 'continueRegularOutput',
    position: [1300, 300]
  },
  output: [{ data: '<html>listing</html>', headers: {}, statusCode: 200 }]
});

const extractLinks = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Extract Post Links',
    parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: extractLinksCode },
    position: [1520, 300]
  },
  output: [{ page: 1, status: 200, links_found: 10, new_links: 10 }]
});

const filterNew = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Filter New Posts',
    parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: filterNewCode },
    position: [1740, 300]
  },
  output: [{ post_url: 'https://www.jobsregion.com/remote-job-at-example/', http_timeout_ms: 30000 }]
});

const paceListing = node({
  type: 'n8n-nodes-base.wait',
  version: 1.1,
  config: {
    name: 'Pace Listing',
    parameters: { resume: 'timeInterval', amount: 3, unit: 'seconds' },
    position: [1630, 440]
  },
  output: [{ page: 1, status: 200, links_found: 10, new_links: 10 }]
});

const pacePosts = node({
  type: 'n8n-nodes-base.wait',
  version: 1.1,
  config: {
    name: 'Pace Posts',
    parameters: { resume: 'timeInterval', amount: 3, unit: 'seconds' },
    position: [2290, 440]
  },
  output: [{ post_url: 'https://www.jobsregion.com/remote-job-at-example/', http_timeout_ms: 30000 }]
});

const fetchLoop = splitInBatches({
  version: 3,
  config: {
    name: 'Fetch Loop',
    parameters: { batchSize: 1, options: {} },
    position: [1960, 300]
  },
  output: [{ post_url: 'https://www.jobsregion.com/remote-job-at-example/', http_timeout_ms: 30000 }]
});

const fetchDetail = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.5,
  config: {
    name: 'Fetch Post Detail',
    parameters: {
      method: 'GET',
      url: expr("={{ .post_url || 'https://www.jobsregion.com/robots.txt' }}"),
      sendHeaders: true,
      specifyHeaders: 'keypair',
      headerParameters: { parameters: [
        { name: 'User-Agent', value: USER_AGENT },
        { name: 'Accept', value: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' }
      ] },
      options: {
        timeout: expr('{{ $json.http_timeout_ms }}'),
        redirect: { redirect: { followRedirects: true, maxRedirects: 5 } },
        response: { response: { fullResponse: true, neverError: false, responseFormat: 'text' } }
      }
    },
    retryOnFail: true,
    maxTries: 5,
    waitBetweenTries: 5000,
    onError: 'continueRegularOutput',
    position: [2180, 300]
  },
  output: [{ data: '<html>post</html>', headers: {}, statusCode: 200 }]
});

const parsePositions = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Parse Positions',
    parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: parseCode },
    position: [2400, 300]
  },
  output: [{ _kind: 'position', id: '0123456789abcdef', date_scraped: '2026-11-25', source_post_url: 'https://www.jobsregion.com/remote-job-at-example/', company: 'Example', position_title: 'Support Engineer', remote_status: 'remote', eligibility_notes: '', category: 'Engineering', deadline: 'Not Specified', job_description: '...', requirements: '...', apply_link: 'https://jobs.ashbyhq.com/example/123', ats_vendor: 'ashby', apply_link_confidence: 'high', status: 'new', notes: '', post_url: 'https://www.jobsregion.com/remote-job-at-example/', post_title: 'Remote Jobs at Example', post_position_count: 1, post_needs_review_count: 0, post_parse_notes: '', post_stamp: '2026-11-25 06:00' }]
});

const positionFilter = node({
  type: 'n8n-nodes-base.filter',
  version: 2.2,
  config: {
    name: 'Position Rows Only',
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' },
        conditions: [{ leftValue: expr('{{ $json._kind }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'position' }],
        combinator: 'and'
      }
    },
    position: [2620, 200]
  },
  output: [{ _kind: 'position', id: '0123456789abcdef', date_scraped: '2026-11-25', source_post_url: 'https://www.jobsregion.com/remote-job-at-example/', company: 'Example', position_title: 'Support Engineer', remote_status: 'remote', eligibility_notes: '', category: 'Engineering', deadline: 'Not Specified', job_description: '...', requirements: '...', apply_link: 'https://jobs.ashbyhq.com/example/123', ats_vendor: 'ashby', apply_link_confidence: 'high', status: 'new', notes: '' }]
});

const appendPositions = node({
  type: 'n8n-nodes-base.googleSheets',
  version: 4.7,
  config: {
    name: 'Append Positions',
    parameters: {
      resource: 'sheet',
      operation: 'append',
      documentId: sheetDoc,
      sheetName: { __rl: true, mode: 'name', value: POSITIONS_TAB },
      columns: {
        mappingMode: 'defineBelow',
        value: {
          id: expr('{{ $json.id }}'),
          date_scraped: expr('{{ $json.date_scraped }}'),
          source_post_url: expr('{{ $json.source_post_url }}'),
          company: expr('{{ $json.company }}'),
          position_title: expr('{{ $json.position_title }}'),
          remote_status: expr('{{ $json.remote_status }}'),
          eligibility_notes: expr('{{ $json.eligibility_notes }}'),
          category: expr('{{ $json.category }}'),
          deadline: expr('{{ $json.deadline }}'),
          job_description: expr('{{ $json.job_description }}'),
          requirements: expr('{{ $json.requirements }}'),
          apply_link: expr('{{ $json.apply_link }}'),
          ats_vendor: expr('{{ $json.ats_vendor }}'),
          apply_link_confidence: expr('{{ $json.apply_link_confidence }}'),
          status: expr('{{ $json.status }}'),
          notes: expr('{{ $json.notes }}'),
          fit_score: expr('{{ $json.fit_score }}'),
          fit_category: expr('{{ $json.fit_category }}')
        },
        schema: positionsSchema
      },
      options: {}
    },
    credentials: { googleSheetsOAuth2Api: sheetsCred },
    position: [2840, 200]
  },
  output: [{ success: true }]
});

const appendProcessed = node({
  type: 'n8n-nodes-base.googleSheets',
  version: 4.7,
  config: {
    name: 'Append Processed Post',
    parameters: {
      resource: 'sheet',
      operation: 'append',
      documentId: sheetDoc,
      sheetName: { __rl: true, mode: 'name', value: PROCESSED_TAB },
      columns: {
        mappingMode: 'defineBelow',
        value: {
          post_url: expr('{{ $json.post_url }}'),
          post_title: expr('{{ $json.post_title }}'),
          date_first_scraped: expr('{{ $json.post_stamp }}'),
          last_checked: expr('{{ $json.post_stamp }}'),
          position_count: expr('{{ $json.post_position_count }}'),
          needs_review_count: expr('{{ $json.post_needs_review_count }}'),
          parse_notes: expr('{{ $json.post_parse_notes }}')
        },
        schema: processedSchema
      },
      options: {}
    },
    credentials: { googleSheetsOAuth2Api: sheetsCred },
    executeOnce: true,
    position: [3060, 300]
  },
  output: [{ success: true }]
});

const aggregateStats = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Aggregate Stats',
    parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: aggregateCode },
    alwaysOutputData: true,
    position: [3280, 300]
  },
  output: [{ key: 'last_run', value: '2026-11-25 06:10:00 Africa/Lagos' }]
});

const updateSettings = node({
  type: 'n8n-nodes-base.googleSheets',
  version: 4.7,
  config: {
    name: 'Update Settings',
    parameters: {
      resource: 'sheet',
      operation: 'update',
      documentId: sheetDoc,
      sheetName: { __rl: true, mode: 'name', value: SETTINGS_TAB },
      columns: {
        mappingMode: 'defineBelow',
        matchingColumns: ['key'],
        value: {
          key: expr('{{ $json.key }}'),
          value: expr('{{ $json.value }}')
        },
        schema: readColumnsSchema
      },
      options: {}
    },
    credentials: { googleSheetsOAuth2Api: sheetsCred },
    position: [3500, 300]
  },
  output: [{ success: true }]
});

const fitGoldenCode = `const cases = [
 { id: 'golden-qa-manual', position_title: 'Manual QA Engineer (Remote)', company: 'ChipMango', job_description: 'Test consumer hardware, write bug reports, run regression suites.', requirements: 'Attention to detail, hardware curiosity, clear writing.', remote_status: 'remote', eligibility_notes: 'All Countries', category: 'QA' },
 { id: 'golden-rlhf', position_title: 'AI Data Annotator', company: 'Mindrift', job_description: 'Evaluate model outputs for quality and safety.', requirements: 'Strong English, analytical thinking.', remote_status: 'remote', eligibility_notes: 'EMEA time zones', category: 'AI' },
 { id: 'golden-sales', position_title: 'Senior Account Executive', company: 'Cloudfirm', job_description: 'Own a 2M quota, close enterprise deals.', requirements: '5 years closing experience, hunter mentality.', remote_status: 'remote', eligibility_notes: '', category: 'Sales' },
 { id: 'golden-onsite', position_title: 'Support Engineer', company: 'Localshop', job_description: 'Work from our Lagos office supporting hardware customers.', requirements: 'On-site presence required.', remote_status: 'onsite', eligibility_notes: 'Lagos, Nigeria', category: 'Support' },
 { id: 'golden-go', position_title: 'Senior Backend Engineer Go/K8s', company: 'Deepstack', job_description: 'Own Go microservices on Kubernetes at scale.', requirements: '6 years Go, deep K8s, distributed systems.', remote_status: 'remote', eligibility_notes: '', category: 'Engineering' }
];
return cases.map(function (c) { return { json: c }; });`;

const fitGoldenExpect = `const expect = { 'golden-qa-manual': 'pursue', 'golden-rlhf': 'pursue', 'golden-sales': 'drop', 'golden-onsite': 'drop', 'golden-go': 'drop' };
const items = $input.all();
let pass = 0;
let fail = 0;
const fails = [];
for (const it of items) {
 const j = it.json || {};
 const e = expect[String(j.id || '')];
 if (e == null) continue;
 if (String(j.fit_category || '') === e) pass += 1;
 else { fail += 1; fails.push(String(j.id || '') + ':got=' + String(j.fit_category || '') + ':want=' + e); }
}
return [{ json: { golden_pass: pass, golden_fail: fail, golden_fails: fails.slice(0, 10).join('; '), golden_agreement: items.length ? Math.round(pass / items.length * 100) + '%' : 'n/a' } }];`;

const logComplete = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Log Complete',
    parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: logCompleteCode },
    position: [3720, 300]
  },
  output: [{ summary: 'Remote Job Tracker run: pages=2 posts_processed=0 positions=0 needs_review=0 duplicates_skipped=0 posts_failed=0 stop_reason=none', finished_at: '2026-11-25 06:10:00 Africa/Lagos' }]
});

const fitGate = node({
 type: 'n8n-nodes-base.code',
 version: 2,
 config: {
  name: 'Fit Gate',
  parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: fitGateCode },
  position: [3940, 300]
 },
 output: [{ fit_enabled: true, model: 'claude-haiku-4-5', per_run: 25 }]
});

const readUnscored = node({
 type: 'n8n-nodes-base.googleSheets',
 version: 4.7,
 config: {
  name: 'Read Unscored',
  parameters: {
   resource: 'sheet',
   operation: 'read',
   documentId: sheetDoc,
   sheetName: { __rl: true, mode: 'name', value: POSITIONS_TAB },
   filtersUI: { values: [{ lookupColumn: 'status', lookupValue: 'new' }] },
   combineFilters: 'AND',
   options: {}
  },
  credentials: { googleSheetsOAuth2Api: sheetsCred },
  alwaysOutputData: true,
  position: [4160, 300]
 },
 output: [{ id: '0123456789abcdef', position_title: 'Support Engineer', company: 'Example', job_description: '...', requirements: '...', remote_status: 'remote', eligibility_notes: '', category: 'Engineering', status: 'new', notes: '' }]
});

const fitBatch = node({
 type: 'n8n-nodes-base.code',
 version: 2,
 config: {
  name: 'Fit Batch',
  parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: fitBatchCode },
  position: [4380, 300]
 },
 output: [{ batch_size: 1, batch_index: 0, batch_count: 1 }]
});

const scoreLoop = splitInBatches({
 version: 3,
 config: {
  name: 'Score Loop',
  parameters: { batchSize: 1, options: {} },
  position: [4600, 300]
 },
 output: [{ batch_size: 1, batch_index: 0, batch_count: 1 }]
});

const anthropicCred = newCredential('Anthropic account');

const scorePosition = node({
 type: '@n8n/n8n-nodes-langchain.anthropic',
 version: 1,
 config: {
  name: 'Score Position',
  parameters: {
   resource: 'text',
   operation: 'message',
   modelId: { __rl: true, mode: 'id', value: 'claude-haiku-4-5' },
   messages: { values: [{ role: 'user', content: expr('=Score these positions, JSON array only: {{ JSON.stringify($json.batch) }}') }] },
   options: { maxTokens: 2000, temperature: 0, system: FIT_SYSTEM_PROMPT + ' Per item include the same id plus fit_score 0-100 integer, fit_category pursue or review or drop, reasoning one short sentence in plain words.' }
  },
  credentials: { anthropicApi: anthropicCred },
  retryOnFail: true,
  maxTries: 3,
  waitBetweenTries: 5000,
  onError: 'continueRegularOutput',
  position: [4820, 300]
 },
 output: [{ text: '[{"id":"0123456789abcdef","fit_score":75,"fit_category":"pursue","reasoning":"Test"}]' }]
});

const validateFit = node({
 type: 'n8n-nodes-base.code',
 version: 2,
 config: {
  name: 'Validate Fit',
  parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: validateFitCode },
  position: [5040, 300]
 },
 output: [{ id: '0123456789abcdef', fit_score: 75, fit_category: 'pursue', status: 'scored', notes: 'fit: pursue 75 - Test' }]
});

const paceFit = node({
 type: 'n8n-nodes-base.wait',
 version: 1.1,
 config: {
  name: 'Pace Fit',
  parameters: { amount: 3 },
  position: [5040, 480]
 },
 output: [{ id: '0123456789abcdef', fit_score: 75, fit_category: 'pursue', status: 'scored', notes: 'fit note' }]
});

const fitEnabled = ifElse({
 version: 2.4,
 config: {
  name: 'Fit Enabled?',
  parameters: {
   conditions: {
    combinator: 'and',
    options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
    conditions: [{ leftValue: expr('{{ $json.fit_enabled }}'), operator: { operation: 'equals', type: 'boolean' }, rightValue: true }]
   }
  },
  position: [3940, 120]
 },
 output: [{ fit_enabled: true }]
});

const hasBatch = ifElse({
 version: 2.4,
 config: {
  name: 'Has Batch?',
  parameters: {
   conditions: {
    combinator: 'and',
    options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
    conditions: [{ leftValue: expr('{{ $json.has_batch }}'), operator: { operation: 'equals', type: 'boolean' }, rightValue: true }]
   }
  },
  position: [4380, 120]
 },
 output: [{ has_batch: true, batch_size: 1 }]
});

const writeFitBack = node({
 type: 'n8n-nodes-base.googleSheets',
 version: 4.7,
 config: {
  name: 'Write Fit Back',
  parameters: {
   resource: 'sheet',
   operation: 'update',
   documentId: sheetDoc,
   sheetName: { __rl: true, mode: 'name', value: POSITIONS_TAB },
   columns: {
    mappingMode: 'defineBelow',
    matchingColumns: ['id'],
    value: {
     id: expr('{{ $json.id }}'),
     fit_score: expr('{{ $json.fit_score }}'),
     fit_category: expr('{{ $json.fit_category }}'),
     status: expr('{{ $json.status }}'),
     notes: expr('{{ $json.notes }}')
    },
    schema: fitWriteSchema
   },
   options: {}
  },
  credentials: { googleSheetsOAuth2Api: sheetsCred },
  position: [5260, 300]
 },
 output: [{ success: true }]
});

const updateFitStats = node({
 type: 'n8n-nodes-base.googleSheets',
 version: 4.7,
 config: {
  name: 'Update Fit Stats',
  parameters: {
   resource: 'sheet',
   operation: 'update',
   documentId: sheetDoc,
   sheetName: { __rl: true, mode: 'name', value: SETTINGS_TAB },
   columns: {
    mappingMode: 'defineBelow',
    matchingColumns: ['key'],
    value: {
     key: expr('{{ $json.key }}'),
     value: expr('{{ $json.value }}')
    },
    schema: readColumnsSchema
   },
   options: {}
  },
  credentials: { googleSheetsOAuth2Api: sheetsCred },
  position: [5480, 480]
 },
 output: [{ success: true }]
});

const fitStats = node({
type: 'n8n-nodes-base.code',
version: 2,
config: {
name: 'Fit Stats',
parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: fitStatsCode },
position: [5260, 480]
},
output: [
{ key: 'fit_scored_last_run', value: '5' },
{ key: 'fit_pursue_last_run', value: '2' },
{ key: 'fit_review_last_run', value: '1' },
{ key: 'fit_drop_last_run', value: '2' }
]
});

const fitRows = node({
type: 'n8n-nodes-base.code',
version: 2,
config: {
name: 'Fit Rows',
parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: fitRowsCode },
position: [5150, 300]
},
output: [{ id: '0123456789abcdef', fit_score: 75, fit_category: 'pursue', status: 'scored', notes: 'fit: pursue 75 - Test' }]
});

const logFit = node({
 type: 'n8n-nodes-base.code',
 version: 2,
 config: {
  name: 'Log Fit',
  parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: fitLogCode },
  position: [5480, 390]
 },
 output: [{ summary: 'Fit scoring: enabled=true scored=0 pursue=0 review=0 drop=0 blocked=none', finished_at: '2026-11-25 06:10:00 Africa/Lagos' }]
});

export default workflow('remote-job-tracker', 'Remote Job Tracker')
  .group('Config read', [readSettings, readProcessed, readConfig], {
    description: 'Reads Settings keys and already processed post URLs, then builds the page list'
  })
  .group('Positions write', [positionFilter, appendPositions], {
    description: 'Appends one Positions row per parsed position'
  })
  .group('Fit scoring', [fitGate, fitEnabled, readUnscored, fitBatch, hasBatch, scoreLoop, scorePosition, validateFit, paceFit, fitRows, writeFitBack, fitStats, updateFitStats, logFit], {
  description: 'Scores new positions with the model and writes fit verdicts back'
 })
 .group('Run stats', [aggregateStats, updateSettings, logComplete], {
    description: 'Computes run counts and status, writes Settings, logs a one line summary'
  })
  .add(dailyTrigger)
  .to(readSettings)
  .to(readProcessed)
  .to(readConfig)
  .to(discoveryLoop.onEachBatch(
    fetchListing.to(extractLinks.to(paceListing.to(nextBatch(discoveryLoop))))
  ).onDone(
    filterNew.to(
      fetchLoop
        .onEachBatch(
          fetchDetail
            .to(parsePositions)
            .to(positionFilter.to(appendPositions))
        )
        .onDone(
          aggregateStats.to(updateSettings.to(logComplete))
        )
    )
  ))
  .add(parsePositions.output(0).to(appendProcessed))
  .add(fetchDetail.output(0).to(pacePosts.to(nextBatch(fetchLoop))))
  .add(logComplete.to(fitGate.to(fitEnabled.onTrue(readUnscored.to(fitBatch.to(hasBatch.onTrue(scoreLoop.onEachBatch(scorePosition.to(validateFit.to(paceFit.to(nextBatch(scoreLoop))))).onDone(fitRows.to(writeFitBack.to(fitStats.to(updateFitStats.to(logFit)))))).onFalse(fitStats.to(updateFitStats.to(logFit)))))))))
 .add(fitEnabled.onFalse(fitStats.to(updateFitStats.to(logFit))));
