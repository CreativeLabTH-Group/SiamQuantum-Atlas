---
title: Profiles, Teams & Rankings
description: Manage public researcher profiles, follow peers, collaborate in teams, and understand leaderboard scoring and medals.
order: 1
section: community
updated: 2026-12-18
---

SiamQuantum Atlas connects researchers through public profiles, team collaboration, follower networks, and global rankings derived from benchmark placements, medals, and published datasets.

## Public Researcher Profiles (`/u/:handle`)

Every user has a public profile accessible at `/u/:handle` (or by user ID via `/api/researchers/:id`, which matches `id` or case-insensitive `handle`). Signing in and visiting `/profile` redirects to your own `/u/:handle` page.

A researcher profile exposes:

- **Identity & activity**: `display_name`, `handle`, `organization`, `focus`, `avatar_url`, `bio`, `website_url`, `joined_at`, and a coarse `last_seen_bucket` (`today`, `this week`, `this month`, or `a while ago`). Private fields such as `email` are never returned.
- **Public work tabs**: approved `public` datasets, models, notebooks, published courses, accepted teams, joined competitions, leaderboard placements, approved corpus submissions (`local_submitted_data`), and earned medals.
- **Owner / Admin visibility**: when viewing your own profile (`is_me: true`) or as an administrator, private or pending items (`datasets` excluded from public list, `models`, `notebooks`, and `draft` courses) are also included.

You can update your `handle`, `display_name`, `organization`, `focus`, `bio`, and `website_url` from `/settings/profile` (`PATCH /api/profile`).

## Following Researchers

Signed-in users can follow or unfollow other researchers from their profile page:

- `POST /api/researchers/:id/follow` adds a follow relationship (`INSERT OR IGNORE` into `user_follows`).
- `DELETE /api/researchers/:id/follow` removes it.
- Both endpoints return `{ following, followers_count }` and are rate-limited to **60 requests per 60 seconds** per user.
- Attempting to follow yourself returns HTTP `400` (`cannot_follow_self`).

## Teams and Invites

Teams let multiple researchers compete together on benchmarks and competitions while sharing a team leaderboard entry.

### Creating and Managing a Team

- **Create a team**: `POST /api/teams` with a `name` (2–120 characters). The server generates a unique `slug` and adds you as `owner` with `status: "accepted"`.
- **View your teams**: `GET /api/teams/mine` returns all teams where your membership status is `accepted` or `invited`, along with accepted members.
- **Public team page**: `GET /api/teams/:id` (accepts numeric ID or `slug`) lists accepted members, participated benchmarks/competitions, and team submissions.
- **Update or delete**: Only the team `owner` can rename (`PATCH /api/teams/:id`) or delete (`DELETE /api/teams/:id`) a team.

### Inviting, Responding, and Leaving

- **Invite a member**: Team owners call `POST /api/teams/:id/invite` with `identifier`, `user_id`, `email`, or `display_name`. The server looks up the user in `local_users`, sets their membership status to `invited`, and creates a `team_invite` notification.
- **Accept or decline**: Invited users call `POST /api/teams/:id/respond` with `action: "accept"` or `"decline"`.
- **Leave a team**: Members can leave via `POST /api/teams/:id/leave`. Team owners cannot leave (`409`, `team_owner_cannot_leave`) and must delete the team instead.

> [!NOTE]
> On a benchmark or competition leaderboard (`GET /api/benchmarks/:slug/leaderboard`), submissions made with a `team_id` are grouped by team (`team:<team_id>`), whereas individual submissions are grouped by user (`user:<user_id>`). Each team or user appears once with their best scored submission.

## Rankings and Medals

SiamQuantum Atlas computes two complementary ranking views and awards medals from benchmark placements.

### Benchmark Medals

Medals are awarded per non-draft benchmark based on each user's best scored submission (`syncMedalsForAll` in `server/src/routes/community.ts`):

| Placement | Medal Tier |
| --- | --- |
| Rank `#1` | `gold` |
| Ranks `#2` – `#3` | `silver` |
| Ranks `#4` – `#10` | `bronze` |

Ties are broken by earliest `created_at` timestamp, then lowest `submission_id`. Newly awarded medals trigger a `medal_awarded` notification.

### Global Rankings

- **Medal-based User Rankings** (`GET /api/rankings/users`): Ranks all users by total points:
  - Gold medal: **100 pts**
  - Silver medal: **50 pts**
  - Bronze medal: **20 pts**
  - Public approved dataset: **10 pts** each
  - Ties break by `gold_medals DESC`, `silver_medals DESC`, then `user.id ASC`.
- **Researcher Leaderboard** (`GET /api/leaderboards/researchers`): Ranks active researchers (users with at least one public approved dataset or scored non-draft benchmark submission) using placement points (`100` for 1st, `60` for 2nd, `35` for 3rd, `max(5, 25 - (placement - 1) * 2)` for 4th+) plus **10 pts** per public approved dataset.

> [!TIP]
> Ensure your submissions are scored (`status = 'scored'`) on published benchmarks and your datasets have `visibility = 'public'` and `moderation_status = 'approved'` so they count toward global rankings.
