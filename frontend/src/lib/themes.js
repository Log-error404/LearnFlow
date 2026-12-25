export const THEMES = [
  {
    id: 'light',
    name: 'Warm Editorial',
    author: 'LearnFlow Default',
    isDark: false,
    description: 'Calm warm paper canvas with muted sage accents.',
    colors: {
      bg: '#F7F7F5',
      surface: '#FFFFFF',
      text: '#202321',
      muted: '#69716B',
      accent: '#526B56',
      accentHover: '#435847',
      accentFg: '#FFFFFF',
      border: '#E2E5E0',
      soft: '#F0F3EF',
    },
  },
  {
    id: 'dark',
    name: 'Calm Dark',
    author: 'LearnFlow Dark',
    isDark: true,
    description: 'Low-glare charcoal canvas with soft sage highlights.',
    colors: {
      bg: '#141615',
      surface: '#1C1F1D',
      text: '#ECEEEB',
      muted: '#9BA39D',
      accent: '#6E8F73',
      accentHover: '#5B7A60',
      accentFg: '#FFFFFF',
      border: '#2C312D',
      soft: '#232824',
    },
  },
  {
    id: 'dracula',
    name: 'Dracula',
    author: 'Zeno Rocha',
    isDark: true,
    description: 'Iconic dark purple-slate palette with crisp violet accents.',
    colors: {
      bg: '#282A36',
      surface: '#1E1F29',
      text: '#F8F8F2',
      muted: '#9DA5C4',
      accent: '#BD93F9',
      accentHover: '#A879F2',
      accentFg: '#1E1F29',
      border: '#44475A',
      soft: '#343746',
    },
  },
  {
    id: 'nord',
    name: 'Nord',
    author: 'Arctic Ice Studio',
    isDark: true,
    description: 'Arctic north-bluish palette designed for long coding sessions.',
    colors: {
      bg: '#2E3440',
      surface: '#3B4252',
      text: '#ECEFF4',
      muted: '#A5B1C2',
      accent: '#88C0D0',
      accentHover: '#72AFC2',
      accentFg: '#2E3440',
      border: '#4C566A',
      soft: '#434C5E',
    },
  },
  {
    id: 'tokyo-night',
    name: 'Tokyo Night',
    author: 'Enkia',
    isDark: true,
    description: 'Clean indigo night theme inspired by Tokyo neon lights.',
    colors: {
      bg: '#1A1B26',
      surface: '#24283B',
      text: '#C0CAF5',
      muted: '#7AA2F7',
      accent: '#7AA2F7',
      accentHover: '#5D8AF0',
      accentFg: '#1A1B26',
      border: '#3B4261',
      soft: '#292E42',
    },
  },
  {
    id: 'one-dark-pro',
    name: 'One Dark Pro',
    author: 'Atom / Binaryify',
    isDark: true,
    description: 'Classic balanced dark editor theme with crisp sky-blue accents.',
    colors: {
      bg: '#282C34',
      surface: '#21252B',
      text: '#ABB2BF',
      muted: '#7F848E',
      accent: '#61AFEF',
      accentHover: '#489EE8',
      accentFg: '#1E2227',
      border: '#3E4451',
      soft: '#2C313C',
    },
  },
  {
    id: 'monokai-pro',
    name: 'Monokai Pro',
    author: 'Wimer Hazenberg',
    isDark: true,
    description: 'Warm espresso dark canvas with high-contrast gold accents.',
    colors: {
      bg: '#2D2A2E',
      surface: '#221F22',
      text: '#FCFCFA',
      muted: '#939293',
      accent: '#FFD866',
      accentHover: '#F0C64B',
      accentFg: '#221F22',
      border: '#403E41',
      soft: '#383539',
    },
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    author: 'Catppuccin',
    isDark: true,
    description: 'Soothing pastel dark theme with soft mauve accents.',
    colors: {
      bg: '#1E1E2E',
      surface: '#181825',
      text: '#CDD6F4',
      muted: '#A6ADC8',
      accent: '#CBA6F7',
      accentHover: '#B58DF2',
      accentFg: '#181825',
      border: '#313244',
      soft: '#26263A',
    },
  },
  {
    id: 'gruvbox-dark',
    name: 'Gruvbox Dark',
    author: 'Pavel Pertsev',
    isDark: true,
    description: 'Retro warm earth-toned dark theme with amber-orange accents.',
    colors: {
      bg: '#282828',
      surface: '#1D2021',
      text: '#EBDBB2',
      muted: '#A89984',
      accent: '#FE8019',
      accentHover: '#E56D0B',
      accentFg: '#1D2021',
      border: '#3C3836',
      soft: '#32302F',
    },
  },
  {
    id: 'github-light',
    name: 'GitHub Light',
    author: 'GitHub',
    isDark: false,
    description: 'Crisp high-clarity light workspace with signature blue actions.',
    colors: {
      bg: '#F6F8FA',
      surface: '#FFFFFF',
      text: '#1F2328',
      muted: '#656D76',
      accent: '#0969DA',
      accentHover: '#0550AE',
      accentFg: '#FFFFFF',
      border: '#D0D7DE',
      soft: '#EFF2F5',
    },
  },
  {
    id: 'solarized-light',
    name: 'Solarized Light',
    author: 'Ethan Schoonover',
    isDark: false,
    description: 'Precision-engineered warm cream palette for reduced eye strain.',
    colors: {
      bg: '#FDF6E3',
      surface: '#EEE8D5',
      text: '#073642',
      muted: '#586E75',
      accent: '#268BD2',
      accentHover: '#1D74B3',
      accentFg: '#FFFFFF',
      border: '#DDD6C1',
      soft: '#F5EEDB',
    },
  },
];

export function getThemeById(themeId) {
  return THEMES.find((t) => t.id === themeId) || THEMES[0];
}

export function applyThemeToDocument(themeId) {
  const theme = getThemeById(themeId);
  const root = document.documentElement;
  root.style.setProperty('--lf-bg', theme.colors.bg);
  root.style.setProperty('--lf-surface', theme.colors.surface);
  root.style.setProperty('--lf-text', theme.colors.text);
  root.style.setProperty('--lf-muted', theme.colors.muted);
  root.style.setProperty('--lf-accent', theme.colors.accent);
  root.style.setProperty('--lf-accent-hover', theme.colors.accentHover);
  root.style.setProperty('--lf-accent-fg', theme.colors.accentFg);
  root.style.setProperty('--lf-border', theme.colors.border);
  root.style.setProperty('--lf-soft', theme.colors.soft);

  if (theme.isDark) {
    document.body.classList.add('theme-dark');
  } else {
    document.body.classList.remove('theme-dark');
  }
  return theme;
}
