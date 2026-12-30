import { inspectFile } from '../src/content/resources.ts'

const paths = process.argv.slice(2)
if (!paths.length) throw new Error('Pass one or more files under public/media or public/cv.')
const files = {}
for (const path of paths) {
  if (!/^public\/(?:media\/[a-z0-9-]+\/[a-z0-9-]+\.webp|cv\/[\w-]+\.pdf)$/.test(path))
    throw new Error('Invalid media path: ' + path)
  files[path.slice('public/'.length)] = await inspectFile(path)
}
console.log(JSON.stringify(files, null, 2))
