import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function toWslPath(winPath) {
    const normalized = winPath.replace(/\\/g, "/");
    const match = normalized.match(/^([A-Za-z]):\/(.*)$/);
    if (!match) {
        return null;
    }
    const drive = match[1].toLowerCase();
    const rest = match[2];
    return `/mnt/${drive}/${rest}`;
}

function hasWsl() {
    try {
        const result = spawnSync("wsl", ["true"], { stdio: "ignore" });
        return result.status === 0;
    } catch {
        return false;
    }
}

function shellQuoteSingle(value) {
    return `'${value.replace(/'/g, `"'"'`)}'`;
}

const workspaceRoot = process.cwd();
const isWindows = process.platform === "win32";
const wslCwd = isWindows ? toWslPath(workspaceRoot) : null;
const useWsl =
    isWindows &&
    process.env.USE_WSL !== "false" &&
    process.env.NO_WSL !== "1" &&
    wslCwd !== null &&
    hasWsl();

const userArgs = process.argv.slice(2);
const baseDeployArgs =
    userArgs.length === 0
        ? ["frame"]
        : userArgs.some((arg) => !arg.startsWith("-"))
          ? userArgs
          : ["frame", ...userArgs];
function getServerRequiredPackages() {
    const hooksDir = path.join(workspaceRoot, "pb_hooks");
    if (!fs.existsSync(hooksDir)) return [];

    const pkgs = new Set();
    const walk = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(fullPath);
            } else if (entry.isFile() && /\.(js|cjs|mjs)$/.test(entry.name)) {
                const content = fs.readFileSync(fullPath, "utf8");
                const re = /\brequire\s*\(\s*(['"])([^'"]+)\1\s*\)/g;
                let match;
                while ((match = re.exec(content)) !== null) {
                    const spec = match[2];
                    if (spec.startsWith(".") || spec.startsWith("/")) continue;
                    const parts = spec.split("/");
                    const pkgName = spec.startsWith("@") && parts.length >= 2
                        ? `${parts[0]}/${parts[1]}`
                        : parts[0];
                    pkgs.add(pkgName);
                }
            }
        }
    };
    walk(hooksDir);
    return Array.from(pkgs);
}

function getProdNodeModuleIncludes() {
    const serverPkgs = getServerRequiredPackages();
    if (serverPkgs.length === 0) {
        return [];
    }

    const res = spawnSync(
        "npm",
        ["ls", "--omit=dev", "--parseable", "--all", ...serverPkgs],
        {
            cwd: workspaceRoot,
            encoding: "utf8",
            shell: isWindows,
        }
    );
    if (res.status !== 0 && !res.stdout) {
        console.warn(
            "Warning: Could not resolve production node_modules; skipping node_modules include."
        );
        return [];
    }
    const includes = new Set(["node_modules"]);
    const lines = res.stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
    for (const line of lines) {
        const rel = path.relative(workspaceRoot, line).replace(/\\/g, "/");
        if (!rel || !rel.startsWith("node_modules/")) continue;
        // Include ancestor folders (e.g. node_modules/@vue) so HashDiff preserves parent dirs
        const parts = rel.split("/");
        for (let i = 2; i < parts.length; i++) {
            includes.add(parts.slice(0, i).join("/"));
        }
        includes.add(rel);
        includes.add(`${rel}/**/*`);
    }
    return Array.from(includes);
}

const includePatterns = [
    "pb_public",
    "pb_public/**/*",
    ...getProdNodeModuleIncludes(),
];

const deployArgs = [
    ...baseDeployArgs,
    "-i",
    includePatterns.join(","),
];

// 1. Export schema snapshot before pushing
function generateSchemaSnapshot() {
    try {
        console.log("Generating schema migration snapshot...");
        const migrationsDir = path.join(workspaceRoot, "pb_migrations");
        const existingSnapshots = fs.existsSync(migrationsDir)
            ? fs.readdirSync(migrationsDir).filter((f) => f.endsWith("_collections_snapshot.js")).sort()
            : [];
        const latestBefore = existingSnapshots.length ? existingSnapshots[existingSnapshots.length - 1] : null;
        const latestBeforeContent = latestBefore ? fs.readFileSync(path.join(migrationsDir, latestBefore), "utf8") : null;

        if (useWsl) {
            const cmd = `cd ${shellQuoteSingle(wslCwd)} && echo "y" | pocketbase --dir=pb_data migrate collections`;
            spawnSync("wsl", ["bash", "-lc", cmd], { stdio: "pipe" });
        } else {
            spawnSync("pocketbase", ["--dir=pb_data", "migrate", "collections"], {
                input: "y\n",
                stdio: ["pipe", "pipe", "pipe"],
                shell: isWindows,
            });
        }

        const updatedSnapshots = fs.existsSync(migrationsDir)
            ? fs.readdirSync(migrationsDir).filter((f) => f.endsWith("_collections_snapshot.js")).sort()
            : [];
        const newSnapshot = updatedSnapshots.length ? updatedSnapshots[updatedSnapshots.length - 1] : null;

        if (newSnapshot && newSnapshot !== latestBefore) {
            const newContent = fs.readFileSync(path.join(migrationsDir, newSnapshot), "utf8");
            if (latestBeforeContent && newContent === latestBeforeContent) {
                // If identical to the previous snapshot, clean up the duplicate to keep migrations tidy
                fs.unlinkSync(path.join(migrationsDir, newSnapshot));
                console.log(`Schema is up to date (matches ${latestBefore}).`);
            } else {
                console.log(`Created new schema snapshot: ${newSnapshot}`);
            }
        } else {
            console.log("Schema migration snapshot complete.");
        }
    } catch (err) {
        console.warn("Warning: Could not generate schema snapshot:", err.message);
    }
}

// 2. Build production frontend assets so pb_public/ is fresh
function buildFrontend() {
    console.log("Building production frontend assets...");
    const res = spawnSync("npm", ["run", "build"], {
        cwd: workspaceRoot,
        stdio: "inherit",
        shell: isWindows,
        env: { ...process.env, NODE_ENV: "production" },
    });
    if (res.error) {
        console.error("Error: Failed to run production frontend build:", res.error.message);
        process.exit(1);
    }
    if (res.status !== 0) {
        console.error(`Error: Production frontend build exited with status ${res.status}. Aborting push.`);
        process.exit(res.status ?? 1);
    }
    const prodEntry = path.join(workspaceRoot, "pb_public", "index.html");
    if (!fs.existsSync(prodEntry)) {
        console.error("Error: Production build output missing (pb_public/index.html not found). Aborting push.");
        process.exit(1);
    }
}

// Execute pre-deploy steps
generateSchemaSnapshot();
buildFrontend();

// 3. Deploy via Phio
let command;
let args;
let options;

if (isWindows) {
    if (useWsl) {
        const targetArgs = deployArgs.map(shellQuoteSingle).join(" ");
        const deployCmd = `cd ${shellQuoteSingle(wslCwd)} && npx -y -p node@24 phio deploy ${targetArgs} 2>&1`;
        command = "wsl";
        args = ["bash", "-lc", deployCmd];
        options = {
            stdio: ["inherit", "pipe", "pipe"],
        };
    } else {
        const targetArgs = deployArgs.join(" ");
        command = `npx -y -p node@24 phio deploy ${targetArgs}`;
        args = [];
        options = {
            cwd: workspaceRoot,
            shell: true,
            stdio: ["inherit", "pipe", "pipe"],
        };
    }
} else {
    command = "npx";
    args = ["-y", "-p", "node@24", "phio", "deploy", ...deployArgs];
    options = {
        cwd: workspaceRoot,
        stdio: ["inherit", "pipe", "pipe"],
    };
}

const child = spawn(command, args, options);

let stdout = "";
let stderr = "";

child.stdout.on("data", (chunk) => {
    process.stdout.write(chunk);
    stdout += chunk.toString();
});

child.stderr.on("data", (chunk) => {
    process.stderr.write(chunk);
    stderr += chunk.toString();
});

child.on("close", (code) => {
    const combined = `${stdout}\n${stderr}`;
    const deployDone = combined.includes("Deploy done!");
    const hasErrorBanner = combined.includes("an error occurred");

    if (code !== 0 && deployDone && !hasErrorBanner) {
        process.exit(0);
    }

    process.exit(code ?? 1);
});

child.on("error", (err) => {
    console.error(err);
    process.exit(1);
});

process.on("SIGINT", () => {
    child.kill("SIGINT");
});
process.on("SIGTERM", () => {
    child.kill("SIGTERM");
});
