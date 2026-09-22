import { readFileSync, readdirSync, existsSync } from 'fs';
import { extname } from 'path';
export class NodeFSAdapter {
    async readFile(path) {
        try {
            if (!existsSync(path)) {
                return null;
            }
            return readFileSync(path, 'utf-8');
        }
        catch {
            return null;
        }
    }
    async exists(path) {
        return existsSync(path);
    }
    async readDir(path) {
        try {
            if (!existsSync(path)) {
                return [];
            }
            return readdirSync(path).filter(f => {
                const ext = extname(f);
                return ext === '.yaml' || ext === '.yml';
            });
        }
        catch {
            return [];
        }
    }
}
