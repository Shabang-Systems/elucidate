use std::sync::Arc;

// Indices stay stable because edits only append. Each fork remembers its redo choice.
struct Moment<T, L> {
    label: L,
    snapshot: Arc<T>,
    parent: Option<usize>,
    redo: Option<usize>,
}

pub(crate) struct Momento<T, L = ()> {
    moments: Vec<Moment<T, L>>,
    cursor: usize,
}

impl<T: Default, L: Default> Default for Momento<T, L> {
    fn default() -> Self {
        Self::new(T::default())
    }
}

impl<T, L: Default> Momento<T, L> {
    pub fn new(initial: T) -> Self {
        Self {
            moments: vec![Moment {
                label: L::default(),
                snapshot: Arc::new(initial),
                parent: None,
                redo: None,
            }],
            cursor: 0,
        }
    }
}

impl<T: Clone + PartialEq, L> Momento<T, L> {
    pub fn current(&self) -> &T {
        &self.moments[self.cursor].snapshot
    }

    pub fn edit(&mut self, label: L, change: impl FnOnce(&mut T)) {
        let mut snapshot = Arc::clone(&self.moments[self.cursor].snapshot);
        change(Arc::make_mut(&mut snapshot));
        if snapshot.as_ref() == self.current() {
            return;
        }
        let child = self.moments.len();
        self.moments.push(Moment {
            label,
            snapshot,
            parent: Some(self.cursor),
            redo: None,
        });
        self.moments[self.cursor].redo = Some(child);
        self.cursor = child;
    }

    pub fn undo(&mut self) {
        if let Some(parent) = self.moments[self.cursor].parent {
            self.cursor = parent;
        }
    }

    pub fn redo(&mut self) {
        if let Some(child) = self.moments[self.cursor].redo {
            self.cursor = child;
        }
    }

    pub fn select(&mut self, id: usize) -> bool {
        if id >= self.moments.len() {
            return false;
        }
        self.cursor = id;
        let mut child = id;
        while let Some(parent) = self.moments[child].parent {
            self.moments[parent].redo = Some(child);
            child = parent;
        }
        true
    }

    pub fn tree(&self) -> impl Iterator<Item = (Option<usize>, Option<usize>, bool, &L)> {
        self.moments
            .iter()
            .enumerate()
            .map(|(id, node)| (node.parent, node.redo, id == self.cursor, &node.label))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn boundaries_and_branches() {
        let mut history = Momento::<i32>::default();
        history.undo();
        history.edit((), |n| *n = 1);
        history.edit((), |n| *n = 2);
        history.undo();
        history.edit((), |n| *n = 1);
        history.redo();
        history.redo();
        assert_eq!(*history.current(), 2);
        history.undo();
        history.edit((), |n| *n = 3);
        history.redo();
        assert_eq!(*history.current(), 3);
        history.undo();
        history.undo();
        assert_eq!(*history.current(), 0);
    }

    #[test]
    fn selecting_a_leaf_restores_its_entire_redo_path() {
        let mut history = Momento::<i32>::default();
        history.edit((), |n| *n = 1);
        history.edit((), |n| *n = 2);
        history.undo();
        history.edit((), |n| *n = 3);
        history.undo();
        history.undo();
        history.edit((), |n| *n = 4);
        assert!(history.select(2));
        history.undo();
        history.undo();
        history.redo();
        assert_eq!(*history.current(), 1);
        history.redo();
        assert_eq!(*history.current(), 2);
        assert!(history.select(3));
        assert!(!history.select(99));
        assert_eq!(*history.current(), 3);
        assert!(history.select(4));
        assert_eq!(*history.current(), 4);
        assert_eq!(history.tree().count(), 5);
    }

    #[test]
    fn unchanged_branches_share_storage() {
        let mut history = Momento::<(Arc<String>, Arc<String>)>::default();
        let original = history.current().clone();
        history.edit((), |doc| Arc::make_mut(&mut doc.0).push('a'));
        assert!(Arc::ptr_eq(&history.current().1, &original.1));
        assert_eq!(*history.current().0, "a");
        history.undo();
        assert!(Arc::ptr_eq(&history.current().0, &original.0));
        assert!(history.current().0.is_empty());
    }
}
