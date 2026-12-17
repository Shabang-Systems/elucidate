export function mount(parent: HTMLElement, doc: string, onChange: (next: string) => void, language: "html" | "math", label: string, selectAll: boolean): {
  focus(): void;
  destroy(): void;
  state: { doc: { length: number } };
  dispatch(spec: { changes: { from: number; to: number; insert: string } }): void;
};
