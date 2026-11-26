# docs/node_groups.md

## Canvas groups for Remote Job Tracker

Node groups do not survive a workflow re-import (confirmed empirically on the Scholarship Tracker, 2026-11-19). Re-apply the groups below after every re-import using the n8n MCP `update_workflow` tool with a single `setNodeGroups` operation. `setNodeGroups` replaces the entire group set in one call, it is not additive. Always pass all groups together in one call, never one at a time.

Status: no node groups exist yet. The Phase 1 workflow is specced but not built. Create the group definitions here the moment the first node group is added, in the same change, and do not let this file drift from `workflows/Remote Job Tracker.json`.

Constraint reminder (from the Scholarship Tracker): each group must be a strict single-entry, single-exit chain. This graph has a real loop (discovery pagination and the fetch loop), so broader "whole phase" groupings will be rejected by n8n. Check the actual connections before proposing a grouping.
