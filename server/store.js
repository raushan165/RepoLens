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
  const read = async (id) => {
    try {
      return JSON.parse(await fs.readFile('data/' + id + '.json', 'utf8'))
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
          const r = await read(f.slice(0, -5))
          if (r) result.push({ id: r.id, name: r.name })
        }
      return result
    },
    save: async (r) => {
      const tmp = 'data/' + randomUUID() + '.tmp'
      await fs.writeFile(tmp, JSON.stringify(r), { mode: 0o600 })
      await fs.rename(tmp, 'data/' + r.id + '.json')
    },
    remove: (id) => fs.rm('data/' + id + '.json', { force: true }),
  }
}
