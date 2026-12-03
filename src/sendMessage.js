import {
    connectToWhatsApp,
    closeWhatsApp
} from './client.js';

/**
 * Sends a text message to a specific WhatsApp number.
 *
 * @param {string} phoneNumber
 * @param {string} message
 * @returns {Promise<object>}
 */
export async function sendMessage(phoneNumber, message) {
    const sock = await connectToWhatsApp();

    const cleanNumber = phoneNumber.replace(
        /[^0-9]/g,
        ''
    );

    const jid = `${cleanNumber}@s.whatsapp.net`;

    try {
        const result = await sock.sendMessage(
            jid,
            {
                text: message
            }
        );

        console.log(
            `[${new Date().toISOString()}] 🚀 Message successfully sent to ${jid}`
        );

        /*
         * The message has been successfully handed
         * to WhatsApp. We don't need to keep the
         * WebSocket connection alive.
         */
        closeWhatsApp();

        return result;
    } catch (error) {
        console.error(
            `[${new Date().toISOString()}] ❌ Failed to send message to ${jid}:`,
            error
        );

        closeWhatsApp();

        throw error;
    }
}