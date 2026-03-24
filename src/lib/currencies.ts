import type { Currency } from "@/types";

export const CURRENCIES: Currency[] = [
  { code: "KRW", name: "한국 원", symbol: "₩", flag: "🇰🇷", locale: "ko-KR" },
  { code: "USD", name: "미국 달러", symbol: "$", flag: "🇺🇸", locale: "en-US" },
  { code: "EUR", name: "유로", symbol: "€", flag: "🇪🇺", locale: "de-DE" },
  { code: "JPY", name: "일본 엔", symbol: "¥", flag: "🇯🇵", locale: "ja-JP" },
  { code: "CNY", name: "중국 위안", symbol: "¥", flag: "🇨🇳", locale: "zh-CN" },
  { code: "GBP", name: "영국 파운드", symbol: "£", flag: "🇬🇧", locale: "en-GB" },
  { code: "THB", name: "태국 바트", symbol: "฿", flag: "🇹🇭", locale: "th-TH" },
  { code: "VND", name: "베트남 동", symbol: "₫", flag: "🇻🇳", locale: "vi-VN" },
  { code: "PHP", name: "필리핀 페소", symbol: "₱", flag: "🇵🇭", locale: "fil-PH" },
  { code: "TWD", name: "대만 달러", symbol: "NT$", flag: "🇹🇼", locale: "zh-TW" },
  { code: "SGD", name: "싱가포르 달러", symbol: "S$", flag: "🇸🇬", locale: "en-SG" },
  { code: "MYR", name: "말레이시아 링깃", symbol: "RM", flag: "🇲🇾", locale: "ms-MY" },
  { code: "IDR", name: "인도네시아 루피아", symbol: "Rp", flag: "🇮🇩", locale: "id-ID" },
  { code: "AUD", name: "호주 달러", symbol: "A$", flag: "🇦🇺", locale: "en-AU" },
  { code: "CAD", name: "캐나다 달러", symbol: "C$", flag: "🇨🇦", locale: "en-CA" },
  { code: "CHF", name: "스위스 프랑", symbol: "CHF", flag: "🇨🇭", locale: "de-CH" },
  { code: "HKD", name: "홍콩 달러", symbol: "HK$", flag: "🇭🇰", locale: "zh-HK" },
  { code: "NZD", name: "뉴질랜드 달러", symbol: "NZ$", flag: "🇳🇿", locale: "en-NZ" },
  { code: "MXN", name: "멕시코 페소", symbol: "MX$", flag: "🇲🇽", locale: "es-MX" },
  { code: "INR", name: "인도 루피", symbol: "₹", flag: "🇮🇳", locale: "hi-IN" },
];

export function getCurrency(code: string): Currency | undefined {
  return CURRENCIES.find((c) => c.code === code);
}

export function formatPrice(amount: number, currencyCode: string): string {
  const currency = getCurrency(currencyCode);
  if (!currency) return `${amount.toFixed(2)}`;

  return new Intl.NumberFormat(currency.locale, {
    style: "currency",
    currency: currency.code,
    maximumFractionDigits: currencyCode === "KRW" || currencyCode === "JPY" || currencyCode === "VND" || currencyCode === "IDR" ? 0 : 2,
  }).format(amount);
}
