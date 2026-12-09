export const APP_NAME = "EA Money Management";
export const APP_FULL_NAME = "Eat Ass Money Management";
export const APP_SHORT_NAME = "EA Money";
export const APP_VERSION = "1.0.0";
export const DEVELOPER_NAME = "Kaveesha Gimsara";

export const PUBLIC_REPO_URL = "https://github.com/KaveeshaGimsara/eat-ass-money-management";
export const PUBLIC_ISSUES_URL = `${PUBLIC_REPO_URL}/issues`;
export const KOFI_WIDGET_ID = "W6L3274F5O";
export const KOFI_URL = `https://ko-fi.com/${KOFI_WIDGET_ID}`;

export const DONATION_ADDRESSES = [
  {
    network: "BNB Smart Chain (BNB / BSC)",
    symbol: "BNB / BSC",
    address: "0x180c393626c0a83d2eC81Ab0CeB9a0Fd12803288",
  },
  {
    network: "Bitcoin (BTC Network)",
    symbol: "BTC",
    address: "bc1q8sw2762qhn9vvj7z3pxj4d44z0gjfucxxlm5qx",
  },
  {
    network: "Ethereum (Ethereum Mainnet)",
    symbol: "ETH",
    address: "0x180c393626c0a83d2eC81Ab0CeB9a0Fd12803288",
  },
] as const;

export const CRYPTO_WARNING_TEXT =
  "Please verify the recipient address and select the correct blockchain network before sending. Cryptocurrency transactions are generally irreversible.";
