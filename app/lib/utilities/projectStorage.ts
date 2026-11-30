import type { EditSettings } from '../editor/render'

export interface CustomPreset {
  id: string
  name: string
  width: number
  height: number
  mime: string
  locked: boolean
  flatten: string
}

type Source = { blob: Blob; name: string; lastModified: number }
export type ProjectDraft = {
  version: 1
  source: Source
  savedAt: number
} & ({
  mode: 'photo'
  presetId: string
  settings: Omit<CustomPreset, 'id' | 'name'>
  edits: EditSettings
  reducePng: boolean
} | {
  mode: 'animation'
  presetId: string
  advanced: boolean
  start: number | string
  end: number | string
  fps: number
})

interface Records {
  draft: ProjectDraft | undefined
  presets: CustomPreset[]
}
const STORE = 'projects'

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('sticker-studio-projects', 1)
    let blocked = false
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onerror = () => reject(request.error)
    request.onblocked = () => {
      blocked = true
      reject(new Error('Close other Sticker Studio tabs and try again.'))
    }
    request.onsuccess = () => {
      if (blocked) request.result.close()
      else resolve(request.result)
    }
  })
}

async function access<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openDatabase()
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode)
      const result = operation(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(result.result)
      transaction.onabort = () => reject(transaction.error ?? result.error)
    })
  } finally {
    database.close()
  }
}

export function readProjectRecord<K extends keyof Records>(key: K): Promise<Records[K] | undefined> {
  return access('readonly', store => store.get(key))
}

export function writeProjectRecord<K extends keyof Records>(key: K, value: Records[K]) {
  if (value === undefined) return access('readwrite', store => store.delete(key))
  return access('readwrite', store => store.put(value, key))
}

export async function updateCustomPresets(update: (presets: CustomPreset[]) => CustomPreset[]) {
  let next: CustomPreset[] = []
  let issue: unknown
  try {
    await access('readwrite', store => {
      const request = store.get('presets')
      request.onsuccess = () => {
        try {
          next = update(request.result ?? [])
          store.put(next, 'presets')
        } catch (error) {
          issue = error
          store.transaction.abort()
        }
      }
      return request
    })
  } catch (error) {
    throw issue ?? error
  }
  return next
}
