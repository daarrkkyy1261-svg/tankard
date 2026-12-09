# Running the suites from a clean machine

`scripts/ci.sh` runs every suite the way a CI runner would: it fetches the released
Gno v1.8.1 binaries and a matching GNOROOT into a cache directory, then runs the four
Gno packages, the Python suites for the agent and the scripts, the secret audit, and
the web lint, tests and build. Nothing depends on a local Gno install.

```
./scripts/ci.sh
TANKARD_CI_CACHE=/tmp/ci ./scripts/ci.sh   # reuse an existing toolchain cache
```

If you fork this and want it on every push, drop this workflow in
`.github/workflows/ci.yml`. It is the same three jobs, on a stock runner.

```yaml
name: ci

on:
  push:
    branches: [main]
  pull_request:
  workflow_dispatch:

# Everything the README claims about testing runs here, on a stock GitHub
# runner with no local state: the four Gno packages with the released v1.8.1
# toolchain, the Python suites for the agent and the scripts, and the web build,
# lint and unit tests.
jobs:
  realm:
    name: gno packages and realms
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Fetch the Gno toolchain
        run: |
          set -euo pipefail
          curl -sL -o "$RUNNER_TEMP/gno" https://github.com/gnolang/gno/releases/download/v1.8.1/gno_linux_amd64
          chmod +x "$RUNNER_TEMP/gno"
          echo "$RUNNER_TEMP" >> "$GITHUB_PATH"
          git clone -q --depth 1 --branch v1.8.1 https://github.com/gnolang/gno "$RUNNER_TEMP/gno-root"
      - name: Test
        env:
          GNOROOT: ${{ runner.temp }}/gno-root
        run: |
          set -euo pipefail
          gno version
          gno test ./pm
          gno test ./realm
          gno test ./realm2
          gno test ./realm3

  scripts:
    name: agent and operator scripts
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: '3.11'
      - name: Agent decision layer
        run: python3 scripts/test_agent_core.py
      - name: No secrets in the tree
        run: ./scripts/check-secrets.sh

  web:
    name: web app
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: web
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm run lint
      - run: npm test
      - run: npm run build
```
