import manifest from './androidSpriteManifest.json';

export function androidSprites(catId: string): Record<string, string> {
  if (!Object.hasOwn(manifest, catId)) return {};
  const poses = manifest[catId as keyof typeof manifest];
  return Object.fromEntries(['base', ...poses].map(pose => [pose, `wv2_cat_${catId}_${pose}`]));
}
