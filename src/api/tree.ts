import { createSelector, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { STRINGS } from "../assets/strings.js";

export type Moment = {
  parent: number | null;
  redo: number | null;
  current: boolean;
  change: Exclude<keyof typeof STRINGS.tree, "loading" | "title">;
};

const tree = createSlice({
  name: "tree",
  initialState: { open: false, nodes: [] as Moment[] },
  reducers: {
    showTree(state, { payload }: PayloadAction<boolean>) {
      state.open = payload;
      if (!payload) state.nodes = [];
    },
    restoreTree(state, { payload }: PayloadAction<Moment[]>) {
      if (state.open) state.nodes = payload;
    },
  },
});

export const { showTree, restoreTree } = tree.actions;
export const treeReducer = tree.reducer;

export type Row = {
  id: number;
  depth: number;
  parentRow: number;
  parentDepth: number;
  onPath: boolean;
};

export const selectTreeRows = createSelector(
  (state: { tree: ReturnType<typeof treeReducer> }) => state.tree.nodes,
  nodes => {
    // Only forks add indentation. Long linear histories stay in a single column.
    const children = nodes.map(() => [] as number[]);
    nodes.forEach(({ parent }, id) => {
      if (parent !== null) children[parent].push(id);
    });
    const rows: Row[] = [];
    const stack = nodes.length ? [{ id: 0, depth: 0, parentRow: -1, parentDepth: 0, onPath: true }] : [];
    while (stack.length) {
      const row = stack.pop()!;
      const parentRow = rows.push(row) - 1;
      const branch = children[row.id];
      const depth = row.depth + Number(branch.length > 1);
      for (const id of branch.reverse()) {
        stack.push({ id, depth, parentRow, parentDepth: row.depth, onPath: row.onPath && nodes[row.id].redo === id });
      }
    }
    return rows;
  },
);
