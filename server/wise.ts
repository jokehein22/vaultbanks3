import { Withdrawal } from "@shared/schema";

const WISE_API_URL = process.env.WISE_API_URL || 'https://api.sandbox.transferwise.tech';
const WISE_API_TOKEN = process.env.WISE_API_TOKEN;
const WISE_PROFILE_ID = process.env.WISE_PROFILE_ID;

export interface WiseQuote {
  id: string;
  sourceCurrency: string;
  targetCurrency: string;
  sourceAmount: number;
  targetAmount: number;
  rate: number;
  fee: number;
  payOut: string;
  expirationTime: string;
}

export interface WiseRecipient {
  id: number;
  profile: number;
  accountHolderName: string;
  currency: string;
  type: string;
  details: Record<string, any>;
}

export interface WiseTransfer {
  id: number;
  user: number;
  targetAccount: number;
  quoteUuid: string;
  status: string;
  rate: number;
  created: string;
  sourceCurrency: string;
  sourceValue: number;
  targetCurrency: string;
  targetValue: number;
  customerTransactionId: string;
  hasActiveIssues: boolean;
}

export interface WiseTransferStatus {
  id: number;
  status: string;
  hasActiveIssues: boolean;
  created: string;
  sourceCurrency: string;
  sourceValue: number;
  targetCurrency: string;
  targetValue: number;
}

export interface WiseBankDetails {
  accountHolderName: string;
  currency: string;
  type: string;
  details: {
    iban?: string;
    accountNumber?: string;
    routingNumber?: string;
    sortCode?: string;
    bsb?: string;
    swiftCode?: string;
    bankCode?: string;
    branchCode?: string;
    clabe?: string;
    ifscCode?: string;
    address?: {
      country: string;
      city?: string;
      postCode?: string;
      firstLine?: string;
    };
    [key: string]: any;
  };
  legalType: 'PRIVATE' | 'BUSINESS';
}

export class WiseApiError extends Error {
  status: number;
  code?: string;
  
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'WiseApiError';
    this.status = status;
    this.code = code;
  }
}

async function wiseRequest(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  endpoint: string,
  body?: any
): Promise<any> {
  if (!WISE_API_TOKEN) {
    throw new WiseApiError('Wise API token not configured', 500);
  }

  const url = `${WISE_API_URL}${endpoint}`;
  const headers: Record<string, string> = {
    'Authorization': `Bearer ${WISE_API_TOKEN}`,
    'Content-Type': 'application/json',
  };

  const options: RequestInit = {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  };

  try {
    const response = await fetch(url, options);
    const responseText = await response.text();
    
    let data;
    try {
      data = responseText ? JSON.parse(responseText) : null;
    } catch {
      data = responseText;
    }

    if (!response.ok) {
      const errorMessage = data?.errors?.[0]?.message || data?.message || `Wise API error: ${response.status}`;
      const errorCode = data?.errors?.[0]?.code || data?.code;
      throw new WiseApiError(errorMessage, response.status, errorCode);
    }

    return data;
  } catch (error) {
    if (error instanceof WiseApiError) {
      throw error;
    }
    throw new WiseApiError(
      `Failed to connect to Wise API: ${(error as Error).message}`,
      500
    );
  }
}

export async function createQuote(
  sourceCurrency: string,
  targetCurrency: string,
  sourceAmount: number
): Promise<WiseQuote> {
  if (!WISE_PROFILE_ID) {
    throw new WiseApiError('Wise profile ID not configured', 500);
  }

  const quote = await wiseRequest('POST', '/v3/quotes', {
    sourceCurrency,
    targetCurrency,
    sourceAmount,
    profile: parseInt(WISE_PROFILE_ID),
    payOut: 'BANK_TRANSFER',
  });

  return quote;
}

export async function getAccountRequirements(
  quoteId: string
): Promise<any[]> {
  const requirements = await wiseRequest('GET', `/v1/quotes/${quoteId}/account-requirements`);
  return requirements;
}

