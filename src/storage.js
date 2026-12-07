import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, "..", "data");
const CIRCULAR_STATE_FILE = path.join(DATA_DIR, "last-circular.json");
const MPUBLP_STATE_FILE = path.join(
    DATA_DIR,
    "last-mpublp-notification.json"
);
const UPPSC_STATE_FILE = path.join(
    DATA_DIR,
    "last-uppsc-notification.json"
);

async function readJsonState(filePath, fileName) {
    try {
        const content = await fs.readFile(filePath, "utf8");

        if (!content.trim()) {
            console.warn(`${fileName} is empty.`);
            return null;
        }

        return JSON.parse(content);
    } catch (error) {
        if (error.code === "ENOENT") {
            return null;
        }

        if (error instanceof SyntaxError) {
            console.warn(
                `${fileName} contains invalid JSON. Treating this as first run.`
            );

            return null;
        }

        throw error;
    }
}

async function saveJsonState(filePath, value) {
    await fs.mkdir(DATA_DIR, {
        recursive: true
    });

    await fs.writeFile(
        filePath,
        JSON.stringify(
            {
                ...value,
                checkedAt: new Date().toISOString()
            },
            null,
            2
        ),
        "utf8"
    );
}

export async function readLastCircular() {
    return readJsonState(CIRCULAR_STATE_FILE, "last-circular.json");
}

export async function saveLastCircular(circular) {
    return saveJsonState(CIRCULAR_STATE_FILE, circular);
}

export async function readLastMpublpNotification() {
    return readJsonState(
        MPUBLP_STATE_FILE,
        "last-mpublp-notification.json"
    );
}

export async function saveLastMpublpNotification(notification) {
    return saveJsonState(MPUBLP_STATE_FILE, notification);
}

export async function readLastUppscNotification() {
    return readJsonState(
        UPPSC_STATE_FILE,
        "last-uppsc-notification.json"
    );
}

export async function saveLastUppscNotification(notification) {
    return saveJsonState(UPPSC_STATE_FILE, notification);
}
