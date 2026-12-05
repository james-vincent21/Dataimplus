// Customer wallet balances (MongoDB collection "wallets", one document per account id).
// Nobody has a balance until top-ups exist, so everyone reads 0 for now.
import { mongoStore } from "./db.js";

export type Wallet = { id: string; balance: number; currency: "USD"; updatedAt: string };

const store = mongoStore<Wallet>("wallets", "data/wallets.json");
let wallets: Wallet[] = [];

export async function loadWallets() {
  wallets = (await store.load()) ?? [];
}

export function walletBalance(userId: string | null | undefined) {
  return userId ? wallets.find((w) => w.id === userId)?.balance ?? 0 : 0;
}
