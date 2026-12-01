export function featureDialog(title) {
  return {
    window: { title, resizable: true },
    classes: ["kor-feature-dialog"],
    position: {
      width: Math.min(940, (globalThis.innerWidth || 1100) - 40),
      height: Math.min(850, (globalThis.innerHeight || 950) - 70),
    },
  };
}
