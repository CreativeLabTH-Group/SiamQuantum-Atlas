import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { Database } from 'bun:sqlite'
import { app } from '../app'
import { setLocalSqlExecutor } from '../db/client'
import { createBunSqliteExecutor, ensureSqliteSchema } from '../db/sqlite'

const database = new Database(':memory:')
let userSeq = 0

beforeAll(() => {
  ensureSqliteSchema(database)
  setLocalSqlExecutor(createBunSqliteExecutor(database))
})

afterAll(() => {
  setLocalSqlExecutor(undefined)
  database.close()
})

async function registerUser(prefix: string, role: 'user' | 'admin' = 'user') {
  userSeq += 1
  const email = `${prefix}-${Date.now()}-${userSeq}@example.com`
  const res = await app.request('/api/auth/local/register', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': `10.1.0.${userSeq}`,
    },
    body: JSON.stringify({ email, password: 'testpass123', display_name: `${prefix}-name` }),
  })
  const body = (await res.json()) as any
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
  const userId = body.data.user.id as string
  if (role === 'admin') {
    database.run(`UPDATE local_users SET role = 'admin' WHERE id = ?`, [userId])
  }
  return { cookie, userId, email }
}

describe('researcher and team profile routes', () => {
  it('returns enriched researcher profile with visibility guards, counts, teams, competitions, and medal benchmark refs', async () => {
    const owner = await registerUser('owner')
    const other = await registerUser('other')
    const admin = await registerUser('admin', 'admin')
    const now = new Date().toISOString()

    // Datasets (1 public approved, 1 private)
    database.run(
      `INSERT INTO datasets (slug, owner_id, title, domain, license, visibility, moderation_status, created_at, updated_at)
       VALUES (?, ?, ?, 'quantum-nlp', 'CC-BY-4.0', 'public', 'approved', ?, ?)`,
      ['pub-ds', owner.userId, 'Public Dataset', now, now]
    )
    database.run(
      `INSERT INTO datasets (slug, owner_id, title, domain, license, visibility, moderation_status, created_at, updated_at)
       VALUES (?, ?, ?, 'quantum-nlp', 'CC-BY-4.0', 'private', 'approved', ?, ?)`,
      ['priv-ds', owner.userId, 'Private Dataset', now, now]
    )
    database.run(
      `UPDATE datasets SET featured = 1, download_count = 5, description = 'Public dataset description' WHERE slug = 'pub-ds'`
    )

    // Models (1 public approved, 1 private)
    database.run(
      `INSERT INTO models (slug, owner_id, title, visibility, moderation_status, created_at, updated_at)
       VALUES (?, ?, ?, 'public', 'approved', ?, ?)`,
      ['pub-model', owner.userId, 'Public Model', now, now]
    )
    database.run(
      `INSERT INTO models (slug, owner_id, title, visibility, moderation_status, created_at, updated_at)
       VALUES (?, ?, ?, 'private', 'approved', ?, ?)`,
      ['priv-model', owner.userId, 'Private Model', now, now]
    )

    // Notebooks (1 public approved, 1 private)
    database.run(
      `INSERT INTO notebooks (slug, owner_id, title, visibility, moderation_status, created_at, updated_at)
       VALUES (?, ?, ?, 'public', 'approved', ?, ?)`,
      ['pub-nb', owner.userId, 'Public Notebook', now, now]
    )
    database.run(
      `INSERT INTO notebooks (slug, owner_id, title, visibility, moderation_status, created_at, updated_at)
       VALUES (?, ?, ?, 'private', 'approved', ?, ?)`,
      ['priv-nb', owner.userId, 'Private Notebook', now, now]
    )

    // Courses (1 published, 1 draft)
    database.run(
      `INSERT INTO courses (slug, owner_id, title, status, created_at, updated_at)
       VALUES (?, ?, ?, 'published', ?, ?)`,
      ['pub-course', owner.userId, 'Published Course', now, now]
    )
    database.run(
      `INSERT INTO courses (slug, owner_id, title, status, created_at, updated_at)
       VALUES (?, ?, ?, 'draft', ?, ?)`,
      ['draft-course', owner.userId, 'Draft Course', now, now]
    )
    const pubCourse = database.query(`SELECT id FROM courses WHERE slug = 'pub-course'`).get() as { id: number }
    database.run(
      `INSERT INTO course_lessons (course_id, slug, title, content_md, sort_order, created_at, updated_at)
       VALUES (?, 'lesson-1', 'Lesson One', 'Body', 1, ?, ?)`,
      [pubCourse.id, now, now]
    )

    // Team + accepted membership + invited membership
    database.run(
      `INSERT INTO teams (slug, name, owner_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
      ['quantum-crew', 'Quantum Crew', owner.userId, now, now]
    )
    const teamRow = database.query(`SELECT id FROM teams WHERE slug = 'quantum-crew'`).get() as { id: number }
    database.run(
      `INSERT INTO team_members (team_id, user_id, role, status, invited_by, created_at, updated_at)
       VALUES (?, ?, 'owner', 'accepted', ?, ?, ?)`,
      [teamRow.id, owner.userId, owner.userId, now, now]
    )
    database.run(
      `INSERT INTO teams (slug, name, owner_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
      ['invited-only', 'Invited Only', other.userId, now, now]
    )
    const invitedTeam = database.query(`SELECT id FROM teams WHERE slug = 'invited-only'`).get() as { id: number }
    database.run(
      `INSERT INTO team_members (team_id, user_id, role, status, invited_by, created_at, updated_at)
       VALUES (?, ?, 'member', 'invited', ?, ?, ?)`,
      [invitedTeam.id, owner.userId, other.userId, now, now]
    )

    // Benchmarks: 1 active competition, 1 draft competition
    database.run(
      `INSERT INTO benchmarks (slug, owner_id, title, task_type, metric_name, metric_direction, status, starts_at, created_at, updated_at)
       VALUES (?, ?, ?, 'classification', 'accuracy', 'desc', 'active', ?, ?, ?)`,
      ['active-comp', owner.userId, 'Active Competition', now, now, now]
    )
    const activeComp = database.query(`SELECT id FROM benchmarks WHERE slug = 'active-comp'`).get() as { id: number }
    database.run(
      `INSERT INTO benchmarks (slug, owner_id, title, task_type, metric_name, metric_direction, status, starts_at, created_at, updated_at)
       VALUES (?, ?, ?, 'classification', 'accuracy', 'desc', 'draft', ?, ?, ?)`,
      ['draft-comp', owner.userId, 'Draft Competition', now, now, now]
    )
    const draftComp = database.query(`SELECT id FROM benchmarks WHERE slug = 'draft-comp'`).get() as { id: number }
    database.run(
      `UPDATE benchmarks SET subtitle = 'Active Subtitle', description = 'Active description', rules_text = 'Active rules' WHERE id = ?`,
      [activeComp.id]
    )

    database.run(
      `INSERT INTO competition_participants (benchmark_id, user_id, team_id, joined_at)
       VALUES (?, ?, ?, ?)`,
      [activeComp.id, owner.userId, teamRow.id, now]
    )
    database.run(
      `INSERT INTO benchmark_submissions (benchmark_id, user_id, team_id, title, artifact_key, sha256, status, created_at)
       VALUES (?, ?, ?, 'Active Submission', 'sub/key', 'abc123', 'queued', ?)`,
      [activeComp.id, owner.userId, teamRow.id, now]
    )
    database.run(
      `INSERT INTO competition_participants (benchmark_id, user_id, team_id, joined_at)
       VALUES (?, ?, ?, ?)`,
      [draftComp.id, owner.userId, null, now]
    )

    // Medal for active competition
    database.run(
      `INSERT INTO user_medals (user_id, source_type, source_id, tier, title, awarded_at)
       VALUES (?, 'benchmark', ?, 'gold', 'Active Competition (#1)', ?)`,
      [owner.userId, activeComp.id, now]
    )

    // 404 for unknown researcher
    const missingRes = await app.request('/api/researchers/nonexistent-id')
    expect(missingRes.status).toBe(404)

    // Public viewer
    const pubRes = await app.request(`/api/researchers/${owner.userId}`, {
      headers: { Cookie: other.cookie },
    })
    expect(pubRes.status).toBe(200)
    const pubData = ((await pubRes.json()) as any).data
    expect(pubData.datasets).toHaveLength(1)
    expect(pubData.datasets[0].slug).toBe('pub-ds')
    expect(pubData.datasets[0].description).toBe('Public dataset description')
    expect(pubData.datasets[0].visibility).toBe('public')
    expect(pubData.datasets[0].moderation_status).toBe('approved')
    expect(pubData.datasets[0].featured).toBe(true)
    expect(pubData.datasets[0].updated_at).toBe(now)
    expect(pubData.datasets[0].download_count).toBe(5)
    expect(pubData.datasets[0].owner_id).toBe(owner.userId)
    expect(pubData.datasets[0].cover_image_url).toBeNull()
    expect(pubData.models).toHaveLength(1)
    expect(pubData.models[0].slug).toBe('pub-model')
    expect(pubData.models[0].owner_id).toBe(owner.userId)
    expect(pubData.models[0].updated_at).toBe(now)
    expect(pubData.models[0].cover_image_url).toBeNull()
    expect(pubData.notebooks).toHaveLength(1)
    expect(pubData.notebooks[0].slug).toBe('pub-nb')
    expect(pubData.notebooks[0].owner_id).toBe(owner.userId)
    expect(pubData.notebooks[0].owner_name).toBe(pubData.researcher.display_name)
    expect(pubData.notebooks[0].cover_image_url).toBeNull()
    expect(pubData.courses).toHaveLength(1)
    expect(pubData.courses[0].slug).toBe('pub-course')
    expect(pubData.courses[0].owner_id).toBe(owner.userId)
    expect(pubData.courses[0].owner_name).toBe(pubData.researcher.display_name)
    expect(typeof pubData.courses[0].lesson_count).toBe('number')
    expect(pubData.courses[0].lesson_count).toBe(1)
    expect(pubData.courses[0].cover_image_url).toBeNull()
    expect(pubData.teams).toHaveLength(1)
    expect(pubData.teams[0].role).toBe('owner')
    expect(pubData.teams[0].member_count).toBe(1)
    expect(pubData.teams[0].updated_at).toBe(now)
    expect(pubData.teams[0].cover_image_url).toBeNull()
    expect(pubData.competitions).toHaveLength(1)
    expect(pubData.competitions[0].benchmark.kind).toBe('competition')
    expect(pubData.competitions[0].benchmark.slug).toBe('active-comp')
    expect(pubData.competitions[0].task_type).toBe('classification')
    expect(pubData.competitions[0].metric_name).toBe('accuracy')
    expect(pubData.competitions[0].metric_direction).toBe('desc')
    expect(pubData.competitions[0].description).toBe('Active description')
    expect(pubData.competitions[0].subtitle).toBe('Active Subtitle')
    expect(pubData.competitions[0].rules_text).toBe('Active rules')
    expect(typeof pubData.competitions[0].participant_count).toBe('number')
    expect(pubData.competitions[0].participant_count).toBe(1)
    expect(typeof pubData.competitions[0].submission_count).toBe('number')
    expect(pubData.competitions[0].submission_count).toBe(1)
    expect(pubData.competitions[0].owner_id).toBe(owner.userId)
    expect(pubData.competitions[0].joined).toBe(true)
    expect(pubData.competitions[0].cover_image_url).toBeNull()
    expect(pubData.competitions.some((item: any) => item.slug === 'draft-comp')).toBe(false)
    expect(pubData.medals).toHaveLength(1)
    expect(pubData.medals[0].benchmark.id).toBe(activeComp.id)
    expect(pubData.counts).toEqual({
      datasets: 1,
      models: 1,
      notebooks: 1,
      courses: 1,
      competitions: 1,
      teams: 1,
    })

    // Self viewer sees private/draft items too
    const selfRes = await app.request(`/api/researchers/${owner.userId}`, {
      headers: { Cookie: owner.cookie },
    })
    expect(selfRes.status).toBe(200)
    const selfData = ((await selfRes.json()) as any).data
    expect(selfData.datasets).toHaveLength(2)
    expect(selfData.datasets.map((dataset: any) => dataset.slug).sort()).toEqual(['priv-ds', 'pub-ds'])
    expect(selfData.datasets.every((dataset: any) => typeof dataset.featured === 'boolean')).toBe(true)
    expect(selfData.datasets.every((dataset: any) => dataset.cover_image_url === null)).toBe(true)
    expect(selfData.models).toHaveLength(2)
    expect(selfData.notebooks).toHaveLength(2)
    expect(selfData.courses).toHaveLength(2)
    expect(selfData.competitions).toHaveLength(2)
    expect(selfData.counts.datasets).toBe(2)
    expect(selfData.counts.models).toBe(2)
    expect(selfData.counts.notebooks).toBe(2)
    expect(selfData.counts.courses).toBe(2)
    expect(selfData.counts.competitions).toBe(2)

    // Admin viewer sees all items too
    const adminRes = await app.request(`/api/researchers/${owner.userId}`, {
      headers: { Cookie: admin.cookie },
    })
    expect(adminRes.status).toBe(200)
    const adminData = ((await adminRes.json()) as any).data
    expect(adminData.datasets).toHaveLength(2)
    expect(adminData.datasets.map((dataset: any) => dataset.slug).sort()).toEqual(['priv-ds', 'pub-ds'])
    expect(adminData.models).toHaveLength(2)
    expect(adminData.courses).toHaveLength(2)
    expect(adminData.counts.datasets).toBe(2)

    for (const payload of [pubData, selfData, adminData]) {
      const serialized = JSON.stringify(payload)
      expect(serialized).not.toContain('@example.com')
      expect(serialized).not.toContain('email')
      expect(serialized).not.toContain('password_hash')
      expect(serialized).not.toContain('last_seen_at')
    }
  })

  it('returns public team details with members, participated benchmarks/competitions, submissions, and 404 when missing', async () => {
    const owner = await registerUser('team-owner')
    const member = await registerUser('team-member')
    const invited = await registerUser('team-invited')
    const now = new Date().toISOString()

    const missingRes = await app.request('/api/teams/999999')
    expect(missingRes.status).toBe(404)

    database.run(
      `INSERT INTO teams (slug, name, owner_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
      ['qatlas-team', 'QAtlas Team', owner.userId, now, now]
    )
    const team = database.query(`SELECT id FROM teams WHERE slug = 'qatlas-team'`).get() as { id: number }

    database.run(
      `INSERT INTO team_members (team_id, user_id, role, status, invited_by, created_at, updated_at)
       VALUES (?, ?, 'owner', 'accepted', ?, ?, ?)`,
      [team.id, owner.userId, owner.userId, now, now]
    )
    database.run(
      `INSERT INTO team_members (team_id, user_id, role, status, invited_by, created_at, updated_at)
       VALUES (?, ?, 'member', 'accepted', ?, ?, ?)`,
      [team.id, member.userId, owner.userId, now, now]
    )
    database.run(
      `INSERT INTO team_members (team_id, user_id, role, status, invited_by, created_at, updated_at)
       VALUES (?, ?, 'member', 'invited', ?, ?, ?)`,
      [team.id, invited.userId, owner.userId, now, now]
    )

    database.run(
      `INSERT INTO benchmarks (slug, owner_id, title, task_type, metric_name, metric_direction, status, starts_at, created_at, updated_at)
       VALUES (?, ?, ?, 'classification', 'accuracy', 'desc', 'active', ?, ?, ?)`,
      ['team-comp', owner.userId, 'Team Competition', now, now, now]
    )
    const comp = database.query(`SELECT id FROM benchmarks WHERE slug = 'team-comp'`).get() as { id: number }

    database.run(
      `INSERT INTO competition_participants (benchmark_id, user_id, team_id, joined_at)
       VALUES (?, ?, ?, ?)`,
      [comp.id, owner.userId, team.id, now]
    )

    database.run(
      `INSERT INTO benchmark_submissions (benchmark_id, user_id, team_id, title, artifact_key, sha256, score, status, created_at)
       VALUES (?, ?, ?, 'Team Sub 1', 'sub/1.csv', 'abc123', 0.92, 'scored', ?)`,
      [comp.id, member.userId, team.id, now]
    )

    const res = await app.request(`/api/teams/${team.id}`)
    expect(res.status).toBe(200)
    const data = ((await res.json()) as any).data
    expect(data.id).toBe(team.id)
    expect(data.name).toBe('QAtlas Team')
    expect(data.created_at).toBe(now)
    expect(data.members).toHaveLength(2)
    expect(data.members.map((m: any) => m.user_id)).toEqual([owner.userId, member.userId])
    expect(data.members[0].role).toBe('owner')
    expect(data.members[0].joined_at).toBe(now)
    expect(data.competitions).toHaveLength(1)
    expect(data.competitions[0].id).toBe(comp.id)
    expect(data.competitions[0].kind).toBe('competition')
    expect(data.benchmarks).toHaveLength(1)
    expect(data.submissions).toHaveLength(1)
    expect(data.submissions[0].score).toBe(0.92)
    expect(data.submissions[0].status).toBe('scored')
    expect(data.submissions[0].submitter.id).toBe(member.userId)
    expect(data.submissions[0].benchmark.id).toBe(comp.id)
  })
})

describe('expanded discussions, search, and mine filters', () => {
  it('supports all discussion target types with existence/visibility checks and real links', async () => {
    const owner = await registerUser('disc-owner')
    const other = await registerUser('disc-other')
    const now = new Date().toISOString()
    const ins = (sql: string, args: unknown[]) => database.run(sql, args as any)
    ins(`INSERT INTO models (slug, owner_id, title, visibility, moderation_status, created_at, updated_at) VALUES ('dm', ?, 'M', 'public', 'approved', ?, ?)`, [owner.userId, now, now])
    ins(`INSERT INTO notebooks (slug, owner_id, title, visibility, moderation_status, created_at, updated_at) VALUES ('dn', ?, 'N', 'public', 'approved', ?, ?)`, [owner.userId, now, now])
    ins(`INSERT INTO notebooks (slug, owner_id, title, visibility, moderation_status, created_at, updated_at) VALUES ('dn-priv', ?, 'NP', 'private', 'approved', ?, ?)`, [owner.userId, now, now])
    ins(`INSERT INTO courses (slug, owner_id, title, created_at, updated_at) VALUES ('dc', ?, 'C', ?, ?)`, [owner.userId, now, now])
    ins(`INSERT INTO teams (slug, name, owner_id, created_at, updated_at) VALUES ('dt', 'DT', ?, ?, ?)`, [owner.userId, now, now])
    const id = (t: string, slug: string) => (database.query(`SELECT id FROM ${t} WHERE slug = ?`).get(slug) as any).id as number
    const targets: [string, number, string][] = [
      ['model', id('models', 'dm'), '/models/dm#discussions'],
      ['notebook', id('notebooks', 'dn'), '/notebooks/dn#discussions'],
      ['course', id('courses', 'dc'), '/courses/dc#discussions'],
      ['team', id('teams', 'dt'), `/teams/${id('teams', 'dt')}#discussions`],
    ]
    for (const [type, targetId, link] of targets) {
      const post = await app.request('/api/discussions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: other.cookie },
        body: JSON.stringify({ target_type: type, target_id: targetId, title: 'Hi', body: 'Body' }),
      })
      expect(post.status).toBe(201)
      const thread = ((await post.json()) as any).data.thread
      const list = await app.request(`/api/discussions?target_type=${type}&target_id=${targetId}`)
      expect(list.status).toBe(200)
      expect(((await list.json()) as any).data.threads.length).toBe(1)
      const reply = await app.request(`/api/discussions/${thread.id}/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: owner.cookie },
        body: JSON.stringify({ body: 'Reply' }),
      })
      expect(reply.status).toBe(201)
      const notif = database.query(`SELECT link FROM notifications WHERE user_id = ? AND kind = 'discussion_reply' ORDER BY id DESC LIMIT 1`).get(other.userId) as any
      expect(notif.link).toBe(link)
    }
    // missing and private targets
    const missing = await app.request('/api/discussions?target_type=team&target_id=999999')
    expect(missing.status).toBe(404)
    const priv = await app.request(`/api/discussions?target_type=notebook&target_id=${id('notebooks', 'dn-priv')}`)
    expect(priv.status).toBe(404)
    const privPost = await app.request('/api/discussions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie: other.cookie },
      body: JSON.stringify({ target_type: 'notebook', target_id: id('notebooks', 'dn-priv'), title: 'x', body: 'y' }),
    })
    expect(privPost.status).toBe(404)
  })

  it('searches teams and researchers by q/limit without leaking email; notebooks mine=1', async () => {
    const u = await registerUser('zebraquark')
    database.run(`UPDATE local_users SET organization = 'Quarkonium Labs' WHERE id = ?`, [u.userId])
    const now = new Date().toISOString()
    database.run(`INSERT INTO teams (slug, name, owner_id, created_at, updated_at) VALUES ('zq-1', 'Zebraquark Team', ?, ?, ?)`, [u.userId, now, now])
    database.run(`INSERT INTO teams (slug, name, owner_id, created_at, updated_at) VALUES ('zq-2', 'Zebraquark Two', ?, ?, ?)`, [u.userId, now, now])

    const r = await app.request('/api/researchers?q=Quarkonium')
    const rb = (await r.json()) as any
    expect(r.status).toBe(200)
    expect(rb.data.items.some((i: any) => i.id === u.userId)).toBe(true)
    expect(JSON.stringify(rb)).not.toContain('@example.com')
    expect(rb.data.items.every((i: any) => !('email' in i))).toBe(true)

    const t = await app.request('/api/teams?q=zebraquark&limit=1')
    const tb = (await t.json()) as any
    expect(t.status).toBe(200)
    expect(tb.data.items.length).toBe(1)
    const none = await app.request('/api/teams?q=nope-nothing-xyz')
    expect(((await none.json()) as any).data.items.length).toBe(0)

    database.run(`INSERT INTO notebooks (slug, owner_id, title, visibility, moderation_status, created_at, updated_at) VALUES ('mine-nb', ?, 'Mine', 'public', 'approved', ?, ?)`, [u.userId, now, now])
    const mine = await app.request('/api/notebooks?mine=1', { headers: { cookie: u.cookie } })
    const items = ((await mine.json()) as any).data.items as any[]
    expect(items.length).toBeGreaterThan(0)
    expect(items.every((i) => i.owner_id === u.userId)).toBe(true)
  })
})
