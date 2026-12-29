# Rate Confirmation Reader

Reads freight rate confirmation PDFs, checks dates and totals, and sends clean loads to the TMS.

Built by Divine Iweajunwa with **Claude Code** and **n8n**.

## How it works

Reads PDF rate confirmations from email with Claude (PDF input + JSON schema), then checks them before anything reaches the TMS:
stops and dates in order, linehaul + accessorials = total, MC numbers, weight limit, a second look above a set rate, and any field Claude marks unclear.

- **all checks pass**: load is POSTed to the TMS and saved as **synced**
- **any flag, or the TMS refuses**: saved as **needs_review** and emailed to a reviewer
- a reviewer fixes `load_json` and sets status to **approved**; every 15 minutes approved loads go to the TMS

## Flow

Pink steps start the workflow. Orange steps use AI.

```mermaid
flowchart TD
  n1(["New rate confirmation"]):::trigger
  n2(["Run by hand"]):::trigger
  n3["Sample documents"]
  n4(["Every 15 minutes"]):::trigger
  n5["Settings"]
  n6["Create table"]
  n7["Prepare documents"]
  n8["Claude: read the document"]:::ai
  n9["Check the load"]
  n10{"All checks passed?"}
  n11["TMS: create load"]
  n12["Row: synced"]
  n13["Row: needs review"]
  n14["Save to table"]
  n15["Gmail: send to reviewer"]
  n16["Find approved loads"]
  n17["TMS: create approved load"]
  n18["Mark synced"]
  n19["Back to review"]
  n20["Update row"]
  n1 --> n5
  n1 --> n7
  n2 --> n3
  n3 --> n5
  n3 --> n7
  n4 --> n5
  n4 --> n16
  n5 --> n6
  n7 --> n8
  n8 --> n9
  n9 --> n10
  n10 -->|yes| n11
  n10 -->|no| n13
  n11 --> n12
  n11 --> n13
  n12 --> n14
  n13 --> n14
  n13 --> n15
  n16 --> n17
  n17 --> n18
  n17 --> n19
  n18 --> n20
  n19 --> n20
  classDef trigger fill:#fde8e4,stroke:#ea4b71,color:#1f1f1f
  classDef ai fill:#f6e7d8,stroke:#d97757,color:#1f1f1f
```

## Connections it needs

| Credential | n8n type | Used by |
| --- | --- | --- |
| Gmail (client account) | Gmail OAuth2 | New rate confirmation, Gmail: send to reviewer |
| Claude API key (x-api-key) | Header Auth | Claude: read the document |
| TMS API key | Header Auth | TMS: create load, TMS: create approved load |

## Setup

1. Download [`workflow.json`](workflow.json).
2. In n8n, create a new workflow, open the **⋯** menu and choose **Import from file**.
3. Open each step that is missing a credential and choose your own.
4. Open the **Settings** step and replace the sample company details, ids and limits.
5. Use the **Run by hand** trigger to start it with two sample documents, one clean and one with problems.
6. Check the results, then switch the workflow on.

**What to prepare:** Header Auth for Claude (`x-api-key`), Gmail OAuth2, Header Auth for your TMS. Set TMS_URL and limits in **Settings**. **Run by hand** uses two sample documents (one clean, one with problems).

The workflow was built on n8n 2.50. It comes switched off, with sample company details and no saved credentials.

## Code and tests

| File | What is in it |
| --- | --- |
| [`workflow.json`](workflow.json) | The importable workflow (20 steps) |
| [`logic.js`](logic.js) | The functions inside the Code steps |
| [`test.js`](test.js) | 7 tests on fictional sample data, with mocked API answers |

```bash
npm test
```
