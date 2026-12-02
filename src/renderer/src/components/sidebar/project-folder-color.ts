const knownColors: Record<string, string> = {
  workspace: '#d4a72c',
  ecovalley: '#57ab5a',
  safure: '#4ea1d3',
  a2z: '#d97b3a',
  a2zlivestock: '#d97b3a'
}
const palette = ['#d4a72c', '#57ab5a', '#4ea1d3', '#d97b3a', '#3bb7c4', '#8b98a5']

export function projectFolderColor(name: string, identity = name): string {
  const key = name.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  let hash = 0
  for (const char of identity) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return knownColors[key] ?? palette[hash % palette.length]
}
