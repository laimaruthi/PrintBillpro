export type LicensePlan = "trial" | "starter" | "growth" | "pro";

export interface ActivatedLicense {
  app: "printbill-pro";
  plan: LicensePlan;
  company: string;
  device_id: string;
  expires_at: string;
  issued_at: string;
  max_branches: number;
  max_devices: number;
  storage_limit_gb: number;
  raw_key?: string;
}

/**
 * PUBLIC KEY ONLY (safe to embed in the client app).
 * Private signing key lives strictly inside your separate license generator.
 * Replace this JWK after clicking "Generate Fresh Production Keypair" in
 * tools/license-generator/index.html before selling to paying customers.
 */
export const LICENSE_PUBLIC_KEY_JWK: JsonWebKey = {
  kty: "EC",
  x: "rNjyHpHvKbJTEaEAbo1DakJN4B7pSuXj8JPuabMtx5g",
  y: "SK2KuXoJygwcdjWVmx6IlbDO7M0KGosJipdYXVXuS5M",
  crv: "P-256",
};

export const PLAN_META: Record<
  LicensePlan,
  {
    label: string;
    priceLabel: string;
    maxBranches: number;
    maxDevices: number;
    storageGb: number;
    allowInventory: boolean;
    allowAccounting: boolean;
    allowEInvoice: boolean;
  }
> = {
  trial: {
    label: "14-Day Trial",
    priceLabel: "Free",
    maxBranches: 3,
    maxDevices: 2,
    storageGb: 5,
    allowInventory: true,
    allowAccounting: true,
    allowEInvoice: true,
  },
  starter: {
    label: "Starter",
    priceLabel: "₹499 / mo",
    maxBranches: 1,
    maxDevices: 2,
    storageGb: 5,
    allowInventory: false,
    allowAccounting: false,
    allowEInvoice: false,
  },
  growth: {
    label: "Growth",
    priceLabel: "₹999 / mo",
    maxBranches: 3,
    maxDevices: 6,
    storageGb: 25,
    allowInventory: true,
    allowAccounting: false,
    allowEInvoice: false,
  },
  pro: {
    label: "Pro",
    priceLabel: "₹1,999 / mo",
    maxBranches: 99,
    maxDevices: 99,
    storageGb: 100,
    allowInventory: true,
    allowAccounting: true,
    allowEInvoice: true,
  },
};

export function getLocalDeviceId(): string {
  try {
    const existing = window.localStorage.getItem("pbp_device_hw_id");
    if (existing) return existing;
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const id = `PBP-PC-${rand}`;
    window.localStorage.setItem("pbp_device_hw_id", id);
    return id;
  } catch {
    return "PBP-PC-DEMO";
  }
}

function b64urlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export type LicenseErrorCode =
  | "format"
  | "signature"
  | "wrong_app"
  | "wrong_device"
  | "expired"
  | "decode";

export async function verifyActivationKey(
  rawKey: string,
  currentDeviceId: string,
): Promise<
  | { ok: true; license: ActivatedLicense }
  | { ok: false; code: LicenseErrorCode; error: string }
> {
  const trimmed = rawKey.trim();
  const dotIdx = trimmed.indexOf(".");
  if (!trimmed.startsWith("PBP-") || dotIdx === -1) {
    return {
      ok: false,
      code: "format",
      error: "Invalid key format. Expected a PrintBill Pro key starting with PBP-.",
    };
  }

  const body = trimmed.slice(0, dotIdx);
  const sigB64 = trimmed.slice(dotIdx + 1);
  const parts = body.split("-");
  if (parts.length < 3) {
    return { ok: false, code: "format", error: "Malformed activation key payload." };
  }
  const payloadB64 = parts.slice(2).join("-");

  try {
    const cryptoKey = await crypto.subtle.importKey(
      "jwk",
      LICENSE_PUBLIC_KEY_JWK,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );

    const sigBytes = b64urlDecode(sigB64);
    const sigBuf = sigBytes.buffer.slice(
      sigBytes.byteOffset,
      sigBytes.byteOffset + sigBytes.byteLength,
    ) as ArrayBuffer;

    const validSig = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      cryptoKey,
      sigBuf,
      new TextEncoder().encode(body),
    );
    if (!validSig) {
      return {
        ok: false,
        code: "signature",
        error: "Signature verification failed — key is invalid or tampered.",
      };
    }

    const decoded = JSON.parse(
      new TextDecoder().decode(b64urlDecode(payloadB64)),
    ) as ActivatedLicense;

    if (decoded.app !== "printbill-pro") {
      return {
        ok: false,
        code: "wrong_app",
        error: "This key belongs to another product (not PrintBill Pro).",
      };
    }
    if (!(decoded.plan in PLAN_META)) {
      return { ok: false, code: "format", error: `Unknown plan "${String(decoded.plan)}".` };
    }
    if (decoded.device_id !== "*" && decoded.device_id !== currentDeviceId.toUpperCase()) {
      return {
        ok: false,
        code: "wrong_device",
        error: `Key is locked to device ${decoded.device_id} (this PC is ${currentDeviceId}).`,
      };
    }
    const expMs = new Date(`${decoded.expires_at}T23:59:59Z`).getTime();
    if (Number.isNaN(expMs) || expMs < Date.now()) {
      return {
        ok: false,
        code: "expired",
        error: `This activation key expired on ${decoded.expires_at}.`,
      };
    }

    return { ok: true, license: { ...decoded, raw_key: trimmed } };
  } catch {
    return { ok: false, code: "decode", error: "Unable to decode or verify activation key." };
  }
}

export function getDaysRemaining(expiresAt: string): number {
  const expMs = new Date(`${expiresAt}T23:59:59Z`).getTime();
  if (Number.isNaN(expMs)) return 0;
  return Math.max(0, Math.ceil((expMs - Date.now()) / 86_400_000));
}
