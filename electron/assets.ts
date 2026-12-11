import { app } from 'electron';
import path from 'node:path';
export function asset(name:string) {
  return path.join(app.isPackaged?process.resourcesPath:app.getAppPath(),'assets',name);
}
