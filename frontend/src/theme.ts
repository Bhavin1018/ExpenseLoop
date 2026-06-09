// Centralized design tokens derived from /app/design_guidelines.json
export const colors = {
  bg: '#F7F9F8',
  paper: '#FFFFFF',
  primary: '#1E3A2B',
  primarySoft: '#E8ECEA',
  aiAccent: '#D4A373',
  aiAccentSoft: '#FDF8F3',
  owe: '#C84C31',
  owed: '#287554',
  warning: '#E9C46A',
  info: '#457B9D',
  textPrimary: '#111812',
  textSecondary: '#5C6861',
  textTertiary: '#8A9990',
  textInverse: '#FFFFFF',
  border: '#E3E8E5',
  borderFocus: '#1E3A2B',
};

export const radii = { sm: 8, md: 12, lg: 16, xl: 24, xl2: 32, pill: 9999 };
export const spacing = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48, xxxl: 64 };

export const font = {
  h1: { fontSize: 36, lineHeight: 44, fontWeight: '700' as const, letterSpacing: -0.5 },
  h2: { fontSize: 28, lineHeight: 36, fontWeight: '700' as const, letterSpacing: -0.3 },
  h3: { fontSize: 22, lineHeight: 28, fontWeight: '600' as const },
  h4: { fontSize: 18, lineHeight: 24, fontWeight: '600' as const },
  bodyLg: { fontSize: 16, lineHeight: 24, fontWeight: '400' as const },
  bodyMd: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  bodySm: { fontSize: 12, lineHeight: 16, fontWeight: '500' as const },
  overline: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '700' as const,
    letterSpacing: 1.2,
    textTransform: 'uppercase' as const,
  },
};

export const shadow = {
  sm: { shadowColor: '#111812', shadowOpacity: 0.04, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  md: { shadowColor: '#111812', shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  lg: { shadowColor: '#111812', shadowOpacity: 0.08, shadowRadius: 32, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
};

export const CURRENCIES: Array<{ code: string; symbol: string; name: string }> = [
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'Pound' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'JPY', symbol: '¥', name: 'Yen' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
  { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc' },
  { code: 'CNY', symbol: '¥', name: 'Yuan' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar' },
  { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham' },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real' },
  { code: 'MXN', symbol: 'Mex$', name: 'Mexican Peso' },
];

export const CATEGORY_META: Record<string, { icon: string; color: string }> = {
  food: { icon: 'coffee', color: '#C84C31' },
  groceries: { icon: 'shopping-bag', color: '#287554' },
  transport: { icon: 'truck', color: '#457B9D' },
  rent: { icon: 'home', color: '#1E3A2B' },
  utilities: { icon: 'zap', color: '#E9C46A' },
  entertainment: { icon: 'film', color: '#8B5E3C' },
  travel: { icon: 'map', color: '#457B9D' },
  shopping: { icon: 'gift', color: '#C84C31' },
  health: { icon: 'heart', color: '#C84C31' },
  subscriptions: { icon: 'repeat', color: '#D4A373' },
  fees: { icon: 'percent', color: '#5C6861' },
  general: { icon: 'tag', color: '#5C6861' },
};

// Preset group cover gradients (no image upload needed). Each is a 2-stop gradient.
export const GROUP_COVERS: Array<{ id: string; colors: [string, string] }> = [
  { id: 'forest', colors: ['#1E3A2B', '#287554'] },
  { id: 'sunset', colors: ['#C84C31', '#E9C46A'] },
  { id: 'ocean', colors: ['#457B9D', '#1E3A2B'] },
  { id: 'sand', colors: ['#D4A373', '#8B5E3C'] },
  { id: 'plum', colors: ['#5C3A6B', '#C84C31'] },
  { id: 'slate', colors: ['#5C6861', '#111812'] },
];

export function coverById(id?: string | null): { id: string; colors: [string, string] } {
  return GROUP_COVERS.find((c) => c.id === id) || GROUP_COVERS[0];
}

export function symbolOf(code: string): string {
  const c = CURRENCIES.find((x) => x.code === code?.toUpperCase());
  return c?.symbol || code || '$';
}

export function fmtMoney(amount: number, currency = 'USD'): string {
  const symbol = symbolOf(currency);
  const v = Math.abs(amount);
  const formatted = v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${amount < 0 ? '-' : ''}${symbol}${formatted}`;
}
