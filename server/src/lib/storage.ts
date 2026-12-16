import { AwsClient } from 'aws4fetch'
import type { AppContext, R2BucketLike } from '../db/client'

export type StorageBody = Blob | ArrayBuffer | Uint8Array | ReadableStream

export interface StoredObject {
  body: ReadableStream
  contentType: string
}

export interface ObjectStorage {
  put(key: string, body: StorageBody, contentType: string): Promise<void>
  get(key: string): Promise<StoredObject | null>
  delete(key: string): Promise<void>
}

function createBindingStorage(bucket: R2BucketLike): ObjectStorage {
  return {
    async put(key, body, contentType) {
      await bucket.put(key, body, { httpMetadata: { contentType } })
    },
    async get(key) {
      const object = await bucket.get(key)
      if (!object) return null
      return {
        body: object.body,
        contentType: object.httpMetadata?.contentType ?? 'application/octet-stream',
      }
    },
    async delete(key) {
      await bucket.delete(key)
    },
  }
}

function safeKey(key: string): string {
  const segments = key.split('/').filter(Boolean)
  const invalid = segments.some(
    (segment) => segment === '.' || segment === '..' || segment.includes('\\') || segment.includes('\0')
  )
  if (!segments.length || invalid) {
    throw new Error('Invalid storage key.')
  }
  return segments.join('/')
}

function contentTypeFromKey(key: string): string {
  const extension = key.slice(key.lastIndexOf('.') + 1).toLowerCase()
  const known: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
  }
  return known[extension] ?? 'application/octet-stream'
}

async function bodyToBytes(body: StorageBody): Promise<Uint8Array> {
  if (body instanceof Uint8Array) return body
  if (body instanceof ArrayBuffer) return new Uint8Array(body)
  if (body instanceof Blob) return new Uint8Array(await body.arrayBuffer())
  return new Uint8Array(await new Response(body).arrayBuffer())
}

function createLocalStorage(rootDir: string): ObjectStorage {
  const metaSuffix = '.meta.json'

  async function resolvePath(key: string): Promise<string> {
    const { join } = await import('node:path')
    return join(rootDir, safeKey(key))
  }

  return {
    async put(key, body, contentType) {
      const [{ mkdir, writeFile }, { dirname }] = await Promise.all([
        import('node:fs/promises'),
        import('node:path'),
      ])
      const target = await resolvePath(key)
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, await bodyToBytes(body))
      await writeFile(`${target}${metaSuffix}`, JSON.stringify({ contentType }))
    },
    async get(key) {
      const { readFile } = await import('node:fs/promises')
      const target = await resolvePath(key)
      let bytes: Uint8Array
      try {
        bytes = new Uint8Array(await readFile(target))
      } catch (error) {
        if ((error as { code?: string }).code === 'ENOENT') return null
        throw error
      }

      let contentType = contentTypeFromKey(key)
      const meta = await readFile(`${target}${metaSuffix}`, 'utf8')
        .then((raw) => JSON.parse(raw) as { contentType?: string })
        .catch(() => null)
      if (meta?.contentType) contentType = meta.contentType

      return {
        body: new Response(bytes).body as ReadableStream,
        contentType,
      }
    },
    async delete(key) {
      const { rm } = await import('node:fs/promises')
      const target = await resolvePath(key)
      await rm(target, { force: true })
      await rm(`${target}${metaSuffix}`, { force: true })
    },
  }
}

function defaultLocalStorageRoot(): string {
  const configured = process.env.STORAGE_LOCAL_PATH
  if (configured) return configured

  const sqlitePath =
    process.env.SQLITE_PATH ??
    new URL('../../../data/processed/siamquantum_atlas.db', import.meta.url).pathname
  const separator = Math.max(sqlitePath.lastIndexOf('/'), sqlitePath.lastIndexOf('\\'))
  const base = separator >= 0 ? sqlitePath.slice(0, separator) : '.'
  return `${base}/storage`
}

function createS3Storage(
  accountId: string,
  accessKeyId: string,
  secretAccessKey: string,
  bucket: string
): ObjectStorage {
  const client = new AwsClient({
    accessKeyId,
    secretAccessKey,
    service: 's3',
    region: 'auto',
  })

  const objectUrl = (key: string) => {
    const encoded = key
      .split('/')
      .map((segment) => encodeURIComponent(segment))
      .join('/')
    return `https://${accountId}.r2.cloudflarestorage.com/${bucket}/${encoded}`
  }

  return {
    async put(key, body, contentType) {
      const response = await client.fetch(objectUrl(key), {
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        body: body as never,
      })
      if (!response.ok) {
        throw new Error(`R2 upload failed (${response.status}).`)
      }
    },
    async get(key) {
      const response = await client.fetch(objectUrl(key))
      if (response.status === 404) return null
      if (!response.ok) {
        throw new Error(`R2 download failed (${response.status}).`)
      }
      return {
        body: response.body as ReadableStream,
        contentType: response.headers.get('content-type') ?? 'application/octet-stream',
      }
    },
    async delete(key) {
      const response = await client.fetch(objectUrl(key), { method: 'DELETE' })
      if (!response.ok && response.status !== 404) {
        throw new Error(`R2 delete failed (${response.status}).`)
      }
    },
  }
}

export function getStorage(c: AppContext): ObjectStorage | null {
  const env = c.env ?? {}
  if (env.STORAGE) return createBindingStorage(env.STORAGE)

  const accountId = env.R2_ACCOUNT_ID ?? process.env.R2_ACCOUNT_ID
  const accessKeyId = env.R2_ACCESS_KEY_ID ?? process.env.R2_ACCESS_KEY_ID
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY ?? process.env.R2_SECRET_ACCESS_KEY
  const bucket = env.R2_BUCKET ?? process.env.R2_BUCKET ?? 'qatlas-storage'

  if (accountId && accessKeyId && secretAccessKey) {
    return createS3Storage(accountId, accessKeyId, secretAccessKey, bucket)
  }

  if ('Bun' in globalThis) {
    return createLocalStorage(env.STORAGE_LOCAL_PATH ?? defaultLocalStorageRoot())
  }

  return null
}
