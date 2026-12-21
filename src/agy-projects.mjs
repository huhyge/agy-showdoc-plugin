import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function decodeFileUri(uri) {
  if (!uri || typeof uri !== 'string') return '';
  let decoded = uri;
  try {
    if (uri.startsWith('file:///')) {
      decoded = decodeURIComponent(uri.slice('file:///'.length));
    } else if (uri.startsWith('file://')) {
      decoded = decodeURIComponent(uri.slice('file://'.length));
    } else {
      decoded = decodeURIComponent(uri);
    }
  } catch {
    decoded = uri;
  }
  decoded = decoded.replace(/^\/+(?=[a-zA-Z]:)/, '');
  if (/^[a-zA-Z]:/.test(decoded)) {
    decoded = decoded.replace(/\//g, '\\').replace(/\\+$/, '');
  }
  return decoded;
}

export function listAgyProjects(configDir = path.join(os.homedir(), '.gemini', 'config')) {
  const projectsDir = path.join(configDir, 'projects');
  const projects = [];
  if (!fs.existsSync(projectsDir)) {
    return projects;
  }

  for (const file of fs.readdirSync(projectsDir)) {
    if (!file.endsWith('.json')) continue;
    try {
      const data = JSON.parse(fs.readFileSync(path.join(projectsDir, file), 'utf8'));
      if (!data?.id || data.sidecar) continue;
      const resources = Array.isArray(data.projectResources?.resources)
        ? data.projectResources.resources
        : [];
      const folders = [
        ...new Set(
          resources
            .map((r) => decodeFileUri(r?.gitFolder?.folderUri || r?.folder?.folderUri || ''))
            .filter(Boolean)
        ),
      ];
      projects.push({
        id: String(data.id),
        name: String(data.name || data.id),
        folders,
      });
    } catch {
      // Ignore malformed project JSON
    }
  }

  projects.sort((a, b) => {
    if (a.id === 'default-cli-project') return 1;
    if (b.id === 'default-cli-project') return -1;
    return b.folders.length - a.folders.length || a.name.localeCompare(b.name, 'zh-CN');
  });
  return projects;
}
