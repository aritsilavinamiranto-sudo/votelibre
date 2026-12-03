import { createHmac, randomBytes, randomInt } from 'crypto';
import { config } from '../config';

export const normalizeNui = (nui: string) => String(nui).trim().toUpperCase();
/** HMAC-SHA256 du NUI avec un secret serveur : stable (anti-doublon) mais inexploitable sans le secret. */
export const nuiHash = (nui: string) => createHmac('sha256', config.nuiPepper).update(normalizeNui(nui)).digest('hex');
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sans 0/O/1/I/L
export const newSessionCode = () => 'MEN-' + Array.from({ length: 5 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
export const newReceipt = () => 'VL-' + randomBytes(4).toString('hex').toUpperCase();
