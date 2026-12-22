// Original color tokens for the Interlude winter scene.
// Dark values track the DSH dark composer surface; light values track the light composer.
export const THEMES = {
  dark: {
    iceTop: '#d9ebf7',
    iceMid: '#b7d5e9',
    iceEdge: '#93c3e3',
    iceShadow: '#5c8fb4',
    crack: 'rgba(31,58,82,0.42)',
    crackGlow: 'rgba(232,247,255,0.55)',
    frost: 'rgba(225,244,255,0.82)',
    rim: 'rgba(168,214,246,0.92)',
    shadow: 'rgba(7,21,35,0.34)',
    snow: 'rgba(240,250,255,0.72)',
    surface: '#191919',
    outline: '#333333',
    surfaceHigh: '#252525',
    buttonHover: '#424242',
    text: '#d4d4d4',
    accent: '#87a9ff'
  },
  light: {
    iceTop: '#f5fbff',
    iceMid: '#dceef9',
    iceEdge: '#bfe0f4',
    iceShadow: '#8dbad8',
    crack: 'rgba(70,110,140,0.34)',
    crackGlow: 'rgba(255,255,255,0.85)',
    frost: 'rgba(255,255,255,0.95)',
    rim: 'rgba(120,186,232,0.95)',
    shadow: 'rgba(40,80,110,0.22)',
    snow: 'rgba(255,255,255,0.9)',
    surface: '#f7f7f7',
    outline: 'rgba(28,28,28,0.17)',
    surfaceHigh: '#f7f7f7',
    buttonHover: '#eaeaea',
    text: '#1c1c1c',
    accent: '#0b6dd3'
  }
};

export function paletteFor(theme) {
  return THEMES[theme === 'light' ? 'light' : 'dark'];
}
