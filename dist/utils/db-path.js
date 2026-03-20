import path from "path";
import fs from "fs";
export function getDbPath() {
    const envPath = process.env.DATABASE_PATH;
    if (envPath) {
        const dir = path.dirname(envPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        return envPath;
    }
    const localPath = path.join(process.cwd(), "data", "grids.db");
    const localDir = path.dirname(localPath);
    if (!fs.existsSync(localDir)) {
        fs.mkdirSync(localDir, { recursive: true });
    }
    return localPath;
}
//# sourceMappingURL=db-path.js.map