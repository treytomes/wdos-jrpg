// Test output belongs to the checkout, not an agent-specific temporary folder.
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export function writeTestArtifact(root, name, bytes) {
  if (!name || basename(name) !== name || name === '.' || name === '..')
    throw new Error('Test artifact name must be a filename');
  const directory = join(root, '.test-artifacts');
  mkdirSync(directory, {recursive:true});
  const path = join(directory, name);
  writeFileSync(path, bytes);
  return path;
}
