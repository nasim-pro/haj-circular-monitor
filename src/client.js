import makeWASocket, {
    DisconnectReason,
    fetchLatestBaileysVersion,
    useMultiFileAuthState
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import path from 'path';
import qrcode from 'qrcode-terminal';

/*
 * Never retry a failed connection forever. After this many
 * consecutive reconnect attempts we give up and let the caller
 * fail, instead of looping for hours.
 */
const MAX_RECONNECT_ATTEMPTS = 3;
const RECONNECT_DELAY_MS = 1000;

let sock = null;
let isConnected = false;
let connectionPromise = null;
let isShuttingDown = false;
let reconnectAttempts = 0;

function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Initializes and connects to WhatsApp.
 *
 * Each top-level call gets a fresh retry budget. Retries
 * triggered by the connection itself share that budget.
 *
 * @returns {Promise<import('@whiskeysockets/baileys').WASocket>}
 */
export async function connectToWhatsApp() {
    if (sock && isConnected) {
        return sock;
    }

    if (connectionPromise) {
        return connectionPromise;
    }

    isShuttingDown = false;
    reconnectAttempts = 0;

    return connect();
}

function connect() {
    if (connectionPromise) {
        return connectionPromise;
    }

    connectionPromise = new Promise(async (resolve, reject) => {
        try {
            const { state, saveCreds } =
                await useMultiFileAuthState(
                    path.resolve('src/auth')
                );

            /*
             * WhatsApp Web changes frequently. Ask Baileys for the
             * current web version instead of relying on the version
             * bundled with the library, which can become stale and
             * cause the registration handshake to fail.
             */
            let version;

            try {
                ({ version } = await fetchLatestBaileysVersion());
            } catch (error) {
                console.warn(
                    `[${new Date().toISOString()}] Could not fetch the latest WhatsApp Web version; ` +
                    `using the Baileys default.`,
                    error?.message || error
                );
            }

            sock = makeWASocket({
                auth: state,
                ...(version ? { version } : {}),
                defaultQueryTimeoutMs: undefined,
            });

            sock.ev.on('creds.update', saveCreds);

            sock.ev.on(
                'connection.update',
                async (update) => {
                    const {
                        connection,
                        lastDisconnect,
                        qr
                    } = update;

                    if (qr) {
                        console.log(
                            `\n [${new Date().toISOString()}]📱 Scan the QR code below using Linked Devices on WhatsApp:`
                        );

                        qrcode.generate(qr, {
                            small: true
                        });
                    }

                    if (connection === 'close') {
                        isConnected = false;

                        /*
                         * If we intentionally closed the socket,
                         * DO NOT reconnect.
                         */
                        if (isShuttingDown) {
                            sock = null;
                            connectionPromise = null;

                            console.log(
                                `[${new Date().toISOString()}] ✅ WhatsApp connection closed.`
                            );

                            return;
                        }

                        const shouldReconnect =
                            lastDisconnect?.error instanceof Boom
                                ? lastDisconnect.error.output?.statusCode !==
                                DisconnectReason.loggedOut
                                : true;

                        const closedSocket = sock;

                        sock = null;
                        connectionPromise = null;

                        if (!shouldReconnect) {
                            console.log(
                                `[${new Date().toISOString()}] ❌ Connection closed. You are logged out.`
                            );

                            reject(
                                new Error(
                                    `[${new Date().toISOString()}] Logged out of WhatsApp.`
                                )
                            );

                            return;
                        }

                        reconnectAttempts += 1;

                        if (reconnectAttempts > MAX_RECONNECT_ATTEMPTS) {
                            /*
                             * Make sure the failed socket cannot keep
                             * the process alive with internal timers.
                             */
                            isShuttingDown = true;

                            try {
                                closedSocket?.end(undefined);
                            } catch (error) {
                                // The socket is already closed.
                            }

                            console.error(
                                `[${new Date().toISOString()}] ❌ Connection closed. ` +
                                `Giving up after ${MAX_RECONNECT_ATTEMPTS} reconnect attempts.`
                            );

                            reject(
                                new Error(
                                    `[${new Date().toISOString()}] WhatsApp connection failed ` +
                                    `after ${MAX_RECONNECT_ATTEMPTS} reconnect attempts.`
                                )
                            );

                            return;
                        }

                        console.log(
                            `[${new Date().toISOString()}] 🔄 Connection closed. ` +
                            `Reconnecting... (attempt ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})`
                        );

                        await delay(RECONNECT_DELAY_MS);

                        if (isShuttingDown) {
                            return;
                        }

                        connect()
                            .then(resolve)
                            .catch(reject);
                    } else if (connection === 'open') {
                        console.log(
                            `[${new Date().toISOString()}] ✅ WhatsApp connection successfully opened!`
                        );

                        reconnectAttempts = 0;
                        isConnected = true;

                        resolve(sock);
                    }
                }
            );
        } catch (err) {
            connectionPromise = null;
            reject(err);
        }
    });

    return connectionPromise;
}

/**
 * Closes the WhatsApp connection intentionally.
 *
 * This is used by one-shot scripts such as the Haj
 * circular monitor, where the process should terminate
 * after sending the notification.
 */
export function closeWhatsApp() {
    isShuttingDown = true;
    isConnected = false;

    if (sock) {
        try {
            sock.end(undefined);
        } catch (error) {
            console.error(
                'Error while closing WhatsApp connection:',
                error
            );
        }
    }

    sock = null;
    connectionPromise = null;
}

/**
 * Retrieves the current active socket instance.
 *
 * @returns {import('@whiskeysockets/baileys').WASocket|null}
 */
export function getSocket() {
    return sock;
}
