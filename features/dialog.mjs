export function featureDialog(title, { compact = false } = {}) {
  // 0.117.0: компактное окно — ширина 500, высота по содержимому (окна атаки).
  if (compact)
    return {
      window: { title, resizable: true },
      classes: ["kor-feature-dialog", "kor-compact"],
      position: { width: Math.min(500, (globalThis.innerWidth || 1100) - 40), height: "auto" },
    };
  return {
    window: { title, resizable: true },
    classes: ["kor-feature-dialog"],
    position: {
      width: Math.min(940, (globalThis.innerWidth || 1100) - 40),
      height: Math.min(850, (globalThis.innerHeight || 950) - 70),
    },
  };
}
