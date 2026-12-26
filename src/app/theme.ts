import { createDarkTheme, createLightTheme, type BrandVariants, type Theme } from '@fluentui/react-components';

const brandRamp = {
  10: '#061F15', 20: '#0A3422', 30: '#0E492F', 40: '#125D3B',
  50: '#176B45', 60: '#287B54', 70: '#398B63', 80: '#4C9B72',
  90: '#61AB82', 100: '#77BB92', 110: '#8FCAA3', 120: '#A8D8B6',
  130: '#C1E5C9', 140: '#D5EEDB', 150: '#E8F6EC', 160: '#F6FCF7',
} satisfies BrandVariants;

export const lightTheme: Theme = {
  ...createLightTheme(brandRamp),
  colorBrandBackground: '#176B45',
  colorBrandBackgroundHover: '#125D3B',
  colorNeutralBackground1: '#FBF8F1',
  colorNeutralForeground1: '#242B25',
  fontFamilyBase: 'Inter, "Segoe UI Variable", system-ui, sans-serif',
};

export const darkTheme: Theme = {
  ...createDarkTheme(brandRamp),
  colorBrandBackground: '#4C9B72',
  colorNeutralBackground1: '#18211B',
  colorNeutralForeground1: '#F4F4EF',
  fontFamilyBase: 'Inter, "Segoe UI Variable", system-ui, sans-serif',
};
