# Sherlock PoC runner

Controlled wrapper around the official `sherlock-project/sherlock` repository only.

- Sherlock: **0.16.2**
- Commit: `a38ba54fda799cd786a2ab67a50143e1a63169e6`
- Scope: one valid GitHub username, one site (`GitHub`), one execution at a time
- Excluded: bulk input, proxies, browser automation, site login and private-data collection

## Local isolated validation

```bash
python3 -m venv /tmp/sherlock-poc/venv
curl --fail https://codeload.github.com/sherlock-project/sherlock/tar.gz/a38ba54fda799cd786a2ab67a50143e1a63169e6 -o /tmp/sherlock.tar.gz
echo "a17e6381d694ae4ed0f946914a8ebf3ce3022f22fce0183ef5f518c006df5965  /tmp/sherlock.tar.gz" | sha256sum -c -
/tmp/sherlock-poc/venv/bin/pip install /tmp/sherlock.tar.gz
SHERLOCK_POC_ALLOW_LOOPBACK_WITHOUT_AUTH=1 /tmp/sherlock-poc/venv/bin/python services/sherlock-poc/runner.py
```

The unauthenticated exception works only on a loopback listener. Any non-loopback deployment refuses to start without `SHERLOCK_POC_SHARED_SECRET`.

## Backend deployment

Build this directory as an isolated container and deploy it to a Python-capable private HTTPS service. Configure the app with:

- `SHERLOCK_POC_RUNNER_URL`: the runner's HTTPS origin, without credentials or query strings.
- `SHERLOCK_POC_SHARED_SECRET`: the same strong bearer secret configured on the runner.

The app's published server runtime cannot spawn Python processes. Without a reachable deployed runner, the admin panel deliberately reports the integration as unavailable and shows the full technical error; it never substitutes sample results.

### Railway

`railway.json` selects this directory's Dockerfile and the isolated runner start command. Deploy with this directory as the service root, then generate a Railway domain on port `8765`. Configure `SHERLOCK_POC_SHARED_SECRET` on both Railway and the ClAuthor backend, and set the app's `SHERLOCK_POC_RUNNER_URL` to the generated HTTPS origin. The runner refuses public non-loopback operation without the shared secret.

Endpoints:

- `GET /health`: installation/version report.
- `POST /run`: JSON `{ "username": "sherlock-project" }`; all other fields are rejected.

Both endpoints require `Authorization: Bearer <SHERLOCK_POC_SHARED_SECRET>` outside the explicit local-only exception. Sherlock receives a minimal child environment, so runner secrets are not inherited by the subprocess.
