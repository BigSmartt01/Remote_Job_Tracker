import pathlib

# Patches to apply to the live workflow via SDK rebuild:
# 1. Read Settings: add `includeOtherFields` trick not needed; instead Read Processed Posts
#    returns rows where the header row itself is a data row (row_number:2 post_url=post_url).
#    The read node already returns those; Read Config must NOT treat source_url row as data.
# 2. Read Config jsCode had an invalid regex literal `/.+$/pcBMAGe` (typo corruption from MCP proxy).
#    Fix: replace with split/join approach.
# 3. HTTP nodes: replace `options.timeout: 30000` with expression `={{ $json.http_timeout_s || 30000 }}`
#    and User-Agent header with `value: expr('{{ $json.user_agent || "Mozilla/5.0..." }}')`.
# 4. Read Processed Posts: set `alwaysOutputData: true` so empty sheet still propagates.
# 5. SplitInBatches discovery loop: onDone goes to Aggregate Stats AND Settings Rows (two done outputs).
#    Current SDK has onDone on both loops; the live graph shows Discovery Loop done -> Aggregate + Settings Rows.
#    Ensure that wiring exists.
# 6. Read Config must set `existing_post_urls_csv` from Processed Posts read (via $('Read Processed Posts').all()).
print("fix script placeholder - see sdk.js")