export async function createRecipient(
  bankDetails: WiseBankDetails
): Promise<WiseRecipient> {
  if (!WISE_PROFILE_ID) {
    throw new WiseApiError('Wise profile ID not configured', 500);
  }

  const recipient = await wiseRequest('POST', '/v1/accounts', {
    ...bankDetails,
    profile: parseInt(WISE_PROFILE_ID),
  });

  return recipient;
}

export async function createTransfer(
  quoteId: string,
  recipientId: number,
  reference: string,
  customerTransactionId: string
): Promise<WiseTransfer> {
  const transfer = await wiseRequest('POST', '/v1/transfers', {
    quoteUuid: quoteId,
    targetAccount: recipientId,
    customerTransactionId,
    details: {
      reference,
    },
  });

  return transfer;
}

export async function fundTransfer(transferId: number): Promise<any> {
  if (!WISE_PROFILE_ID) {
    throw new WiseApiError('Wise profile ID not configured', 500);
  }

  const result = await wiseRequest(
    'POST',
    `/v3/profiles/${WISE_PROFILE_ID}/transfers/${transferId}/payments`,
    {
      type: 'BALANCE',
    }
  );

  return result;
}

export async function getTransferStatus(transferId: number): Promise<WiseTransferStatus> {
  const transfer = await wiseRequest('GET', `/v1/transfers/${transferId}`);
  return transfer;
}

export async function cancelTransfer(transferId: number): Promise<any> {
  const result = await wiseRequest('PUT', `/v1/transfers/${transferId}/cancel`);
  return result;
}

export async function listTransfers(limit: number = 50): Promise<WiseTransfer[]> {
  if (!WISE_PROFILE_ID) {
    throw new WiseApiError('Wise profile ID not configured', 500);
  }

  const transfers = await wiseRequest(
    'GET',
    `/v1/transfers?profile=${WISE_PROFILE_ID}&limit=${limit}`
  );
  return transfers;
}

export async function getBalance(): Promise<any[]> {
  if (!WISE_PROFILE_ID) {
    throw new WiseApiError('Wise profile ID not configured', 500);
  }

  const balances = await wiseRequest('GET', `/v4/profiles/${WISE_PROFILE_ID}/balances?types=STANDARD`);
  return balances;
}

export function generateCustomerTransactionId(withdrawalId: number): string {
  return `VAULTBANKS-WD-${withdrawalId}-${Date.now()}`;
}

export type WiseRecipientType = 
  | 'iban'         // SEPA (Europe)
  | 'aba'          // US (ACH)
  | 'sort_code'    // UK
  | 'bsb_code'     // Australia
  | 'indian'       // India (IFSC)
  | 'swift_code'   // International SWIFT
  | 'clabe'        // Mexico
  | 'interac';     // Canada

export function inferRecipientType(countryCode: string): WiseRecipientType {
  const countryToType: Record<string, WiseRecipientType> = {
    'US': 'aba',
    'GB': 'sort_code',
    'UK': 'sort_code',
    'AU': 'aba',
    'IN': 'indian',
    'MX': 'clabe',
    'CA': 'interac',
    'DE': 'iban',
    'FR': 'iban',
    'ES': 'iban',
    'IT': 'iban',
    'NL': 'iban',
    'BE': 'iban',
    'AT': 'iban',
    'IE': 'iban',
    'PT': 'iban',
    'FI': 'iban',
    'GR': 'iban',
    'CZ': 'iban',
    'PL': 'iban',
    'HU': 'iban',
    'RO': 'iban',
    'BG': 'iban',
    'HR': 'iban',
    'SI': 'iban',
    'SK': 'iban',
    'LT': 'iban',
    'LV': 'iban',
    'EE': 'iban',
    'SE': 'iban',
    'NO': 'iban',
    'DK': 'iban',
    'CH': 'iban',
    'LU': 'iban',
  };

  return countryToType[countryCode?.toUpperCase()] || 'swift_code';
}

export function isWiseConfigured(): boolean {
  return Boolean(WISE_API_TOKEN && WISE_PROFILE_ID);
}
