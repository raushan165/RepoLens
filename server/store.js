import fs from 'node:fs/promises'
import { randomUUID } from 'node:crypto'

export async function initStore(uri) {
  if (uri) {
    const { default: mongoose } = await import('mongoose')
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 })
    const Repo = mongoose.model(
      'Repository',
      new mongoose.Schema({ _id: String, name: String, payload: String }),
    )
    return {
      list: async () =>
        (await Repo.find({}, 'name').lean()).map(({ _id, name }) => ({
          id: _id,
          name,
        })),
      read: async (id) =>
        JSON.parse((await Repo.findById(id).lean())?.payload || 'null'),
      save: (r) =>
        Repo.replaceOne(
          { _id: r.id },
          { _id: r.id, name: r.name, payload: JSON.stringify(r) },
          { upsert: true },
        ),
      remove: (id) => Repo.deleteOne({ _id: id }),
    }
  }
  await fs.mkdir('data', { recursive: true, mode: 0o700 })
  // The local server is the sole writer. Keep only one active snapshot.
  const names = new Map()
  let active
  const read = async (id, activate = true) => {
    if (active?.id === id) return active
    try {
      const repo = JSON.parse(await fs.readFile('data/' + id + '.json', 'utf8'))
      names.set(id, repo.name)
      if (activate) active = repo
      return repo
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
  }
  return {
    read,
    list: async () => {
      const result = []
      for (const f of await fs.readdir('data'))
        if (/^[0-9a-f-]{36}\.json$/.test(f)) {
          const id = f.slice(0, -5)
          if (!names.has(id)) await read(id, false)
          if (names.has(id)) result.push({ id, name: names.get(id) })
        }
      return result
    },
    save: async (r) => {
      const tmp = 'data/' + randomUUID() + '.tmp'
      await fs.writeFile(tmp, JSON.stringify(r), { mode: 0o600 })
      await fs.rename(tmp, 'data/' + r.id + '.json')
      names.set(r.id, r.name)
      active = r
    },
    remove: async id => {
      await fs.rm('data/' + id + '.json', { force: true })
      names.delete(id)
      if (active?.id === id) active = undefined
    },
  }
}
