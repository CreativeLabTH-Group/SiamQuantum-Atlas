---
title: API Authentication
description: Create and use personal access tokens for authenticated SiamQuantum Atlas API requests from scripts, notebooks, and CI.
order: 2
section: api
updated: 2026-12-18
---

The SiamQuantum Atlas API accepts two forms of authentication:

- **Session cookie**: used by the web app in your browser.
- **Personal access token (PAT)**: used by scripts, notebooks such as Colab, and CI jobs.

Send a token in the `Authorization` header:

```http
Authorization: Bearer sqa_pat_<prefix>_<secret>
```

Tokens use the format `sqa_pat_<prefix8>_<secret43>`. The server stores only a SHA-256 hash of the full token. The full value is shown once when you create it.

## Creating a token

1. Sign in and open `/settings/api-tokens`.
2. Enter a name that identifies where the token will be used.
3. Select only the scopes the script needs.
4. Choose an expiry of 7, 30, 90, or 365 days. The default is 90 days. Non-expiring tokens are not supported.
5. Select **Generate token** and copy the value from the one-time reveal panel.

Limits:

- Maximum 10 active tokens per account.
- Expired and revoked tokens do not count toward the limit.
- Token creation is rate limited per account.

## Scopes

| Scope | Grants |
| --- | --- |
| `read` | Read your profile, notifications, and authenticated private resources. |
| `datasets:write` | Create datasets and publish dataset versions. |
| `submissions:write` | Submit research data, benchmark submissions, and categories. |
| `notebooks:write` | Create, edit, queue, fork, and delete notebooks. |
| `models:write` | Create models and publish model versions. |
| `discussions:write` | Create threads and replies, and edit discussions. |

Tokens cannot call admin endpoints, even when the token owner is an administrator. Tokens also cannot create, list, or revoke tokens. Account and workspace settings without a matching write scope, such as profile updates, avatar uploads, account deletion, teams, follows, notification read state, and course progress, require a session cookie.

## Calling the API with curl

```bash
export SQA_TOKEN="sqa_pat_ab12cd34_..."
curl -s -H "Authorization: Bearer $SQA_TOKEN" http://localhost:8766/api/auth/me
```

Scoped write example:

```bash
curl -s -X POST http://localhost:8766/api/datasets \
  -H "Authorization: Bearer $SQA_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Token-created dataset",
    "domain": "quantum-circuits",
    "license": "MIT",
    "visibility": "public"
  }'
```

Use the token value itself in the `Authorization` header. Do not also send a session cookie when testing token behavior.

## Calling the API from Python

```python
import os
import requests

base_url = "http://localhost:8766"
token = os.environ["SQA_TOKEN"]
headers = {"Authorization": f"Bearer {token}"}

me = requests.get(f"{base_url}/api/auth/me", headers=headers, timeout=30)
me.raise_for_status()
print(me.json()["data"]["user"]["email"])

response = requests.post(
    f"{base_url}/api/datasets",
    headers={**headers, "Content-Type": "application/json"},
    json={
        "title": "Token-created dataset",
        "domain": "quantum-circuits",
        "license": "MIT",
        "visibility": "public",
    },
    timeout=30,
)
response.raise_for_status()
print(response.json()["data"]["dataset"]["slug"])
```

Store `SQA_TOKEN` in an environment variable or your notebook/CI secret store. Do not paste tokens into committed files or notebook outputs.

## Revoking tokens

1. Open `/settings/api-tokens`.
2. Select **Revoke** next to the token.
3. Confirm in the dialog. Requests using the token fail with `401 token_invalid` immediately.

Other revocation paths:

- Password reset revokes all tokens for the account.
- Account deletion revokes all tokens before removing the account.
- Expired tokens are rejected automatically.

Tokens cannot revoke themselves. Use the settings page or a browser session for token management.

## Status codes and errors

| Status | Error code | Meaning |
| --- | --- | --- |
| `401` | `token_invalid` | Missing, malformed, expired, revoked, or incorrect token. |
| `403` | `insufficient_scope` | Valid token, but it lacks the scope required by the endpoint. |
| `403` | `token_admin_forbidden` | Tokens cannot call admin endpoints. |
| `403` | `token_cannot_manage_tokens` | Tokens cannot use `/api/tokens` endpoints. |
| `403` | `token_forbidden` | The endpoint is session-only and rejects tokens. |
| `429` | `rate_limited` | Request or token limit exceeded. Check the `Retry-After` header. |

Each token is limited to 120 requests per minute. Failed responses include:

```json
{
  "ok": false,
  "data": null,
  "error": {
    "code": "insufficient_scope",
    "message": "Personal access token is missing the required scope: datasets:write."
  }
}
```

## Security tips

- Create one token per script, notebook, or CI job so it can be revoked independently.
- Use the smallest scope set that works.
- Prefer 7 or 30 day expiries for temporary work.
- Treat a token like a password. Never commit it, log it, or include it in screenshots.
- Revoke a token as soon as it is no longer needed or if it may have leaked.
- Store tokens in environment variables, CI secret stores, or a secret manager.
