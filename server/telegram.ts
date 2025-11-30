import crypto from "crypto";

interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
}

interface ParsedInitData {
  user?: TelegramUser;
  query_id?: string;
  auth_date?: number;
  hash?: string;
}

export function parseInitData(initData: string): ParsedInitData {
  const params = new URLSearchParams(initData);
  const data: ParsedInitData = {};
  
  const userStr = params.get('user');
  if (userStr) {
    try {
      data.user = JSON.parse(userStr);
    } catch {
      // Invalid user JSON
    }
  }
  
  data.query_id = params.get('query_id') || undefined;
  data.auth_date = params.get('auth_date') ? parseInt(params.get('auth_date')!) : undefined;
  data.hash = params.get('hash') || undefined;
  
  return data;
}

export function validateTelegramInitData(initData: string, botToken: string): boolean {
  if (!initData || !botToken) {
    return false;
  }

  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    
    if (!hash) {
      return false;
    }

    // Remove hash from params and sort
    params.delete('hash');
    const dataCheckString = Array.from(params.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join('\n');

    // Create secret key from bot token
    const secretKey = crypto
      .createHmac('sha256', 'WebAppData')
      .update(botToken)
      .digest();

    // Calculate expected hash
    const expectedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');

    // Verify hash matches
    return hash === expectedHash;
  } catch (error) {
    console.error('Error validating Telegram init data:', error);
    return false;
  }
}

export function extractTelegramUser(initData: string): TelegramUser | null {
  const parsed = parseInitData(initData);
  return parsed.user || null;
}

// For development without Telegram - allow bypass if no bot token set
export function shouldBypassValidation(): boolean {
  return !process.env.TELEGRAM_BOT_TOKEN || process.env.NODE_ENV === 'development';
}
