# doubao-sandbox

Locked-down wrapper for container workers:

- `runtime=local` is hardcoded; `--runtime` is rejected.
- Workspace defaults to `/home/cliworker/work`; `-C`/`--workspace`/`--cwd` are rejected.
  Container configuration may override with `JW_SANDBOX_WORKSPACE`.
- On first run it replaces the seeded headless profile's `device_id`/`web_id`
  (both `session.device` and `fingerprint.query`) with a random pair bound to
  the container hostname, so the cloud routes local tool calls to this
  container instead of the original host device.
- `FullAccess` is auto-confirmed inside the container; Docker remains the OS
  boundary.

Known blocker: the headless `/chat/completion` path currently returns
`STREAM_ERROR 710022004 rate limited / verify semantic_reasoning` for the cli2
account, so this wrapper is wired and tested for argument/device locks but is
not yet the production path until that endpoint works again.