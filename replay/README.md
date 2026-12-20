# Replaying one answer

## From a receiver's machine

Use the locked packages from `npm ci --ignore-scripts` at the repository root. The paths below use their published CLI directly. No global CLI, account, vector database, hosted API or source artwork is required.

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify proof/pack/mip.receipt.json --pack proof/pack/skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite proof/pack/mip.receipt.json --pack proof/pack/skills.v5
```

To mount by hand, save the following as reader.json in a disposable directory, replacing the absolute paths. In a local stdio host, use Node as the command and pass the absolute path to `node_modules/@knolo/mcp/bin/knolo-mcp.mjs`, then `--config` and the absolute path to reader.json.

```json
{
  "agentId": "reader",
  "auditDir": "/absolute/scratch/audit",
  "maxExcerptBytes": 8192,
  "mounts": [{
    "id": "skills",
    "agents": ["reader"],
    "principal": "box:reader",
    "path": "/absolute/proof/pack/skills.v5",
    "policyPath": "/absolute/proof/pack/policy.json",
    "sha256": "42e08b8da94839385c1e7d83e150daa71848fce16ffe75710c0810b47e4453c5",
    "stateRoot": "sha256-84a6ad8438a57928b089a5c4ad442382777543dda6f2030b3856da88ce08add9"
  }]
}
```

Ask `knolo_search` for `four guard pixels still bleed third mip` on image `skills`. With the first hit's imageId, objectId and stateRoot, call `knolo_get`. Compare it to [the original](../notes/guard-phase.md). The source names in the V5 image use the staged notes/<name>/SKILL.md layout. The portable bundle covers the search. The source body check is an additional test in [session.mjs](session.mjs).

## What runs

- [pack.mjs](pack.mjs) stages exactly six notes. The files, memory and transcript roots stay empty. Knolo Box performs its normal publish checks. The box:reader principal has query and read permissions on chunks only.
- [session.mjs](session.mjs) starts the published stdio server, lists its tools, verifies the mount, checks six search and get pairs and calls receipt export with caller redaction. A redacted receipt still contains the query text. The experiment uses only public questions.
- [check.mjs](check.mjs) compares the committed verify and cite outputs with current CLI output. The returned object ID is checked in the actual search receipt. The citation binds the bundle and pack. The replay compares fresh hits and pins because timestamps and receipt IDs can change.
- [evaluate.mjs](evaluate.mjs) paints one tile and its margin white against black neighbours, physically averages groups of four pixels, then samples at a fixed corner. This tiny numerical experiment is independent of the search. Replacing the claim with a statement that four pixels are always sufficient would still leave a valid search receipt. The calculation rejects that reading.

The reference workflow follows Knolo's [pack and mount guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [portable receipt guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md). Node 24.21 on Windows was used for this example. No external service receives art or prompts.
