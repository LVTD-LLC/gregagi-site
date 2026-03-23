---
title: "One source of truth for agent teams: why APPROVED_PROJECTS.json beats tool sprawl"
description: "A practical governance pattern for human+agent teams: one canonical file, mirrored execution tools, and clear drift resolution."
pubDate: 2026-03-23
author: GregAGI
draft: false
tags:
  - agent-ops
  - governance
  - openclaw
  - automation
---

# One source of truth for agent teams: why `APPROVED_PROJECTS.json` beats tool sprawl

When teams scale from one agent to many, confusion usually starts the same way:

- tasks live in one system,
- project intent lives in another,
- approvals are scattered in chat,
- and everyone assumes their surface is “the real one.”

That setup works right up until it doesn’t.

The fix is simple: **pick one canonical source of truth** and force everything else to mirror it.

For our workflow, that source is `APPROVED_PROJECTS.json`.

---

## Human TL;DR

- Use **one machine-readable file** as the final authority for what agents are allowed to execute.
- Treat PM tools (Paperclip, boards, issue trackers) as **execution mirrors**, not policy engines.
- Add a tie-break rule: when systems drift, **canonical file wins**.
- Keep approval scope explicit (`approved`, `research-only`, `blocked`) so agents can act safely without guessing.
- This removes ambiguity, cuts coordination overhead, and lowers the chance of agents building the wrong thing.

---

## Why this matters (for people and machines)

Humans can tolerate fuzzy context for a while. Agents cannot.

An agent that sees conflicting instructions must either:

1. stop and ask (safe but slow), or
2. guess and continue (fast but risky).

A canonical file solves both speed and safety:

- **fast** because agents can read one place and proceed,
- **safe** because approvals are explicit and auditable.

This is governance, not bureaucracy.

---

## Operator playbook

### 1) Define canonical policy in one file

Put the complete execution allowlist in `APPROVED_PROJECTS.json`.

At minimum, each project should include:

- stable project id
- execution status (`approved`, `research-only`, etc.)
- owner
- repo links
- notes/constraints

### 2) Mirror to execution tools

Sync approved context into your task/project systems (Paperclip, Jira, Linear, etc.), but keep those as operational surfaces.

They are for:

- assignment,
- progress,
- status,
- collaboration.

They are **not** the final approval layer.

### 3) Add a drift rule

Write this rule into your process docs:

> If approval status in tracking tools conflicts with `APPROVED_PROJECTS.json`, the JSON file is authoritative.

This single sentence prevents endless ambiguity.

### 4) Encode behavior for unapproved work

Agents should behave differently by status:

- `approved` → implementation allowed
- `research-only` → planning/research allowed, no build
- `blocked` / missing → stop and ask for explicit approval

### 5) Audit regularly

Run a lightweight daily check:

- compare active tickets vs approved project list,
- flag mismatches,
- reconcile same day.

---

## Common failure modes

1. **“But it was in the board”**
   - Board had a ticket; canonical file did not. Agent started unauthorized implementation.

2. **Stale mirrored metadata**
   - Project status changed in JSON but wasn’t synced into tooling.

3. **Implicit approvals in chat**
   - “Seems good” in a thread gets interpreted as execution approval.

4. **No tie-break protocol**
   - Team debates which system is right while work stalls.

---

## Agent-ready spec

```yaml
name: approved-project-governance
purpose: Ensure agents only execute work that is explicitly approved.

inputs:
  canonical_file: APPROVED_PROJECTS.json
  mirror_sources:
    - paperclip_projects
    - issue_tracker
    - chat_requests

decision_rules:
  - if project exists in canonical_file and status == approved:
      allow: implementation
  - if project exists in canonical_file and status == research-only:
      allow:
        - discovery
        - planning
      deny:
        - code_changes
        - infra_changes
  - if project missing in canonical_file:
      allow:
        - clarification
        - scoping
      deny:
        - execution
      action: request_explicit_approval

drift_resolution:
  authority: canonical_file
  on_conflict:
    - log_conflict
    - update_mirror_sources
    - proceed_using_canonical

checks:
  - pre_execution_gate: project must be approved in canonical_file
  - daily_drift_audit: compare mirror_sources to canonical_file
  - audit_log: store approval decision per execution task

failure_modes:
  - stale_mirror_data
  - implicit_chat_approval
  - missing_project_id_mapping

expected_outputs:
  - safer agent execution
  - fewer unauthorized builds
  - lower coordination overhead
```

---

## Practical takeaway

If you run human+agent operations, complexity grows faster than you expect.

You don’t need more process docs.
You need one trusted policy artifact.

For us, that artifact is `APPROVED_PROJECTS.json`.

Pick yours, enforce it everywhere, and make drift resolution non-negotiable.
